import {teacherPlanRequest} from './teacher-plan-client.js';

const philippinesDate = new Intl.DateTimeFormat('en-PH', {dateStyle:'medium', timeZone:'Asia/Manila'});
const pesos = new Intl.NumberFormat('en-PH', {style:'currency', currency:'PHP'});
const statusLabels = {
    free:'Free', checkout:'Checkout started', pending:'Payment pending', initial_failed:'Payment failed',
    active:'Active', ending:'Renewal canceled', past_due:'Past due', expired:'Ended'
};

function add(parent, tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    parent.append(element);
    return element;
}

const pageSize=10;
const money=cents=>pesos.format(cents/100);
const date=ms=>ms?philippinesDate.format(ms):'—';
const stamp=new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'});
const paymentLabels={paid:'Successful',failed:'Failed',no_charge:'No charge'};
const type=p=>p.kind==='activation'?'Plus activation':p.kind==='renewal'?'Renewal':'Initial payment';
const name=r=>r.name||r.email||'Unavailable teacher';
const active=r=>['active','ending'].includes(r.state)&&r.periodEnd>Date.now();
const state=r=>!active(r)&&['active','ending'].includes(r.state)?'expired':r.state;
const plan=r=>active(r)?'Plus':'Free';
const startOfPeriod=(period,now=Date.now())=>{
    if(period==='all')return 0;
    const ph=new Date(now+8*3600000);
    return Date.UTC(ph.getUTCFullYear(),ph.getUTCMonth(),period==='month'?1:ph.getUTCDate()-29)-8*3600000;
};
function mountPeriodPicker(select){
    const picker=select.parentElement;
    const trigger=add(picker,'button','','period-trigger');
    trigger.type='button';
    trigger.id='periodTrigger';
    trigger.setAttribute('aria-labelledby','periodLabel periodValue');
    trigger.setAttribute('aria-expanded','false');
    trigger.setAttribute('aria-controls','periodChoices');
    picker.querySelector('label').htmlFor=trigger.id;
    trigger.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2"/></svg><span id="periodValue"></span>';
    const menu=add(picker,'div','','period-menu');
    menu.id='periodChoices';menu.hidden=true;
    menu.setAttribute('role','group');
    menu.setAttribute('aria-labelledby','periodLabel');
    select.hidden=true;
    const choices=Array.from(select.options,option=>{
        const button=add(menu,'button','','period-option');
        button.type='button';
        add(button,'span',option.textContent);
        add(button,'small');
        button.onclick=()=>{
            select.value=option.value;
            close(true);
            select.dispatchEvent(new Event('change',{bubbles:true}));
        };
        return button;
    });
    add(menu,'small','Dates use Philippine time','period-zone');
    function sync(){
        const now=Date.now();
        trigger.querySelector('span').textContent=select.selectedOptions[0].textContent;
        choices.forEach((button,i)=>{
            const from=startOfPeriod(select.options[i].value,now);
            button.setAttribute('aria-pressed',String(i===select.selectedIndex));
            button.querySelector('small').textContent=from?date(from)+' – '+date(now):'Every saved payment attempt';
        });
    }
    function close(focus=false){
        menu.hidden=true;trigger.setAttribute('aria-expanded','false');
        if(focus)trigger.focus({preventScroll:true});
    }
    function open(){
        sync();menu.hidden=false;trigger.setAttribute('aria-expanded','true');
        choices[select.selectedIndex].focus({preventScroll:true});
        menu.scrollIntoView({block:'nearest'});
    }
    trigger.onclick=()=>menu.hidden?open():close(true);
    picker.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&!menu.hidden){event.preventDefault();close(true);return;}
        if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
        event.preventDefault();
        if(menu.hidden){open();return;}
        const index=choices.indexOf(document.activeElement);
        const next=event.key==='Home'?0:event.key==='End'?choices.length-1:
            (index+(event.key==='ArrowDown'?1:-1)+choices.length)%choices.length;
        choices[next].focus();
    });
    picker.addEventListener('focusout',event=>{
        if(event.relatedTarget&&!picker.contains(event.relatedTarget))close();
    });
    document.addEventListener('pointerdown',event=>{if(!menu.hidden&&!picker.contains(event.target))close();});
    select.addEventListener('change',sync);
    sync();
    return {sync,trigger,close};
}
function csvCell(value){
    let s=String(value??'');
    if(/^\s*[=+@-]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
}
function download(rows){
    const headers=['Teacher','Email','Type','Date (PH)','Date basis','PHP (simulated)','Result','Test record key'];
    const data=rows.map(({teacher:t,payment:p})=>[t.name,t.email,type(p),stamp.format(p.at),p.scheduled?'Cycle date':'Attempt',(p.amount/100).toFixed(2),paymentLabels[p.status],p.reference]);
    const csv=[headers,...data].map(row=>row.map(csvCell).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;link.download='lakbay-test-payments.csv';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function identity(host,t){
    const box=add(host,'span','','bill-identity');
    box.dataset.palette=String(Array.from(t.id||name(t)).reduce((sum,c)=>sum+c.codePointAt(0),0)%4);
    const initials=(name(t).trim()||'?').split(/\s+/);
    add(box,'span',(initials[0][0]+(initials.length>1?initials.at(-1)[0]:'')).toUpperCase(),'bill-avatar').ariaHidden='true';
    const copy=add(box,'span','');
    add(copy,'strong',name(t));
    if(t.name&&t.email)add(copy,'small',t.email);
    return copy;
}
function badge(host,label,tone){
    const el=add(host,'span',label||'Unavailable','bill-badge');
    el.dataset.tone=tone;
}
const phClock=new Intl.DateTimeFormat('en-PH',{timeStyle:'short',timeZone:'Asia/Manila'});
function paymentRow(row,p,labels){
    row.dataset.result=p.status;
    function field(index,style){
        const cell=add(row,'span','','bill-cell '+style);
        add(cell,'small',labels[index]);
        return cell;
    }
    const when=field(1,'payment-date');
    add(when,'span',date(p.at));
    add(when,'span',p.scheduled?'Cycle date':phClock.format(p.at),'bill-date');
    const kind=field(2,'payment-kind');
    const tag=add(kind,'span',type(p));
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('aria-hidden','true');icon.setAttribute('viewBox','0 0 24 24');
    icon.innerHTML=p.kind==='renewal'?'<path d="M4 11a8 8 0 0 1 14-4l2 3m0-6v6h-6M20 13a8 8 0 0 1-14 4l-2-3m0 6v-6h6"/>':'<path d="M3 5h18v14H3zM3 10h18M7 15h4"/>';
    tag.prepend(icon);
    add(field(3,'payment-amount'),'strong',money(p.amount));
    badge(field(4,'payment-result'),paymentLabels[p.status],p.status);
}
function openDetails(dialog,t,chosen){
    const body=dialog.firstElementChild;
    body.replaceChildren();
    const top=add(body,'div','','billing-top');
    add(top,'strong',chosen?'Payment details':'Subscription details').id='billingDetailTitle';
    const close=add(top,'button','Close','secondary');
    close.onclick=()=>dialog.close();
    const profile=add(body,'div','','billing-profile');
    identity(profile,t).querySelector('strong').id='billingTeacher';
    if(t.hasAccount)add(profile,'a','View teacher account →').href='admin-accounts.html?role=teacher&account='+encodeURIComponent(t.id);
    if(chosen){
        const receipt=add(body,'div','','bill-entry chosen');
        const heading=add(receipt,'div','','billing-top');
        add(heading,'strong',type(chosen));badge(heading,paymentLabels[chosen.status],chosen.status);
        add(receipt,'strong',money(chosen.amount),'receipt-value');
        add(receipt,'small',chosen.scheduled?date(chosen.at)+' · Cycle date':stamp.format(chosen.at)+' PH');
        add(receipt,'small',chosen.status==='no_charge'?'Plus activated without payment':chosen.status==='paid'?'Simulated payment · No real charge':'Payment failed · No charge');
        if(chosen.reference)add(receipt,'small','Test record key · '+chosen.reference);
        add(body,'h3','Current subscription');
    }
    const list=add(body,'dl','');
    const paid=t.payments.filter(p=>p.status==='paid');
    for(const [key,value] of [
        ['Current plan','Teacher Lakbay '+plan(t)],['Subscription status',statusLabels[state(t)]||'Unavailable'],
        ['Renewal',state(t)==='ending'?'Canceled':state(t)==='past_due'?'Past due':state(t)==='expired'?'Ended':'—'],
        ['Provider',t.provider==='Xendit Test'?'Xendit':t.provider],['Period started',date(t.periodStart)],['Access until',date(t.periodEnd)],
        ['Successful payments',paid.length],['Total paid',money(paid.reduce((n,p)=>n+p.amount,0))]
    ]){
        if(value==='—')continue;
        const line=add(list,'div','');
        add(line,'dt',key);
        const detail=add(line,'dd','');
        if(key==='Subscription status')badge(detail,value,state(t));
        else detail.textContent=value;
    }
    if(!chosen||t.payments.length>1)add(body,'h3',chosen?'Other payment attempts':'Payment history');
    if(!t.payments.length)add(body,'p','No payments recorded yet.');

    for(const p of t.payments){
        if(p===chosen)continue;
        const entry=add(body,'div','','bill-entry');

        const head=add(entry,'div','','billing-top');
        add(head,'strong',type(p)+' · '+money(p.amount));badge(head,paymentLabels[p.status],p.status);
        add(entry,'small',stamp.format(p.at)+' PH'+(p.scheduled?' · Cycle date':''));
        if(p.reference)add(entry,'small','Test record key · '+p.reference);
    }
    dialog.showModal();dialog.scrollTop=0;

}

export function mountSubscriptions(root){
    const get=id=>root.querySelector('#'+id);
    const overview=root.querySelector('.subscription-overview'),results=root.querySelector('.admin-subscription-results');
    const status=root.querySelector('[role=status]'),dialog=get('billingDetails');
    const period=get('billingPeriod'),search=get('billingSearch'),filter=get('billingFilter'),sort=get('billingSort');
    const periodPicker=mountPeriodPicker(period);
    const plans=get('billingPlans'),payments=get('billingPayments'),csv=get('billingExport');
    const prev=get('adminSubscriptionsPrevious'),next=get('adminSubscriptionsNext');
    let teachers=[],matches=[],page=0,history=false,request=0,ready=false;
    const clearFilters=get('billingClear');
    const groups=[
        ['plus','Active Plus',['active','ending']],
        ['pending','Checkout in progress',['checkout','pending']],
        ['failed','Payment issues',['initial_failed','past_due']],
        ['ended','Expired',['expired']],
        ['free','Free plan',['free']]
    ];
    const selection=[{filter:'',sort:'recent'},{filter:'',sort:'recent'}];
    function clearSearch(){
        search.value='';filter.value='';page=0;render();search.focus();
    }
    clearFilters.onclick=clearSearch;
    function switchView(show){
        if(sort.options.length)selection[Number(history)]={filter:filter.value,sort:sort.value};
        history=show;page=0;
        results.classList.toggle('payment-list',show);
        plans.setAttribute('aria-pressed',String(!show));payments.setAttribute('aria-pressed',String(show));
        csv.hidden=!show;
        sort.replaceChildren(new Option(show?'Newest first':'Latest attempt first','recent'),
            new Option('Teacher name (A–Z)','name'),
            show?new Option('Oldest first','old'):new Option('Access ends soonest','end'));
        sort.value=selection[Number(show)].sort;
        get('billingFilterLabel').textContent=show?'Payment result':'Subscription status';
        filter.replaceChildren(new Option(show?'All results':'All subscriptions',''));
        for(const [k,v] of show?Object.entries(paymentLabels):groups)filter.add(new Option(v,k));
        filter.value=selection[Number(show)].filter;
        render();
    }
    function render(){
        if(!ready)return;
        const now=Date.now(),from=startOfPeriod(period.value,now);
        const entries=teachers.flatMap(teacher=>teacher.payments.filter(p=>p.at>=from&&p.at<=now).map(payment=>({teacher,payment})));
        const successful=entries.filter(e=>e.payment.status==='paid');
        const range=period.selectedOptions[0].textContent;
        const activeCount=teachers.filter(active).length;
        const cents=successful.reduce((n,e)=>n+e.payment.amount,0);
        const total=money(cents);
        const failures=entries.filter(e=>e.payment.status==='failed').length;
        const metricKey=[period.value,activeCount,failures,successful.length,total].join(':');
        if(!overview.childElementCount||overview.dataset.metrics!==metricKey){
            overview.dataset.metrics=metricKey;
            overview.replaceChildren();
            for(const [label,value,context,icon] of [
                ['Active Plus',activeCount,'Right now','M3 6l5 4 4-6 4 6 5-4-2 12H5zM6 21h12'],
                ['Successful payments',successful.length,range,'M4 12l5 5L20 6'],
                ['Failed attempts',failures,range,'M12 3L2 21h20zM12 10v4m0 3v.2'],
                ['Total earnings',total,range,'M8 21V4h6a5 5 0 0 1 0 10H8M4 8h18M4 11h18']
            ]){
                const tile=add(overview,'div','');
                const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
                svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
                svg.innerHTML='<path d="'+icon+'"/>';tile.append(svg);
                add(tile,'span',label);
                const figure=add(tile,'strong',value,value.toString().length>10?'long-value':'');
                add(tile,'small',context);
                const currency=typeof value==='string';
                const target=currency?cents:value;
                // Start only after the loading screen clears. Keep the saved value in the DOM.
                if(target>0)tile.addEventListener('animationstart',event=>{
                    if(event.animationName!=='billingCardIn'||event.target!==tile)return;
                    const start=performance.now();
                    function tick(now){
                        const progress=Math.min(1,Math.max(0,(now-start)/620));
                        if(!tile.isConnected||progress===1||document.body.classList.contains('lakbay-reduce-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches){
                            delete figure.dataset.counting;
                            return;
                        }
                        const current=Math.floor(target*(1-(1-progress)**3));
                        figure.dataset.counting=currency?money(current):String(current);
                        requestAnimationFrame(tick);
                    }
                    requestAnimationFrame(tick);
                });
            }
        }
        const q=search.value.trim().toLowerCase();
        const found=t=>[name(t),t.email].some(v=>v?.toLowerCase().includes(q));
        const latest=t=>t.payments[0]?.at||0;
        const allowed=groups.find(([key])=>key===filter.value)?.[2];
        const byName=(a,b)=>name(a).localeCompare(name(b),'en',{sensitivity:'base'});
        matches=history?entries.filter(({teacher:t,payment:p})=>found(t)&&(!filter.value||filter.value===p.status)).sort((a,b)=>{
                if(sort.value==='name')return byName(a.teacher,b.teacher)||b.payment.at-a.payment.at;
                return sort.value==='old'?a.payment.at-b.payment.at:b.payment.at-a.payment.at;
            })
            :teachers.filter(t=>found(t)&&(!allowed||allowed.includes(state(t)))).sort((a,b)=>{
                if(sort.value==='name')return byName(a,b);
                if(sort.value==='end')return (active(a)?a.periodEnd:Infinity)-(active(b)?b.periodEnd:Infinity)||byName(a,b);
                return latest(b)-latest(a)||byName(a,b);
            }).map(teacher=>({teacher}));
        clearFilters.hidden=!matches.length||!(q||filter.value);
        filter.classList.toggle('has-filter',Boolean(filter.value));
        const start=page*pageSize;
        prev.disabled=!page;next.disabled=start+pageSize>=matches.length;
        prev.parentElement.hidden=matches.length<=pageSize;csv.disabled=!matches.length;
        results.replaceChildren();
        const count=matches.length;
        const noun=history?'history record':'subscription';
        const amount=count>pageSize?'Showing '+(start+1)+'–'+Math.min(start+pageSize,count)+' of '+count:count;
        status.textContent=count?amount+' '+noun+(count===1?'':'s')+(history?' · '+range:''):'';
        if(!matches.length){
            const empty=add(results,'div','','bill-empty');
            const symbol=add(empty,'span','','bill-symbol');
            symbol.innerHTML=q||filter.value?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0"/></svg>':history?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2"/></svg>':'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 5h18v14H3zM3 10h18M7 15h4M16 15h1"/></svg>';
            add(empty,'strong',q||filter.value?'No matching records':history?'No payments in this period':'No subscriptions yet');
            add(empty,'p',q||filter.value?'Try a different name or email, or clear your filters.':history?(period.value==='all'?'Saved payment attempts will appear here.':'Try a longer payment period.'):'When a teacher starts checkout, you’ll see their plan, status and payment details here.');
            if(q||filter.value||history&&period.value!=='all'){
                const clear=add(empty,'button',q||filter.value?'Clear filters':'Show all saved history','secondary');
                clear.type='button';
                clear.onclick=()=>{
                    if(q||filter.value)return clearSearch();
                    else {period.value='all';periodPicker.sync();periodPicker.trigger.focus();}
                    page=0;render();
                };
            }
            return;
        }
        const labels=history?['Teacher','Date (PH)','Payment type','Amount','Result']:['Teacher','Plan','Status','Access until','Latest payment'];
        const head=add(results,'div','','bill-grid bill-head');
        labels.forEach(l=>add(head,'span',l));
        for(const {teacher:t,payment:p} of matches.slice(start,start+pageSize)){
            const row=add(results,'button','','bill-grid bill-row');
            row.type='button';row.setAttribute('aria-haspopup','dialog');
            identity(row,t);
            if(p)paymentRow(row,p,labels);
            else {
                const last=t.payments[0];
                const values=[plan(t),statusLabels[state(t)],date(t.periodEnd),last?paymentLabels[last.status]:'No attempts'];
                values.forEach((value,i)=>{
                    const cell=add(row,'span','','bill-cell');
                    add(cell,'small',labels[i+1]);
                    if(i===1)badge(cell,value,state(t));
                    else if(i===3&&last){
                        const result=add(cell,'span',value,'latest-result');
                        result.dataset.outcome=last.status;
                        add(cell,'span',date(last.at),'bill-date');
                    }else if(i===2&&t.periodEnd){
                        add(cell,'span',value);
                        if(state(t)==='expired')add(cell,'span','Ended','bill-date');
                        else if(active(t)){
                            const day=ms=>Math.floor((ms+8*3600000)/86400000);
                            const left=day(t.periodEnd)-day(now);
                            add(cell,'span',left===0?'Until today':left===1?'Until tomorrow':left+' days left',left<=7?'bill-date near-end':'bill-date');
                        }
                    }else add(cell,'span',value,i===0?(value==='Plus'?'bill-plus':'bill-free'):'');
                });
            }
            row.onclick=()=>openDetails(dialog,t,p);
        }
    }
    function reset(){
        ++request;ready=false;teachers=[];matches=[];page=0;
        periodPicker.close();dialog.close();dialog.firstElementChild.replaceChildren();
        results.replaceChildren();overview.replaceChildren();status.textContent='';
        prev.parentElement.hidden=true;csv.disabled=true;clearFilters.hidden=true;
        root.removeAttribute('aria-busy');
    }
    async function refresh(){
        reset();
        const token=request,records=[],seen=new Set();
        root.setAttribute('aria-busy','true');
        status.textContent='Loading subscriptions…';
        try{
            let cursor=null;
            do{
                const data=await teacherPlanRequest({action:'listSubscriptions',source:'test',report:true,cursor});
                if(token!==request)return;
                if(!data.available){status.textContent='Checkout is currently unavailable.';return;}
                for(const t of data.rows){
                    if(!Array.isArray(t.payments))throw Error('version');
                    records.push(t);
                }
                cursor=data.nextCursor;
                if(cursor&&seen.has(cursor))throw Error('cursor');
                seen.add(cursor);
            }while(cursor);
            teachers=records;ready=true;render();
        }catch(error){
            if(token!==request)return;
            reset();
            status.textContent=error.message==='version'?'The billing service needs an update to show payment reports.':'Could not load subscriptions. No partial totals are shown.';
            add(results,'button','Try again','secondary').onclick=refresh;
        }finally{if(token===request)root.removeAttribute('aria-busy');}
    }
    plans.onclick=()=>{if(history)switchView(false);};
    payments.onclick=()=>{if(!history)switchView(true);};
    const refilter=()=>{page=0;render();};
    search.oninput=refilter;
    for(const control of [period,filter,sort])control.onchange=refilter;
    prev.onclick=()=>{page--;render();plans.scrollIntoView({block:'nearest'});};
    next.onclick=()=>{page++;render();plans.scrollIntoView({block:'nearest'});};
    csv.onclick=()=>{if(history&&ready&&matches.length)download(matches);};
    switchView(false);
    return {refresh,reset};
}
