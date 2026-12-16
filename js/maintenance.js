import {auth,db} from './firebase-config.js';
import {collection,doc,getDocFromServer,onSnapshot,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {appConfirm} from './app-dialog.js';

const setting=doc(db,'learningSettings','maintenance');
export const maintenanceMessage='LakbayPanahon is under maintenance. Teacher and student access is temporarily paused. Please try again later.';

// Firestore commits the start of the countdown. Estimate server time for display
// even on devices with incorrect clocks. Rules enforce the actual deadline.
let clock;
async function syncClock(){
    clock ??= fetch(location.pathname,{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(3000)})
        .then(response=>{
            const date=Date.parse(response.headers.get('date'));
            if(Number.isFinite(date))return date+500-performance.now();
        }).catch(()=>undefined);
    return clock;
}
function remaining(data,offset){
    if(!data?.enabled||!data.delaySeconds)return 0;
    const now=offset===undefined?Date.now():performance.now()+offset;
    return Math.max(0,Math.ceil((data.updatedAt.toMillis()+data.delaySeconds*1000-now)/1000));
}
function formatTime(seconds){
    return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
        .map(n=>String(n).padStart(2,'0')).join(':');
}
export async function maintenanceActive(){
    const data=(await getDocFromServer(setting)).data();
    return data?.enabled===true && (!data.delaySeconds || !remaining(data,await syncClock()));
}

function countdownBanner(){
    styles();
    const bar=document.createElement('aside');
    bar.className='maintenance-bar';
    bar.setAttribute('aria-label','Scheduled maintenance');
    bar.innerHTML=`<img src="../assets/brand/lakbay-sun.svg" width="34" height="34" alt="">
        <div><strong>Scheduled maintenance</strong><p></p></div><time role="timer"></time>`;
    const compact=/\/(quiz|mission|story|practice|chapter-challenge|journey-finale)\.html$/.test(location.pathname);
    const header=document.querySelector('.topbar');
    if(compact)bar.classList.add('compact');
    if(header && !compact)header.after(bar);
    else (document.querySelector('#loginContent,main')||document.body).prepend(bar);
    const warning=document.createElement('dialog');
    warning.className='maintenance-warning';
    warning.setAttribute('aria-label','Maintenance starts soon');
    warning.innerHTML='<h2>Maintenance starts soon</h2><p>You’ll be signed out in <b></b> seconds. Save your work now.</p><button type="button">Return to my work</button>';
    warning.querySelector('button').onclick=()=>warning.close();
    let warned=false;
    return {
        update(seconds,message){
            bar.dataset.level=seconds<=60?'urgent':seconds<=300?'soon':'normal';
            const text=message || (document.body.dataset.role==='student'?'Finish your current activity before sign-out.':'Save your work before automatic sign-out.');
            if(bar.querySelector('p').textContent!==text)bar.querySelector('p').textContent=text;
            bar.querySelector('time').textContent=formatTime(seconds);
            if(seconds<=10){
                warning.querySelector('b').textContent=seconds;
                if(!warned){
                    warned=true;
                    document.body.append(warning);
                    warning.showModal();
                }
            }
        },
        remove(){warning.close();warning.remove();bar.remove();}
    };
}
export function watchMaintenance(change,failed,showBanner=false){
    let timer,bar,revision=0;
    function reset(){
        ++revision;
        clearInterval(timer);
        bar?.remove();
        bar=undefined;
    }
    const unsubscribe=onSnapshot(setting,{includeMetadataChanges:true},async snapshot=>{
        if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
        reset();
        const id=revision;
        const data=snapshot.data();
        const offset=data?.delaySeconds?await syncClock():undefined;
        if(id!==revision)return;
        let last;
        function tick(){
            const seconds=remaining(data,offset);
            if(last===seconds)return;
            last=seconds;
            if(seconds && showBanner){
                bar??=countdownBanner();
                bar.update(seconds,data.message);
            }
            if(!seconds)reset();
            change(data?.enabled===true&&!seconds,seconds,data);
        }
        timer=setInterval(tick,250);
        tick();
    },error=>{reset();failed?.(error);});
    return ()=>{reset();unsubscribe();};
}

function styles(){
    if(document.getElementById('maintenanceStyles'))return;
    const link=document.createElement('link');
    link.id='maintenanceStyles';
    link.rel='stylesheet';
    link.href=new URL('../css/maintenance.css',import.meta.url).href;
    document.head.append(link);
}

export function showMaintenanceLogin(){
    const login=document.getElementById('loginContent');
    if(!login)return;
    styles();
    const notice=document.createElement('section');
    notice.className='maintenance-notice';
    notice.hidden=true;
    notice.setAttribute('role','status');
    notice.innerHTML=`
        <img src="../assets/brand/lakbay-sun.svg" alt="" width="62" height="62">
        <h2>We’re under maintenance</h2>
        <p>Teacher and student access is temporarily paused while we update LakbayPanahon.</p>
        <p>Your saved progress is safe. This page will reopen automatically when maintenance ends.</p>
        <button type="button" aria-expanded="false">Admin sign-in</button>`;
    login.prepend(notice);
    const toggle=notice.querySelector('button');
    toggle.addEventListener('click',()=>{
        const open=login.classList.toggle('maintenance-admin-login');
        toggle.setAttribute('aria-expanded',String(open));
        toggle.textContent=open?'Hide admin sign-in':'Admin sign-in';
        if(open)document.getElementById('loginEmail').focus();
    });
    let previous;
    watchMaintenance((enabled,seconds,data)=>{
        notice.querySelector('p').textContent=data?.message||'Teacher and student access is temporarily paused while we update LakbayPanahon.';
        if(previous===enabled)return;
        const restored=previous===true&&!enabled;
        previous=enabled;
        notice.hidden=!enabled;
        login.classList.toggle('maintenance-active',enabled);
        login.classList.remove('maintenance-admin-login');
        toggle.setAttribute('aria-expanded','false');
        toggle.textContent='Admin sign-in';
        if(restored){
            const message=document.getElementById('loginMessage');
            message.hidden=false;
            message.className='form-message success';
            message.textContent='Maintenance is complete. You can log in now.';
        }
    },()=>{ notice.hidden=true;login.classList.remove('maintenance-active'); },true);
}

export function mountMaintenanceControl(user,current){
    const tools=document.querySelector('[data-admin-page="environment"] #adminEnvironment');
    if(!tools)return;
    styles();
    const panel=document.createElement('section');
    panel.className='maintenance-control';
    panel.innerHTML=`
        <div class="maintenance-copy">
            <h2 id="maintenance-title">Maintenance mode</h2>
            <p id="maintenance-state" role="status">Checking site access…</p>
        </div>
        <button type="button" aria-describedby="maintenance-state" disabled>Manage maintenance</button>`;
    const notices=tools.querySelector('.ops-notices');
    if(notices)tools.querySelector('.ops-registration').after(panel);else tools.append(panel);
    function label(value,seconds=0){
        panel.dataset.phase=phase||'unknown';
        panel.dataset.countdown=seconds?'Starts in '+formatTime(seconds):'';
        const countdown=tools.querySelector('.ops-countdown');
        if(countdown)countdown.textContent=panel.dataset.countdown;
        panel.dataset.label=value;
        const badge=tools.querySelector('.ops-state');
        if(badge&&badge.textContent!==value)badge.textContent=value;
    }
    const detail=document.createElement('p');
    panel.querySelector('.maintenance-copy').append(detail);
    const status=panel.querySelector('p');
    const button=panel.querySelector('button');
    const dialog=document.createElement('dialog');
    dialog.className='maintenance-schedule';
    dialog.setAttribute('aria-labelledby','schedule-title');
    dialog.innerHTML=`
        <form>
            <h2 id="schedule-title">Schedule maintenance</h2>
            <p>When maintenance starts, teachers and students will be signed out. Unsaved work may be lost.</p>
            <label>Start maintenance in
                <select name="delay">
                    <option value="30">30 seconds</option><option value="60">1 minute</option>
                    <option value="300" selected>5 minutes</option><option value="900">15 minutes</option>
                    <option value="1800">30 minutes</option><option value="3600">1 hour</option>
                    <option value="custom">Custom duration</option><option value="0">Immediately (no warning)</option>
                </select>
            </label>
            <div class="maintenance-duration" hidden>
                <input name="amount" aria-label="Duration" type="number" required min="1" max="86400" step="1" inputmode="numeric" disabled>
                <select name="unit" aria-label="Time unit"><option value="1">Seconds</option><option value="60">Minutes</option><option value="3600">Hours</option></select>
            </div>
            <label>Public message (optional)<textarea name="message" rows="2" maxlength="160" placeholder="We’re updating LakbayPanahon. Please save your work."></textarea></label>
            <p>Admins can still sign in to reopen the site.</p>
            <footer><button type="button">Cancel</button><button type="submit">Review maintenance</button></footer>
        </form>
        <form hidden class="maintenance-review">
            <h2>Confirm site maintenance</h2>
            <p class="maintenance-impact"></p>
            <p>Teachers and students may lose unsaved work. Access will stay paused until an admin reopens the site.</p>
            <label>Type PAUSE to confirm
                <input name="confirmation" autocomplete="off" spellcheck="false" required pattern="PAUSE">
            </label>
            <footer><button type="button">Back</button><button type="submit" disabled>Confirm</button></footer>
        </form>`;
    document.body.append(dialog);
    const form=dialog.querySelector('form');
    const {delay,amount,unit,message}=form.elements;
    const submit=form.querySelector('[type="submit"]');
    const review=dialog.querySelector('.maintenance-review');
    const confirm=review.querySelector('[type="submit"]');
    const phrase=review.elements.confirmation;
    let pending;
    function edit(){
        pending=undefined;
        review.hidden=true;
        review.reset();
        confirm.disabled=true;
        form.hidden=false;
        dialog.setAttribute('aria-labelledby','schedule-title');
    }
    review.querySelector('h2').id='maintenance-review-title';
    review.querySelector('[type="button"]').onclick=()=>{edit();delay.focus();};
    phrase.oninput=()=>{confirm.disabled=busy||phrase.value!=='PAUSE';};
    form.onchange=()=>{
        amount.disabled=delay.value!=='custom';
        amount.parentElement.hidden=amount.disabled;
        amount.max=86400/Number(unit.value);
    };
    form.querySelector('[type="button"]').onclick=()=>dialog.close();
    let busy=false,version,phase;
    const stop=watchMaintenance((closed,seconds,data)=>{
        if(!current())return;
        version=data?.updatedAt?.toMillis();
        phase=closed?'active':seconds?'scheduled':'open';
        if(phase!=='open')dialog.close();
        label(closed?'Under maintenance':seconds?'Maintenance scheduled':'Site online',seconds);
        detail.textContent=phase==='open'?'':[seconds?'Starts '+new Date(version+data.delaySeconds*1000).toLocaleString('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'})+' PH time':'',data.message].filter(Boolean).join(' \u00b7 ');
        panel.dataset.enabled=String(phase!=='open');
        button.textContent=closed?'Reopen site':seconds?'Cancel countdown':'Schedule maintenance';
        button.disabled=busy;
        if(seconds){
            if(!status.querySelector('time'))status.innerHTML='Automatic sign-out in <time role="timer"></time>';
            status.querySelector('time').textContent=formatTime(seconds);
        }else status.textContent=closed?'Maintenance is on. Only admins can enter.'
            :'Site open. Maintenance signs out all teachers and students.';
    },()=>{
        phase=undefined;
        button.disabled=true;
        dialog.close();
        label('Status unavailable');detail.textContent='';status.textContent='Could not check site access. Reload Admin Tools to retry.';
    });
    async function save(config,expected){
        if(!current()||busy||!phase)return;
        busy=true;
        button.disabled=true;
        submit.disabled=true;
        try{
            await runTransaction(db,async transaction=>{
                const snapshot=await transaction.get(setting);
                if(!current()||auth.currentUser!==user||snapshot.data()?.updatedAt?.toMillis()!==expected)
                    throw Error('Session or schedule changed');
                transaction.set(setting,{...config,updatedAt:serverTimestamp()});
                transaction.set(doc(collection(db,'maintenanceEvents')),{actor:user.uid,at:serverTimestamp(),enabled:config.enabled,delaySeconds:config.delaySeconds||0});
            });
            dialog.close();
        }catch{
            dialog.close();
            phase=undefined;
            label('Status unavailable');status.textContent='Could not confirm site access. Reload Admin Tools to check before trying again.';
        }finally{
            busy=false;
            button.disabled=!phase;
            submit.disabled=false;
        }
    }
    form.onsubmit=event=>{
        event.preventDefault();
        if(phase!=='open'||busy||form.hidden)return;
        const delaySeconds=delay.value==='custom'?Number(amount.value)*Number(unit.value):Number(delay.value);
        pending={config:{enabled:true,delaySeconds,message:message.value.trim()},version};
        review.querySelector('.maintenance-impact').textContent=delaySeconds
            ?'All teachers and students will be signed out after a countdown of '+formatTime(delaySeconds)+' (hours, minutes, seconds).'
            :'All teachers and students will be signed out immediately, without a countdown.';
        review.querySelector('.maintenance-impact').textContent+=' Message: '+(pending.config.message||maintenanceMessage);
        confirm.textContent=delaySeconds?'Start countdown':'Sign users out now';
        form.hidden=true;
        review.hidden=false;
        dialog.setAttribute('aria-labelledby','maintenance-review-title');
        phrase.focus();
    };
    review.onsubmit=event=>{
        event.preventDefault();
        if(!pending||phase!=='open'||busy||review.hidden||phrase.value!=='PAUSE'||!dialog.open)return;
        confirm.disabled=true;
        review.querySelector('[type="button"]').disabled=true;
        void save(pending.config,pending.version).finally(()=>{
            review.querySelector('[type="button"]').disabled=false;
        });
    };
    button.addEventListener('click',async()=>{
        if(busy||!current()||!phase)return;
        if(phase==='open'){
            edit();
            form.reset();
            form.onchange();
            dialog.showModal();
            return;
        }
        const expected=version,previous=phase;
        const cancel=phase==='scheduled';
        const confirmed=await appConfirm(cancel?'Teachers and students will stay signed in. The countdown will disappear.'
            :'Teachers and students will be able to log in and use LakbayPanahon again.',{
            title:cancel?'Cancel scheduled maintenance?':'Reopen LakbayPanahon?',
            confirmLabel:cancel?'Cancel countdown':'Reopen site'
        });
        if(confirmed&&previous===phase)await save({enabled:false},expected);
    });
    return ()=>{stop();dialog.close();dialog.remove();panel.remove();};
}
