import {mountCalendar} from './lakbay-calendar.js';
import {db} from './firebase-config.js';
import {collection, doc, getDocFromServer, onSnapshot, query, runTransaction, serverTimestamp, where}
    from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {appConfirm} from './app-dialog.js';

const kinds = {general:'General announcement', important:'Important notice', maintenance: 'Maintenance', update: 'System update'};
const postedDate = new Intl.DateTimeFormat('en-PH', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila'
});

function add(parent, tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    if (tag === 'button') node.type = 'button';
    parent.append(node);
    return node;
}

export function createComposer(uid, current, published) {
    const dialog = add(document.body, 'dialog', 'system-composer');
    const headingId = document.getElementById('systemComposerTitle') ? 'toolsComposerTitle' : 'systemComposerTitle';
    dialog.setAttribute('aria-labelledby', headingId);
    dialog.innerHTML = `
        <form>
            <header>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h5l11-5v16L8 15H3zM8 9v6m-4 0 2 6h3l-2-6m15-5v4"/></svg>
                <div><p class="compose-step">Step 1 of 2 · Write</p><h2 id="${headingId}">New announcement</h2></div>
                <button type="button" class="compose-close" aria-label="Close announcement editor"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
            </header>
            <div class="compose-progress" aria-hidden="true"></div>
            <div class="compose-scroll">
            <fieldset>
                <div class="compose-pair">
                    <label>Send to<select name="audience"><option value="published">Everyone</option><option value="teacher">Teachers only</option><option value="student">Students only</option></select></label>
                    <label>Type<select name="kind"><option value="general">General announcement</option><option value="important">Important notice</option><option value="maintenance">Maintenance</option><option value="update">System update</option></select></label>
                </div>
                <label><span>Title <small data-count="subject"></small></span>
                    <input name="subject" required maxlength="100" placeholder="e.g. New history lessons available">
                </label>
                <label><span>Message <small data-count="message"></small></span>
                    <textarea name="message" rows="4" required maxlength="1500"></textarea>
                </label>
                <section class="compose-delivery">
                    <h3><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/></svg>When to send <span>Philippine time</span></h3>
                    <div class="compose-timing" role="radiogroup" aria-label="When to send">
                        <label><input type="radio" name="timing" value="now" checked>Now</label>
                        <label><input type="radio" name="timing" value="later">Later</label>
                    </div>
                    <p class="compose-when"></p>
                    <div class="compose-pair">
                        <div class="nc-field" hidden>Send date and time<input type="datetime-local" name="start" disabled required></div>
                        <div class="nc-field">End date (optional)<input type="date" name="expiry"></div>
                    </div>
                    <p class="compose-hint"></p>
                </section>
            </fieldset>
            <article class="system-preview" hidden>
                <span class="system-kind"></span><h3></h3><p class="system-body"></p>
                <dl><div><dt>Recipients</dt><dd></dd></div><div><dt>When</dt><dd></dd></div><div><dt>Visible until</dt><dd></dd></div></dl>
            </article>
            </div>
            <p class="system-form-status" role="status"></p>
            <footer><button type="button">Cancel</button><button type="submit">Next: Review</button></footer>
        </form>`;
    const form = dialog.querySelector('form');
    let original;
    const {kind, subject, message, audience, expiry, timing, start} = form.elements;
    const fields = form.querySelector('fieldset');
    const preview = form.querySelector('article');
    const status = form.querySelector('[role=status]');
    const [back, submit] = form.querySelectorAll('footer button');
    const close=form.querySelector('.compose-close');
    close.onclick=()=>{if(!saving)dialog.close();};
    const syncDates=mountCalendar(dialog,{start,expiry});
    let saving = false;
    function updateFields() {
        start.disabled=timing.value!=='later';
        start.parentElement.hidden=start.disabled;
        syncDates();
        const at=start.disabled?Date.now():Date.parse(start.value+':00+08:00');
        start.setCustomValidity(!start.disabled&&start.value&&!(at>Date.now())?'Choose a future time in the Philippines.':'');
        expiry.setCustomValidity(expiry.value && Date.parse(expiry.value+'T23:59:59.999+08:00')<=at?'Choose the publication date or a later day.':'');
        message.placeholder = kind.value === 'maintenance'
            ? 'Tell readers when maintenance starts and what will be unavailable.'
            : 'What should readers know or do?';
        form.querySelector('[data-count=message]').textContent = message.value.length + ' / 1,500';
        form.querySelector('[data-count=subject]').textContent = subject.value.length + ' / 100';
        form.querySelector('.compose-when').textContent=start.disabled
            ? 'You’ll review the announcement before sending it.'
            : 'Pick a date and time. You’ll review it before scheduling.';
        form.querySelector('.compose-hint').textContent=[
            expiry.value?'The announcement disappears at 11:59 PM on the end date.':'Without an end date, it stays visible until you remove it.',
            kind.value==='maintenance'?'To pause site access, use Maintenance mode separately.':''
        ].filter(Boolean).join(' ');
        for (const input of [subject, message]) {
            input.setCustomValidity(input.value && !input.value.trim() ? 'Enter text here.' : '');
        }
    }
    function setPreview(show) {
        form.dataset.step=show?'review':'write';
        fields.hidden = show;
        preview.hidden = !show;
        status.textContent = '';
        dialog.querySelector('h2').textContent = show ? 'Review announcement' : original?'Edit announcement':'New announcement';
        form.querySelector('.compose-step').textContent=show?'Step 2 of 2 · Review':'Step 1 of 2 · Write';
        back.textContent = show ? 'Back to edit' : 'Cancel';
        submit.textContent = show ? (start.disabled?(original?'Send update now':'Send now'):'Schedule announcement') : 'Next: Review';
        if (show) {
            preview.querySelector('span').textContent = kinds[kind.value];
            const [to,when,until]=preview.querySelectorAll('dd');
            to.textContent=audience.selectedOptions[0].textContent;
            when.textContent=start.disabled?'Immediately after you send':postedDate.format(new Date(start.value+':00+08:00'))+' PH';
            until.textContent=expiry.value?postedDate.format(new Date(expiry.value+'T23:59:00+08:00'))+' PH':'Until removed';
            preview.querySelector('h3').textContent = subject.value.trim();
            preview.querySelector('p').textContent = message.value.trim();
            preview.tabIndex=-1;
            preview.focus({preventScroll:true});
        } else subject.focus({preventScroll:true});
        form.querySelector('.compose-scroll').scrollTop=0;
    }
    form.addEventListener('input',()=>{status.textContent='';updateFields();});
    back.addEventListener('click', () => {
        if (preview.hidden) dialog.close();
        else setPreview(false);
    });
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (saving || !current()) return;
        updateFields();
        if(!expiry.validity.valid||!start.validity.valid){setPreview(false);form.reportValidity();return;}
        if (preview.hidden) {
            setPreview(true);
            return;
        }
        saving = close.disabled = back.disabled = submit.disabled = true;
        submit.textContent = start.disabled?'Sending…':'Scheduling…';
        const ref = doc(collection(db, 'systemAnnouncements'));
        try {
            await runTransaction(db, async transaction => {
                if (!current()) throw Error('Account changed');
                if(original){
                    const prior=doc(db,'systemAnnouncements',original.id);
                    const latest=await transaction.get(prior);
                    if(!current()||latest.data()?.status!==original.status)throw Error('Announcement changed');
                    if(original.publishAt)transaction.delete(doc(db,'noticeSchedule',original.id));
                    transaction.update(prior,{previousStatus:original.status,status:'withdrawn',withdrawnBy:uid,withdrawnAt:serverTimestamp()});
                }
                const publishAt=start.disabled?null:new Date(start.value+':00+08:00');
                if(publishAt)transaction.set(doc(db,'noticeSchedule',ref.id),{at:publishAt,audience:audience.value,until:expiry.value?new Date(expiry.value+'T23:59:59.999+08:00'):null});
                transaction.set(ref, {
                    ...(publishAt?{publishAt,audience:audience.value}:{}),
                    ...(original?{replaces:original.id}:{}),
                    ...(expiry.value?{expiresAt:new Date(expiry.value+'T23:59:59.999+08:00')}:{}),
                    kind: kind.value, title: subject.value.trim(), body: message.value.trim(),
                    status: publishAt?'scheduled':audience.value, publishedBy: uid, publishedAt: serverTimestamp()
                });
            });
            if (current()) {
                dialog.close();
                published(!start.disabled);
            }
        } catch {
            submit.textContent=start.disabled?(original?'Send update now':'Send now'):'Schedule announcement';
            status.textContent = 'Check Active and Scheduled in Admin Tools before trying again. We couldn’t confirm the announcement was saved.';
        } finally {
            saving = close.disabled = back.disabled = submit.disabled = false;
        }
    });
    return {
        open(item,copy=false) {
            original=copy?null:item;
            form.reset();
            if(item){
                kind.value=item.kind; subject.value=item.title; message.value=item.body; audience.value=item.audience||item.previousStatus||item.status;
                if(!copy&&item.publishAt?.toMillis()>Date.now()){
                    timing.value='later';
                    start.value=new Date(item.publishAt.toMillis()+28800000).toISOString().slice(0,16);
                }
                if(!copy&&item.expiresAt)expiry.value=new Date(item.expiresAt.toMillis()+28800000).toISOString().slice(0,10);
            }
            updateFields();
            dialog.showModal();
            setPreview(false);
        },
        dispose() { dialog.close(); dialog.remove(); }
    };
}

