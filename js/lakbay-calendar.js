const postedDate = new Intl.DateTimeFormat('en-PH', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila'
});

function calendarNode(parent, tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    if (tag === 'button') node.type = 'button';
    parent.append(node);
    return node;
}

export function mountCalendar(host,{start,expiry,deadline,controls}){
    const due=Boolean(deadline);
    const pad=n=>String(n).padStart(2,'0');
    const ph=ms=>new Date(ms+28800000).toISOString().slice(0,16);
    const iso=d=>d.toISOString().slice(0,10);
    const day=s=>new Date(s+'T00:00:00Z');
    const format=(d,options)=>d.toLocaleDateString('en-US',{...options,timeZone:'UTC'});
    const long=d=>format(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
    const picker=calendarNode(host,'dialog','notice-calendar');
    picker.setAttribute('aria-label','Choose date');
    picker.innerHTML=`<div class="nc-sky"><span>PHILIPPINE TIME</span><h3></h3></div>
        <div class="nc-main"><div class="nc-month"><button type="button" aria-label="Previous month">‹</button>
        <strong aria-live="polite"></strong><button type="button" aria-label="Next month">›</button></div>
        <div class="nc-week" aria-hidden="true"> <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span></div>
        <div class="nc-days" role="group" aria-label="Days"></div>
        <div class="nc-time"><b>Time</b><select aria-label="Hour"></select>:<select aria-label="Minute"></select><select aria-label="AM or PM"><option>AM</option><option>PM</option></select></div>
        <p class="nc-choice" role="status"></p><div class="nc-actions"><button type="button">Today</button><button type="button">Clear</button><button type="button">Cancel</button><button type="button">Apply</button></div></div>`;
    const get=q=>picker.querySelector(q);
    const [prev,next,today,clear,cancel,apply]=picker.querySelectorAll('button');
    const [hour,minute,period]=picker.querySelectorAll('select');
    for(let h=1;h<=12;h++)hour.add(new Option(pad(h)));
    for(let m=0;m<60;m++)minute.add(new Option(pad(m)));
    const buttons=new Map();
    let input,selected,minimum,month;
    const timed=()=>input===start;
    const value=()=>selected+(timed()?'T'+pad(Number(hour.value)%12+(period.value==='PM'?12:0))+':'+minute.value:'');
    function check(){
        if(due)minimum=ph(Date.now()).slice(0,10);
        const past=timed()&&Date.parse(value()+':00+08:00')<=Date.now();
        apply.disabled=past||selected<minimum;
        get('.nc-choice').textContent=past?'Choose a later time or another day.':long(day(selected))+(timed()?'':' · 11:59 PM');
    }
    function draw(focus){
        const grid=get('.nc-days');
        grid.replaceChildren();
        get('.nc-month strong').textContent=format(month,{month:'long',year:'numeric'});
        prev.disabled=iso(month).slice(0,7)<=minimum.slice(0,7);
        const count=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,0)).getUTCDate();
        let first;
        for(let i=1;i<=count;i++){
            const date=new Date(month);date.setUTCDate(i);
            const key=iso(date),b=calendarNode(grid,'button','',String(i));
            if(i===1)b.style.gridColumnStart=String(date.getUTCDay()+1);
            b.disabled=key<minimum;b.tabIndex=-1;b.dataset.day=key;
            b.setAttribute('aria-label',long(date));b.setAttribute('aria-pressed',String(key===selected));
            if(key===ph(Date.now()).slice(0,10))b.setAttribute('aria-current','date');
            if(!b.disabled)first??=b;
            b.onclick=()=>{selected=key;draw(key);};
        }
        const target=grid.querySelector('[data-day="'+(focus||selected)+'"]')||first;
        if(target){target.tabIndex=0;if(focus)target.focus();}
        check();
    }
    function navigate(key,focus=true){
        month=day(key.slice(0,7)+'-01');draw(focus?key:null);
    }
    get('.nc-days').onkeydown=e=>{
        const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
        if(!delta)return;
        e.preventDefault();
        const date=day(e.target.dataset.day);date.setUTCDate(date.getUTCDate()+delta);
        if(iso(date)>=minimum)navigate(iso(date));
    };
    for(const [button,step] of [[prev,-1],[next,1]])button.onclick=()=>{month.setUTCMonth(month.getUTCMonth()+step);draw();};
    today.onclick=()=>{selected=ph(Date.now()).slice(0,10);navigate(selected);};
    picker.onchange=check;
    cancel.onclick=()=>picker.close();
    function commit(v){
        if(input.disabled)return picker.close();
        input.value=v;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        if(!due)host.querySelector('.system-form-status').textContent='';
        picker.close();
    }
    clear.onclick=()=>commit('');
    apply.onclick=()=>{check();if(!apply.disabled)commit(value());};
    function open(field){
        input=field;
        const now=ph(Date.now()),suggested=ph(Date.now()+3600000);
        minimum=now.slice(0,10);
        if(start&&!timed()&&!start.disabled&&start.value.slice(0,10)>minimum)minimum=start.value.slice(0,10);
        selected=field.value.slice(0,10)||(timed()?suggested.slice(0,10):minimum);
        if(selected<minimum)selected=minimum;
        const clock=field.value||suggested,h=Number(clock.slice(11,13));
        hour.value=pad(h%12||12);minute.value=clock.slice(14,16);period.value=h>=12?'PM':'AM';
        get('h3').textContent=timed()?'Choose send time':due?'Choose due date':'Choose end date';
        get('.nc-time').hidden=!timed();
        apply.textContent=timed()?'Set time':'Set date';
        clear.hidden=timed()||!field.value;today.disabled=minimum>now.slice(0,10);
        navigate(selected,false);picker.showModal();get('[tabindex="0"]')?.focus();
    }
    for(const field of due?[deadline]:[start,expiry]){
        field.hidden=true;
        const btn=calendarNode(controls||field.parentElement,'button','nc-trigger');
        btn.setAttribute('aria-haspopup','dialog');
        btn.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18M7 15h3m3 0h3"/></svg><span></span>';
        btn.onclick=()=>{if(!field.disabled)open(field);};
        if(!due)field.oninvalid=e=>{
            e.preventDefault();
            host.querySelector('.system-form-status').textContent=field.validationMessage;
            if(!field.closest('fieldset').hidden)btn.focus();
        };
        buttons.set(field,btn);
    }
    return ()=>{
        for(const [field,btn] of buttons){
            const v=field.value;
            const text=v?(field===start?postedDate.format(new Date(v+':00+08:00')):long(day(v))):field===start?'Choose date and time':due?'Choose due date':'Add end date';
            btn.querySelector('span').textContent=text;
            btn.setAttribute('aria-label',(field===start?'Send time, Philippine time: ':due?'Due date: ':'End date: ')+text);
        }
    };
}


export function mountDeadlineCalendar(input,controls){
    if(!document.getElementById('notificationStyles')){
        const style=document.createElement('link');
        style.id='notificationStyles';
        style.rel='stylesheet';
        style.href=new URL('../css/notifications.css',import.meta.url).href;
        document.head.append(style);
    }
    const host=calendarNode(document.body,'div','lp-date-host');
    const sync=mountCalendar(host,{deadline:input,controls});
    const trigger=controls.querySelector('.nc-trigger');
    trigger.setAttribute('aria-describedby','assignmentDueHelp');
    input.addEventListener('input',sync);
    input.addEventListener('change',sync);
    input.form.addEventListener('reset',()=>queueMicrotask(sync));
    sync();
    return sync;
}
