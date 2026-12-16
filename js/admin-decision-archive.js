import {describeAdminDecision,decisionAccessSummary} from './admin-decision-view.js';

const ph={timeZone:'Asia/Manila'};
const calendar=new Intl.DateTimeFormat('en-PH',{...ph,dateStyle:'medium'});
const clock=new Intl.DateTimeFormat('en-PH',{...ph,timeStyle:'short'});
const size=10;
const labels={teacher:'Teacher',student:'Student'};
function start(period){
    const day=new Date(Date.now()+28800000);
    return period==='all'?0:Date.UTC(day.getUTCFullYear(),day.getUTCMonth(),period==='month'?1:day.getUTCDate()-29)-28800000;
}
function describe(r,review){
    if(r.kind==='name')return {type:'name',label:r.decision==='approved'?'Name change approved':'Name change declined',tone:r.decision==='approved'?'active':'inactive'};
    if(r.kind==='deletion')return {type:'deletion',label:'Account deleted',tone:'inactive'};
    const decision=describeAdminDecision(r,review);
    if(review)return {...decision,type:'application',label:({approved:'Application approved',declined:'Application declined',needs_changes:'Changes requested'})[review.decision]};
    if(decision.type==='review')return {...decision,type:'unknown',label:'Outcome unavailable'};
    return {...decision,type:'access',label:r.status==='inactive'?'Access deactivated':r.previousStatus==='inactive'?'Access restored':'Access activated'};
}
function add(parent,tag,value='',cls=''){
    const node=document.createElement(tag);
    node.className=cls;node.textContent=value;parent.append(node);return node;
}
function download(rows){
    const data=[['Record ID','Account ID','Role','Decision','Application revision','Previous status','New status','Administrator ID','Date (PH)','Reason source','Reason']];
    for(const r of rows)data.push([r.id,r.userId,r.role,r.label,r.revision,r.previousStatus,r.status,r.actorId,r.date+' '+r.time,r.kind==='name'?'Teacher request':'Admin',r.reason]);
    const quote=v=>'"'+String(v??'').replace(/^(?=\s*[=+@-]|[\t\r])/,"'").replaceAll('"','""')+'"';
    const blob=new Blob(['\uFEFF'+data.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='decision-records.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function mountDecisionArchive(host,initial,{resolveDetails,onHistory,initialRecordId,isCurrent}){
    const saved=host.decisionState||{};
    const token=host.decisionMount=Symbol();
    const current=()=>isCurrent()&&host.decisionMount===token;
    host.className='archive';
    host.innerHTML=`
    <header class="ar-banner"><span>ADMINISTRATION</span><h1>Decision Records</h1><p>Look up your application reviews, account changes and saved reasons.</p></header>
    <div class="ar-heading"><h2>Decision overview</h2><label>Period<select data-key="period"><option value="all">All time</option><option value="month">This month</option><option value="30">Last 30 days</option></select></label></div>
    <div class="ar-metrics"></div>
    <section class="ar-list decision-list-panel">
      <div class="ar-heading"><h2>Decision history</h2><button class="ar-export" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>Download CSV</button></div>
      <div class="ar-controls">
        <label class="ar-search">Search records<input type="search" data-key="search" placeholder="Name, email, ID or reason" maxlength="200"></label>
        <label>Decision<select data-key="type">
          <option value="">All decisions</option>
          <optgroup label="Teacher applications" data-teachers>
            <option value="application">All application reviews</option>
            <option value="application:approved">Application approved</option>
            <option value="application:declined">Application declined</option>
            <option value="application:needs_changes">Changes requested</option>
          </optgroup>
          <optgroup label="Account access">
            <option value="access">All access changes</option>
            <option value="access:active">Access granted or restored</option>
            <option value="access:inactive">Access deactivated</option>
            <option value="deletion">Account deleted</option>
          </optgroup>
          <optgroup label="Teacher names" data-teachers>
            <option value="name">All name changes</option>
            <option value="name:approved">Name change approved</option>
            <option value="name:declined">Name change declined</option>
          </optgroup>
        </select></label>
        <label>Sort by<select data-key="sort"><option value="new">Newest first</option><option value="old">Oldest first</option></select></label>
      </div>
      <div class="ar-scope">
        <div class="ar-roles" role="group" aria-label="Account type">
          <input type="hidden" data-key="role" value="">
          <button type="button" data-role-filter="">
            <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 5a3.5 3.5 0 0 1 0 7m2 2a5 5 0 0 1 4 5v1"/></svg>
            Everyone
          </button>
          <button type="button" data-role-filter="teacher">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6V3h18v13h-8M12 7h6m-6 4h3"/><circle cx="6" cy="11" r="3"/><path d="M1 21v-1a5 5 0 0 1 10 0v1"/></svg>
            Teachers
          </button>
          <button type="button" data-role-filter="student">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m1 9 11-5 11 5-11 5zM5 11v6q7 5 14 0v-6m3-1v7"/></svg>
            Students
          </button>
        </div>
        <div class="ar-summary"><p role="status">Loading your decisions…</p><button class="ar-clear" hidden>Clear filters</button></div>
      </div>
      <div class="ar-columns" hidden aria-hidden="true"><span>Account</span><span>Decision</span><span>Date &amp; time (PH)</span></div>
      <div class="ar-rows"></div>
      <div class="ar-pages" hidden><button>Previous</button><span></span><button>Next</button></div>
    </section>
    <dialog aria-labelledby="archiveDetailTitle"><div class="ar-drawer"></div></dialog>`;
    const get=sel=>host.querySelector(sel);
    const controls=Object.fromEntries([...host.querySelectorAll('[data-key]')].map(node=>[node.dataset.key,node]));
    for(const [k,v] of Object.entries(controls))if(saved[k]!=null)v.value=saved[k];
    const {period,search,type,role,sort}=controls;
    const dialog=get('dialog'),body=get('.ar-drawer'),list=get('.ar-rows'),status=get('[role=status]'),csv=get('.ar-export'),clear=get('.ar-clear'),pages=get('.ar-pages');
    const roles=[...host.querySelectorAll('[data-role-filter]')];
    function syncFilters(){
        for(const button of roles)button.setAttribute('aria-pressed',String(button.dataset.roleFilter===role.value));
        for(const group of type.querySelectorAll('[data-teachers]')){
            group.disabled=group.hidden=role.value==='student';
            if(group.disabled&&group.contains(type.selectedOptions[0]))type.value='';
        }
        type.classList.toggle('filtered',Boolean(type.value));
    }
    for(const button of roles)button.onclick=()=>{
        if(role.value===button.dataset.roleFilter)return;
        role.value=button.dataset.roleFilter;
        role.dispatchEvent(new Event('change'));
    };
    syncFilters();
    const profiles=new Map(),reviews=new Map();
    let records=[],filtered=[],page=saved.page||0,selected=saved.selected??(saved.page==null?initialRecordId:null),version=0,loading=true;
    function save(){
        host.decisionState={page,selected,...Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.value]))};
    }
    function identity(parent,r){
        const box=add(parent,'span','','ar-person');
        const initials=r.name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
        add(box,'span',r.available?initials:'—','ar-avatar').setAttribute('aria-hidden','true');
        const text=add(box,'span');
        add(text,'strong',r.name);
        add(text,'small',[labels[r.role],r.contact].filter(Boolean).join(' · ')||'Account unavailable');
    }
    function badge(parent,r){add(parent,'span',r.label,'ar-badge '+r.tone);}
    function show(r){
        selected=r.id;save();body.replaceChildren();
        const top=add(body,'div','','ar-heading');
        add(top,'h2','Decision details').id='archiveDetailTitle';
        add(top,'button','Close').onclick=()=>dialog.close();
        identity(body,r);badge(body,r);
        add(body,'p',r.date+' · '+r.time+' Philippine time');
        if(r.kind!=='name'){
            const access=add(body,'div','','ar-block');
            add(access,'small','Account access at the time');
            add(access,'strong',r.kind==='deletion'?'Inactive → Deleted':decisionAccessSummary(r));
        }
        const reason=add(body,'div','','ar-block');
        add(reason,'strong',r.kind==='name'?'Teacher’s reason for requesting a change':'Saved reason');
        add(reason,'p',r.reason||'No reason was recorded.');
        const audit=add(body,'details');
        add(audit,'summary','Record details');
        for(const [k,v] of [['Application revision',r.revision],['Administrator ID',r.actorId],['Account ID',r.userId],['Record ID',r.id]]){
            if(v){add(audit,'small',k);add(audit,'code',v);}
        }
        if(r.available)add(body,'button',r.kind?'View teacher account':'View account history','ar-primary').onclick=()=>{
            if(current()){dialog.close();onHistory(r);}
        };
        else add(body,'p','This account is no longer available.');
        dialog.showModal();dialog.scrollTop=0;
    }
    dialog.onclose=()=>{selected=null;save();};
    function draw(keep=false){
        if(loading||!current())return;
        const term=search.value.trim().toLowerCase(),cutoff=start(period.value);
        const range=records.filter(r=>!cutoff||r.at>=cutoff);
        const metrics=get('.ar-metrics');
        const metricKey=[period.value,version,range.length].join(':');
        if(!metrics.childElementCount||metrics.dataset.metrics!==metricKey){
            metrics.dataset.metrics=metricKey;
            metrics.replaceChildren();
            for(const [label,count,path] of [
                ['Total decisions',range.length,'M5 4h14v17H5z M9 8h6M9 12h6M9 16h4'],
                ['Applications approved',range.filter(r=>r.review==='approved').length,'M4 12l5 5L20 6'],
                ['Applications declined',range.filter(r=>r.review==='declined').length,'M6 6l12 12M18 6 6 18'],
                ['Account access changes',range.filter(r=>r.type==='access').length,'M12 2 3 6v6q0 6 9 10 9-4 9-10V6zM8 12l3 3 5-6']
            ]){
                const box=add(metrics,'div');
                box.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
                add(box,'span',label);
                const value=add(box,'strong',count);
                // Keep the final count available to assistive technology throughout the animation.
                if(count>0)box.addEventListener('animationstart',event=>{
                    if(event.target!==box||event.animationName!=='decisionCardRise')return;
                    const start=performance.now();
                    function frame(now){
                        const progress=Math.max(0,(now-start)/620);
                        if(progress>=1||!box.isConnected||document.body.classList.contains('lakbay-reduce-motion')||
                            matchMedia('(prefers-reduced-motion: reduce)').matches){
                            delete value.dataset.displayCount;
                            return;
                        }
                        value.dataset.displayCount=String(Math.floor(count*(1-(1-progress)**3)));
                        requestAnimationFrame(frame);
                    }
                    frame(start);
                });
            }
        }
        const [category,outcome]=type.value.split(':');
        filtered=range.filter(r=>(!role.value||role.value===r.role)&&(!category||category===r.type)&&
            (!outcome||outcome===(category==='application'?r.review:category==='name'?r.decision:r.status))&&
            [r.name,r.email,r.contact,r.userId,r.id,r.reason,r.label].some(v=>String(v||'').toLowerCase().includes(term)));
        if(sort.value==='old')filtered.reverse();
        const index=filtered.findIndex(r=>r.id===selected);
        if(keep&&index>=0)page=Math.floor(index/size);
        page=Math.min(page,Math.max(0,Math.ceil(filtered.length/size)-1));
        const offset=page*size;
        list.replaceChildren();
        const n=filtered.length;
        clear.hidden=!(term||role.value||type.value||period.value!=='all');
        csv.disabled=!n;
        get('.ar-columns').hidden=!n;
        status.textContent=(n>size?'Showing '+(offset+1)+'–'+Math.min(offset+size,n)+' of ':'')+n+(n===1?' decision':' decisions')+' · '+period.selectedOptions[0].textContent;
        if(!n){
            const empty=add(list,'div','','ar-empty');
            add(empty,'h3',records.length?'No matching decisions':'No decisions yet');
            add(empty,'p',records.length?'Change the period or clear your filters.':'Your saved reviews and account changes will appear here.');
        }
        for(const r of filtered.slice(offset,offset+size)){
            const row=add(list,'button','','ar-row');
            row.setAttribute('aria-haspopup','dialog');row.dataset.recordId=r.id;
            identity(row,r);badge(row,r);
            const time=add(row,'span','','ar-date');
            add(time,'span',r.date);add(time,'small',r.time+' PH');
            row.onclick=()=>show(r);
            if(keep&&r.id===selected&&!dialog.open){row.focus({preventScroll:true});show(r);}
        }
        pages.hidden=n<=size;pages.firstElementChild.disabled=!page;pages.lastElementChild.disabled=offset+size>=n;
        pages.querySelector('span').textContent='Page '+(page+1)+' of '+Math.ceil(n/size);
        save();
    }
    for(const node of Object.values(controls))node.addEventListener(node===search?'input':'change',()=>{syncFilters();page=0;selected=null;draw();});
    clear.onclick=()=>{period.value='all';search.value=role.value=type.value='';syncFilters();page=0;draw();search.focus();};
    for(const [button,delta] of [[pages.firstElementChild,-1],[pages.lastElementChild,1]])button.onclick=()=>{
        page+=delta;draw();list.querySelector('button')?.focus();
    };
    csv.onclick=()=>{if(current()&&!loading&&filtered.length)download(filtered);};
    async function update(rows){
        const request=++version;
        loading=true;csv.disabled=true;
        const ids=[...new Set(rows.map(r=>r.userId))].filter(id=>!profiles.has(id));
        const missing=rows.filter(r=>!r.kind&&!reviews.has(r.id));
        try{
            const data=await resolveDetails(ids,missing);
            if(!current()||request!==version)return;
            for(const [id,p] of data.profiles)profiles.set(id,p);
            for(const [id,r] of data.reviews)reviews.set(id,r);
            records=rows.map(r=>{
                const p=profiles.get(r.userId),review=reviews.get(r.id),at=r.createdAt?.toMillis();
                const role=r.role||p?.role;
                const available=Boolean(labels[p?.role])&&r.kind!=='deletion';
                const name=available?[p.firstName,p.lastName,p.nameSuffix].filter(Boolean).join(' ')||p.email||r.userId:p?.role==='deleted'||r.kind==='deletion'?'Deleted account':'Unavailable account';
                return {...r,...describe(r,review),name,available,role,at,email:p?.email,contact:role==='student'?p?.studentId||p?.email:p?.email,
                    date:at?calendar.format(at):'Date unavailable',time:at?clock.format(at):'',review:review?.decision,revision:review?.revision};
            });
            loading=false;draw(true);
        }catch{
            if(!current()||request!==version)return;
            dialog.close();list.replaceChildren();get('.ar-metrics').replaceChildren();pages.hidden=true;get('.ar-columns').hidden=true;
            status.textContent='Could not verify the decision details. Refresh to try again.';
        }
    }
    update(initial);
    return {update};
}