export function mountSystemAnnouncements({system, footer, uid, role, current, signal, onUnread, closePanel, openPanel}) {
    const admin = role === 'admin';
    const heading = add(system, 'h3', 'notification-source', 'LakbayPanahon');
    const status = add(system, 'p', 'system-notice-status', 'Checking system notices…');
    status.setAttribute('role', 'status');
    const feed = add(system, 'div', 'system-feed');
    const storageKey = 'lakbay:system-notices:' + uid;
    const seen = new Set();
    let notices = [];
    let unsubscribe, composer;
    function readSeen() {
        try {
            const stored = JSON.parse(localStorage.getItem(storageKey));
            if (Array.isArray(stored)) for (const id of stored) seen.add(id);
        } catch { /* Keep read markers in memory when storage is unavailable. */ }
    }
    function updateUnread() {
        for (const item of feed.children) item.dataset.unread = String(!seen.has(item.dataset.id));
        onUnread(notices.filter(item => !seen.has(item.id)).length);
    }
    function markRead(id) {
        readSeen();
        seen.add(id);
        try {
            localStorage.setItem(storageKey, JSON.stringify(notices.map(item => item.id).filter(key => seen.has(key))));
        } catch { /* Read state still works for this page. */ }
        updateUnread();
    }
    readSeen();
    window.addEventListener('storage', event => {
        if (event.key === storageKey && current()) { readSeen(); updateUnread(); }
    }, {signal});

    if (admin) {
        composer = createComposer(uid, current, scheduled => {
            openPanel();
            status.textContent = scheduled?'Announcement scheduled.':'Announcement sent.';
        });
        const compose = () => { closePanel(); composer.open(); };
        const create = add(footer, 'button', 'system-create', 'New announcement');
        footer.prepend(create);
        create.addEventListener('click', compose);
        create.setAttribute('aria-haspopup', 'dialog');
    }

    const reader=add(document.body,'dialog','notice-reader');
    reader.setAttribute('aria-label','Announcement');
    reader.innerHTML=`<header><div><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h5l11-5v16L8 15H3zM8 9v6m-4 0 2 6h3l-2-6m15-5v4"/></svg><span></span></div>
        <button type="button" aria-label="Close announcement"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header>
        <div class="reader-track" aria-hidden="true"><i></i></div>
        <div class="reader-content" tabindex="0" role="region" aria-label="Announcement text"></div>
        <footer><button type="button" class="reader-done"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>Got it</button></footer>`;
    const content=reader.querySelector('.reader-content'),actions=reader.querySelector('footer');
    const track=reader.querySelector('.reader-track');
    function updateProgress(){
        const distance=content.scrollHeight-content.clientHeight;
        track.hidden=distance<2;
        track.firstElementChild.style.transform='scaleX('+Math.min(1,Math.max(0,content.scrollTop/(distance||1)))+')';
    }
    content.addEventListener('scroll',updateProgress,{passive:true});
    const resize=new ResizeObserver(updateProgress);
    resize.observe(content);
    let source,noticeId,disposed=false;
    reader.querySelector('header button').onclick=()=>reader.close();
    reader.querySelector('.reader-done').onclick=()=>reader.close('done');
    reader.onclose=()=>{
        if(disposed||!current()||reader.open)return;
        if(reader.returnValue==='done')closePanel();
        else {
            openPanel();
            (source?.isConnected?source:heading).focus({preventScroll:true});
        }
        content.replaceChildren();
        noticeId=null;
    };
    function openReader(trigger,items,from,href){
        if(!current()||reader.open||!items.length)return false;
        source=trigger;
        noticeId=href?null:items[0].id;
        reader.querySelector('header span').textContent=from;
        reader.dataset.source=href?'class':'system';
        reader.setAttribute('aria-label',items.length===1?items[0].title:'Class announcements');
        content.replaceChildren();
        actions.querySelectorAll('.reader-extra').forEach(el=>el.remove());
        for(const [index,item] of items.entries()){
            const article=add(content,'article','');
            article.dataset.kind=href?'class':item.kind;
            const meta=add(article,'div','reader-meta');
            add(meta,'span','',href?'Class announcement':kinds[item.kind]||'Announcement');
            if(items.length>1)add(meta,'b','reader-index',(index+1)+' of '+items.length);
            add(article,'h2','',item.title);
            if(item.time){
                const stamp=add(article,'time','reader-date',postedDate.format(item.time)+' PH time');
                stamp.dateTime=new Date(item.time).toISOString();
            }
            add(article,'p','',item.body);
        }
        if(href){
            const link=add(actions,'a','reader-extra','Open My Class');
            link.href=href;actions.prepend(link);
        }else if(admin){
            const remove=add(actions,'button','reader-extra','Withdraw announcement');
            remove.onclick=()=>withdraw(items[0],remove);actions.prepend(remove);
        }
        closePanel();
        reader.returnValue='';
        reader.showModal();
        content.scrollTop=0;
        updateProgress();
        content.focus({preventScroll:true});
        return true;
    }

    async function withdraw(item, button) {
        if (!await appConfirm('Remove “' + item.title + '” from everyone’s notifications?', {
            title: 'Withdraw announcement?', confirmLabel: 'Withdraw'
        }) || !current()) return;
        button.disabled = true;
        try {
            const ref = doc(db, 'systemAnnouncements', item.id);
            await runTransaction(db, async transaction => {
                const latest = await transaction.get(ref);
                if (current() && latest.data()?.status === item.status) {
                    if(item.publishAt)transaction.delete(doc(db,'noticeSchedule',item.id));
                    transaction.update(ref, {previousStatus:item.status,status: 'withdrawn', withdrawnBy: uid, withdrawnAt: serverTimestamp()});
                }
            });
            if (current()) {
                status.textContent = 'Announcement withdrawn.';
                if(reader.open&&noticeId===item.id)reader.close();
            }
        } catch {
            button.disabled = false;
            const failure=content.querySelector('[role=alert]')||add(content,'p','reader-error');
            failure.setAttribute('role','alert');failure.textContent='Could not withdraw this announcement. Check your connection and try again.';failure.scrollIntoView({block:'nearest'});
        }
    }
    heading.tabIndex = -1;
    function render() {
        status.textContent = notices.length ? '' : 'No current system notices.';
        const existing = new Map([...feed.children].map(node => [node.dataset.id, node]));
        for (const [index, item] of notices.entries()) {
            let entry = existing.get(item.id);
            existing.delete(item.id);
            if (!entry) {
                entry = add(feed, 'div', 'system-notice');
                entry.dataset.id = item.id;
                entry.dataset.kind = item.kind;
                const summary = add(entry, 'button', 'system-summary');
                summary.setAttribute('aria-haspopup','dialog');
                add(summary, 'span', 'system-kind', kinds[item.kind]);
                add(summary, 'strong', 'system-title', item.title);
                add(summary, 'time', 'system-posted', postedDate.format(item.time) + ' PH time').dateTime = new Date(item.time).toISOString();
                summary.onclick=()=>{
                    if(openReader(summary,[item],'LakbayPanahon'))markRead(item.id);
                };
            }
            if (feed.children[index] !== entry) feed.insertBefore(entry, feed.children[index]);
        }
        for (const entry of existing.values()) entry.remove();
        if(reader.open&&noticeId&&!notices.some(item=>item.id===noticeId))reader.close();
        updateUnread();
    }
    // Only delivery times are visible before publication. Firestore checks server time on each content read.
    let expiryTimer, stopSchedule, scheduleTimer, revision=0, immediate=[], scheduled=[];
    function combine(){
        notices=[...immediate,...scheduled]
            .filter(item=>!admin || item.publishedBy!==uid)
            .sort((a,b)=>b.time-a.time);
        expire();
    }
    function watchSchedule(){
        stopSchedule?.();clearTimeout(scheduleTimer);++revision;
        const targets=admin?['published','student','teacher']:['published',role];
        stopSchedule=onSnapshot(query(collection(db,'noticeSchedule'),where('audience','in',targets)),{includeMetadataChanges:true},snap=>{
            if(!current()||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
            const token=++revision;
            clearTimeout(scheduleTimer);
            async function deliver(){
                const now=Date.now();
                let next=Infinity;
                const due=snap.docs.filter(d=>{
                    if(d.data().until?.toMillis()<=now)return false;
                    const t=d.data().at.toMillis();
                    if(t>now)next=Math.min(next,t);
                    return t<=now;
                });
                const entries=await Promise.all(due.map(async d=>{
                    try{
                        const item=(await getDocFromServer(doc(db,'systemAnnouncements',d.id))).data();
                        if(item?.status==='scheduled')return {...item,id:d.id,time:item.publishAt.toMillis()};
                    }catch{next=Math.min(next,Date.now()+30000);}
                }));
                if(!current()||token!==revision)return;
                scheduled=entries.filter(Boolean);combine();
                if(Number.isFinite(next))scheduleTimer=setTimeout(deliver,Math.min(2147483647,Math.max(50,next-Date.now()+25)));
            }
            void deliver();
        },()=>{scheduled=[];combine();});
    }
    function expire(){
        clearTimeout(expiryTimer);
        notices=notices.filter(n=>!n.expiresAt||n.expiresAt.toMillis()>Date.now());
        render();
        const next=Math.min(...notices.filter(n=>n.expiresAt).map(n=>n.expiresAt.toMillis()));
        if(Number.isFinite(next))expiryTimer=setTimeout(expire,Math.min(2147483647,next-Date.now()+10));
    }
    function refresh() {
        unsubscribe?.();watchSchedule();
        status.textContent = 'Checking system notices…';
        const published = query(collection(db, 'systemAnnouncements'), where('status','in',admin?['published','teacher','student']:['published',role]));
        unsubscribe = onSnapshot(published, {includeMetadataChanges: true}, snapshot => {
            if (!current() || snapshot.metadata.hasPendingWrites) return;
            if (snapshot.metadata.fromCache) {
                status.textContent = 'Waiting for a connection to check system notices…';
                return;
            }
            immediate = snapshot.docs.map(record => ({
                ...record.data(), id: record.id, time: record.data().publishedAt.toMillis()
            })).sort((a,b) => b.time - a.time);
            combine();
        }, () => {
            if (!current()) return;
            immediate = [];
            combine();
            status.textContent = 'System notices could not load. Use Refresh to try again.';
        });
    }
    refresh();
    return {refresh,openReader,dispose() { disposed=true;resize.disconnect();reader.close();reader.remove();++revision;stopSchedule?.();clearTimeout(scheduleTimer);clearTimeout(expiryTimer); unsubscribe(); composer?.dispose(); }};
}
