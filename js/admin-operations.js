import {auth,db} from './firebase-config.js';
import {collection,doc,query,orderBy,onSnapshot,runTransaction,serverTimestamp,getDoc}
    from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {createComposer} from './system-announcements.js';
import {appConfirm} from './app-dialog.js';

const date=new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'});
const audience={published:'Everyone',teacher:'Teachers only',student:'Students only'};
function add(parent,tag,text,cls=''){
    const el=document.createElement(tag);
    el.textContent=text;
    el.className=cls;
    parent.append(el);
    return el;
}

export function mountOperations(root,user){
    const area=root.querySelector('.ops-notices'),feed=area.querySelector('.ops-feed');
    const log=root.querySelector('.ops-log ol'),status=area.querySelector('[role=status]'),create=area.querySelector('button');
    const names=new Map();
    const kinds={general:'General announcement',update:'System update',important:'Important notice',maintenance:'Maintenance'};
    const emptyCopy={
        Active:['No active announcements','Choose New announcement to share an update now or schedule it for later.'],
        Scheduled:['Nothing scheduled','Choose Schedule for later when creating an announcement. Times follow Philippine time.'],
        History:['No past announcements','Expired, canceled and withdrawn announcements will appear here.']
    };
    const empty=add(area,'div','','ops-empty');
    empty.hidden=true;
    const art=area.querySelector('.ops-notice-heading svg').cloneNode(true);
    empty.append(art);
    const emptyText=add(empty,'div','');
    const emptyTitle=add(emptyText,'strong',''),emptyHint=add(emptyText,'p','');
    let noticesReady=false;
    const tabs=[...area.querySelectorAll('[data-list]')],more=root.querySelector('.ops-log button');
    let tab='Active',count=10,registrationEvents=[],registrationError=false;
    tabs.forEach(button=>button.onclick=()=>{tab=button.dataset.list;draw();});
    more.onclick=()=>{count+=10;draw();};

    let disposed=false,notices=[],events=[],timer,noticeError=false,eventError=false;
    const current=()=>!disposed&&auth.currentUser===user;
    const stopPolicy=registrationPanel(root,user,current);
    feed.replaceChildren();
    log.replaceChildren();
    status.textContent='Checking announcements…';
    create.disabled=false;
    const composer=createComposer(user.uid,current,scheduled=>{tab=scheduled?'Scheduled':'Active';draw();status.textContent=scheduled?'Announcement scheduled.':'Announcement published.';});
    create.onclick=()=>composer.open();
    async function withdraw(item,button){
        const cancel=item.list==='Scheduled';
        if(!await appConfirm(cancel?'“'+item.title+'” will not be published.':'Remove “'+item.title+'” from Notifications?',{title:cancel?'Cancel scheduled announcement?':'Withdraw announcement?',confirmLabel:cancel?'Cancel schedule':'Withdraw'})||!current())return;
        button.disabled=true;
        try{
            const ref=doc(db,'systemAnnouncements',item.id);
            await runTransaction(db,async tx=>{
                const latest=await tx.get(ref);
                if(!current()||latest.data()?.status!==item.status)throw Error();
                if(item.publishAt)tx.delete(doc(db,'noticeSchedule',item.id));
                tx.update(ref,{previousStatus:item.status,status:'withdrawn',withdrawnAt:serverTimestamp(),withdrawnBy:user.uid});
            });
            if(current())status.textContent=cancel?'Schedule canceled.':'Announcement withdrawn.';
        }catch{
            if(current())status.textContent='Could not confirm withdrawal. Check the list before retrying.';
        }finally{button.disabled=false;}
    }
    function draw(){
        if(!current())return;
        clearTimeout(timer);
        const now=Date.now(),history=[],visible=[],opened=new Set([...feed.querySelectorAll('details[open]')].map(d=>d.id));
        let next=Infinity;
        feed.replaceChildren();
        const replaced=new Set(notices.map(n=>n.replaces));
        for(const item of notices){
            const saved=item.publishedAt.toMillis(),time=item.publishAt?.toMillis()??saved;
            const expiry=item.expiresAt?.toMillis()??Infinity,removed=item.withdrawnAt?.toMillis();
            const scheduled=time>now, archived=!!removed||expiry<=now;
            const list=archived?'History':scheduled?'Scheduled':'Active';
            const label=removed?(replaced.has(item.id)?'Revised':removed<time?'Canceled':'Withdrawn'):archived?'Expired':list;
            const target=audience[item.audience||item.previousStatus||item.status]||'Original audience unavailable';
            history.push([saved,item.publishedBy,(item.publishAt?'Scheduled':item.replaces?'Revised':'Published')+' · '+item.title,target]);
            if(item.publishAt&&!scheduled&&(!removed||removed>=time))history.push([time,item.publishedBy,'Published automatically · '+item.title,target]);
            if(removed&&!replaced.has(item.id))history.push([removed,item.withdrawnBy,label+' · '+item.title,target]);
            if(!archived)next=Math.min(next,scheduled?time:expiry);
            visible.push({...item,time,list,label,target});
        }
        for(const button of tabs){
            button.setAttribute('aria-pressed',String(tab===button.dataset.list));
            button.textContent=button.dataset.list+' ';add(button,'span',String(visible.filter(n=>n.list===button.dataset.list).length));
        }
        const historyTime=item=>item.withdrawnAt?.toMillis()??item.expiresAt?.toMillis()??item.time;
        const rows=visible.filter(n=>n.list===tab).sort((a,b)=>tab==='Scheduled'?a.time-b.time:tab==='History'?historyTime(b)-historyTime(a):b.time-a.time);
        for(const item of rows){
            const row=add(feed,'details','');
            row.id='notice-'+item.id;
            row.open=opened.has(row.id);
            const heading=add(row,'summary','');
            row.dataset.kind=item.kind||'general';
            const copy=add(heading,'span','','ops-subject');
            add(copy,'small',kinds[item.kind]||'Announcement','ops-kind');
            add(copy,'strong',item.title);
            const meta=add(heading,'span','','ops-meta');
            add(meta,'span',item.target,'ops-audience');
            const stamp=item.withdrawnAt?.toMillis()??(item.label==='Expired'?item.expiresAt.toMillis():item.time);
            const prefix=tab==='Scheduled'?'Publishes':tab==='History'?item.label:'Published';
            add(meta,'time',prefix+' '+date.format(stamp)+' PH').dateTime=new Date(stamp).toISOString();
            add(row,'p',item.body,'ops-body');
            if(item.expiresAt&&tab!=='History')add(row,'small','Expires '+date.format(item.expiresAt.toMillis())+' PH');
            const actions=add(row,'div','','ops-actions');
            if(tab==='History'){
                const copy=add(actions,'button','Republish as new');
                copy.onclick=()=>composer.open(item,true);
                continue;
            }
            add(actions,'button','Edit').onclick=()=>composer.open(item);
            const remove=add(actions,'button',tab==='Scheduled'?'Cancel schedule':'Withdraw');
            remove.onclick=()=>withdraw(item,remove);
        }
        empty.hidden=!noticesReady||noticeError||rows.length>0;
        [emptyTitle.textContent,emptyHint.textContent]=emptyCopy[tab];
        status.textContent=noticeError?'Announcements could not load. Reload to retry.':noticesReady?'':'Checking announcements…';
        for(const event of registrationEvents)history.push([event.at.toMillis(),event.actor,(event.role==='teacher'?'Teacher':'Student')+' registration '+(event.open?'reopened':'paused'),'Existing accounts keep access.']);
        events.forEach((event,i)=>{
            const time=event.at.toMillis(),start=time+event.delaySeconds*1000;
            const end=events[i-1]?.at.toMillis()??Infinity;
            const previous=events[i+1];
            const cancelled=previous?.enabled&&time<previous.at.toMillis()+previous.delaySeconds*1000;
            history.push([time,event.actor,event.enabled?(event.delaySeconds?'Scheduled maintenance':'Started maintenance'):(cancelled?'Canceled maintenance':'Reopened the site')]);
            if(event.enabled&&event.delaySeconds&&start<end){
                if(start<=now)history.push([start,event.actor,'Maintenance started automatically']);
                else next=Math.min(next,start);
            }
        });
        log.replaceChildren();
        if(eventError||noticeError||registrationError)add(log,'li','Some activity could not load. Reload to retry.');
        if(!history.length&&!log.children.length)add(log,'li','No system changes recorded yet.');
        more.hidden=history.length<=count;
        for(const [time,uid,title,detail] of history.sort((a,b)=>b[0]-a[0]).slice(0,count)){
            const li=add(log,'li','');
            const details=add(li,'details','');
            add(details,'summary',title);
            add(details,'small',detail||'Site access for teachers and students');
            add(details,'small','Administrator ID: '+uid);
            const actor=add(li,'span',uid===user.uid?(user.email||'You'):uid);
            if(uid&&uid!==user.uid){
                if(!names.has(uid))names.set(uid,getDoc(doc(db,'users',uid)).then(s=>s.data()?.email||uid).catch(()=>uid));
                names.get(uid).then(name=>{if(current())actor.textContent=name;});
            }
            add(li,'time',date.format(time));
        }
        if(Number.isFinite(next))timer=setTimeout(draw,Math.min(next-now+50,2147483647));
    }
    function watch(source,assign){
        return onSnapshot(source,{includeMetadataChanges:true},snap=>{
            if(!current()||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
            assign(snap.docs.map(d=>({...d.data(),id:d.id})),false);
            draw();
        },()=>{assign([],true);draw();});
    }
    const stopNotices=watch(collection(db,'systemAnnouncements'),(rows,error)=>{noticesReady=true;notices=rows;noticeError=error;});
    const stopRegistration=watch(collection(db,'registrationEvents'),(rows,error)=>{registrationEvents=rows;registrationError=error;});
    const stopEvents=watch(query(collection(db,'maintenanceEvents'),orderBy('at','desc')),(rows,error)=>{events=rows;eventError=error;});
    return ()=>{
        disposed=true;empty.remove();stopPolicy();stopRegistration();clearTimeout(timer);stopNotices();stopEvents();composer.dispose();
        create.disabled=true;create.onclick=null;feed.replaceChildren();log.replaceChildren();status.textContent='';
    };
}

function registrationPanel(root,user,current){
    const card=root.querySelector('.ops-registration'),button=card.querySelector('button'),status=card.querySelector('[role=status]');
    const ref=doc(db,'learningSettings','registration');
    const dialog=add(document.body,'dialog','','ops-settings');
    dialog.setAttribute('aria-labelledby','ops-settings-title');
    dialog.innerHTML=`<form><h2 id="ops-settings-title">Manage registration</h2>
        <p>Existing accounts, applications and password recovery stay available.</p>
        <fieldset>
        <label>Student registration<select name="student"><option value="open">Open</option><option value="paused">Paused</option></select></label>
        <label>Teacher registration<select name="teacher"><option value="open">Open</option><option value="paused">Paused</option></select></label>
        <label>Public message when paused (optional)<textarea name="message" maxlength="160" rows="3" placeholder="Please try again later."></textarea></label>
        </fieldset><section hidden></section><p role="status"></p>
        <footer><button type="button">Cancel</button><button type="submit">Review changes</button></footer></form>`;
    const form=dialog.querySelector('form'),fields=form.querySelector('fieldset'),preview=form.querySelector('section');
    const [back,save]=form.querySelectorAll('button'),feedback=form.querySelector('[role=status]');
    const roles=['student','teacher'];
    let latest,original,busy=false;
    function edit(){
        fields.hidden=false;preview.hidden=true;feedback.textContent='';
        back.textContent='Cancel';save.textContent='Review changes';
    }
    button.disabled=true;
    const stop=onSnapshot(ref,{includeMetadataChanges:true},snap=>{
        if(!current()||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
        latest={teacher:true,student:true,message:'',...snap.data()};
        for(const role of roles){
            const badge=card.querySelector('[data-role='+role+']');
            badge.textContent=latest[role]?'Open':'Paused';
            badge.dataset.open=String(latest[role]);
        }
        button.disabled=false;
    },()=>{if(!current())return;button.disabled=true;dialog.close();status.textContent='Could not verify registrations. Reload to retry.';});
    button.onclick=()=>{
        original=latest;edit();
        for(const role of roles)form.elements[role].value=original[role]?'open':'paused';
        form.elements.message.value=original.message;
        dialog.showModal();
    };
    back.onclick=()=>preview.hidden?dialog.close():edit();
    dialog.oncancel=e=>{if(busy)e.preventDefault();};
    form.onsubmit=async e=>{
        e.preventDefault();
        if(!current()||busy)return;
        const data={message:form.elements.message.value.trim()};
        for(const role of roles)data[role]=form.elements[role].value==='open';
        const changed=roles.filter(role=>data[role]!==original[role]);
        if(!changed.length&&data.message===original.message){feedback.textContent='No changes to save.';return;}
        if(preview.hidden){
            fields.hidden=true;preview.hidden=false;preview.replaceChildren();feedback.textContent='';
            for(const role of roles){
                add(preview,'strong',(role==='student'?'Student':'Teacher')+' registration · '+(data[role]?'Open':'Paused'));
                if(!data[role])add(preview,'p','New '+role+' registration is temporarily paused. '+(data.message||'Please try again later.'));
            }
            back.textContent='Back';save.textContent='Confirm changes';back.focus();return;
        }
        busy=back.disabled=save.disabled=true;
        try{
            await runTransaction(db,async tx=>{
                const previous=(await tx.get(ref)).data();
                if(!current()||previous?.updatedAt?.toMillis()!==original.updatedAt?.toMillis())throw Error();
                tx.set(ref,{...data,updatedAt:serverTimestamp()});
                for(const role of changed)tx.set(doc(collection(db,'registrationEvents')),{actor:user.uid,at:serverTimestamp(),role,open:data[role]});
            });
            if(current())status.textContent='Registration settings saved.';
        }catch{if(current())status.textContent='Could not confirm the changes. Reopen registration settings and check before retrying.';}
        finally{busy=back.disabled=save.disabled=false;dialog.close();}
    };
    return ()=>{stop();dialog.close();dialog.remove();button.onclick=null;button.disabled=true;status.textContent='';};
}
