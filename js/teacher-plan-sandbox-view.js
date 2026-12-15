import {appConfirm} from './app-dialog.js';

const currency = new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'});
const date = new Intl.DateTimeFormat('en-PH',{dateStyle:'long',timeZone:'Asia/Manila'});
const time = new Intl.DateTimeFormat('en-PH',{timeStyle:'short',timeZone:'Asia/Manila'});
const testPrice = currency.format(199);
export function sandboxBillingState(billing) {
    return ['active','ending'].includes(billing.state)&&billing.periodEnd<=Date.now()?'expired':billing.state;
}
const summaries = {
    free: ['Try a Teacher Lakbay Plus subscription','See how checkout, renewal, and cancellation work before going live.'],
    checkout: ['Confirm your subscription','Use sample payment details to try checkout.'],
    initial_failed: ['Payment declined','Try another card to activate Teacher Lakbay Plus.'],
    active: ['Billing and Renewal','Review your next renewal date and payment history.'],
    ending: ['Renewal canceled','Teacher Lakbay Plus remains available through the end of your billing period.'],
    past_due: ['Renewal payment failed','Teacher Lakbay Plus is paused. Your existing classes and student progress stay available.'],
    expired: ['Subscription ended','Your existing classes and student progress stay available. You can subscribe again anytime.']
};

function add(parent,tag,text,className) {
    const element=document.createElement(tag);
    if(text)element.textContent=text;
    if(className)element.className=className;
    parent.append(element);
    return element;
}

export function renderSandboxPaymentDetails(parent,subscribe) {
    const form=add(parent,'form',null,'teacher-payment-preview-form');
    form.autocomplete='off';
    const samples=[
        {name:'Card number',example:'4000 0000 0000 1000',pattern:'(?:[0-9] ?){13,19}',hint:'Enter a card number with 13 to 19 digits.',requiredHint:'Enter the card number.',wide:true,format:'card'},
        {name:'Expiration date',example:'02/30',pattern:'(?:0[1-9]|1[0-2])\\/?[0-9]{2}',hint:'Enter a valid month and year, such as 02/30.',requiredHint:'Enter the expiration date.',format:'expiry'},
        {name:'Security code',example:'123',pattern:'[0-9]{3,4}',hint:'Enter the 3- or 4-digit security code (CVV).',requiredHint:'Enter the security code.'},
        {name:'Cardholder name',example:'Alex Rivera',requiredHint:'Enter the name shown on the card.',wide:true}
    ];
    const fields=add(form,'div',null,'teacher-payment-fields');
    const inputs=samples.map(({name,example,pattern,hint,requiredHint,wide,format},index)=>{
        const field=add(fields,'div',null,wide?'teacher-payment-field teacher-payment-field-wide':'teacher-payment-field');
        const label=add(field,'label',name);
        const input=add(field,'input');
        input.id=`teacher-payment-input-${index}`;
        label.htmlFor=input.id;
        input.type='text';
        input.placeholder=example;
        input.required=true;
        if(format){
            input.addEventListener('input',event=>{
                const value=input.value;
                const isExpiry=format==='expiry';
                const digits=value.replace(/\D/g,'').slice(0,isExpiry?4:19);
                const addSlash=isExpiry&&digits.length===2&&!event.inputType?.startsWith('delete');
                const splitMonth=isExpiry&&(digits.length>2||addSlash);
                const formatted=isExpiry
                    ? digits.slice(0,2)+(splitMonth?'/'+digits.slice(2):'')
                    : (digits.match(/.{1,4}/g)?.join(' ')??'');
                if(value===formatted)return;
                const digitsBefore=Math.min(digits.length,value.slice(0,input.selectionStart??value.length).replace(/\D/g,'').length);
                const separators=isExpiry
                    ? Number(digitsBefore>2||addSlash&&digitsBefore===2)
                    : Math.floor(Math.max(0,digitsBefore-1)/4);
                const caret=digitsBefore+separators;
                input.value=formatted;
                input.setSelectionRange(caret,caret);
            });
        }
        if(pattern){
            input.inputMode='numeric';
            input.pattern=pattern;
        }
        const message=add(field,'span',null,'teacher-payment-field-error');
        message.id=`teacher-payment-error-${index}`;
        message.hidden=true;
        message.setAttribute('aria-live','polite');
        input.setAttribute('aria-describedby',message.id);
        let touched=false;
        function validate(){
            const value=input.value.trim();
            let error='';
            if(!value)error=requiredHint;
            else if(input.validity.patternMismatch)error=hint;
            else if(format==='expiry'){
                const [month,year]=value.split('/').map(Number);
                // Expiration is valid through the end of the indicated month in Philippine time.
                if(Date.UTC(2000+year,month,1)-8*3600000<=Date.now())error='This card has expired. Enter a current expiration date.';
            }
            input.setCustomValidity(error);
            field.toggleAttribute('data-complete',!error);
            message.textContent=touched?error:'';
            message.hidden=!message.textContent;
            if(touched&&error)input.setAttribute('aria-invalid','true');
            else input.removeAttribute('aria-invalid');
        }
        input.addEventListener('blur',()=>{touched=true;validate();});
        input.addEventListener('input',validate);
        return input;
    });
    const feedback=add(form,'p',null,'teacher-payment-hint');
    feedback.setAttribute('role','status');
    feedback.hidden=true;
    const actions=add(form,'div',null,'teacher-payment-confirm');
    const amount=add(actions,'dl',null,'teacher-payment-confirm-amount');
    add(amount,'dt','Due today');
    add(amount,'dd',testPrice);
    add(actions,'p','Renews monthly until canceled.','teacher-payment-hint');
    const pay=add(actions,'button','Confirm subscription','teacher-payment-primary');
    pay.type='submit';
    const canSubscribe=()=>inputs.every(input=>input.value.trim()&&input.validity.valid);
    const syncSubscribe=()=>{
        const ready=canSubscribe();
        pay.disabled=!ready;
        form.toggleAttribute('data-ready',ready);
    };
    syncSubscribe();
    form.addEventListener('input',syncSubscribe);
    form.addEventListener('submit',async event=>{
        event.preventDefault();
        if(pay.disabled||!canSubscribe())return;
        const controls=[pay,...inputs];
        controls.forEach(control=>{control.disabled=true;});
        pay.setAttribute('aria-busy','true');
        pay.textContent='Confirming…';
        feedback.hidden=false;
        feedback.textContent='Checking your payment.';
        feedback.dataset.state='pending';
        try {await subscribe();}
        catch(error){
            if(error?.code==='functions/unauthenticated'){
                feedback.textContent='Your session ended. Sign in again before subscribing.';
            }else if(['functions/unavailable','functions/deadline-exceeded','functions/aborted','payment-unconfirmed'].includes(error?.code)){
                feedback.textContent='Payment could not be confirmed. Try again to check its status.';
            }else{
                feedback.textContent='Could not complete checkout. Your card details are still here. Try again.';
            }
            feedback.dataset.state='error';
            controls.forEach(control=>{control.disabled=false;});
            pay.removeAttribute('aria-busy');
            pay.textContent='Try again';
            pay.focus();
        }
    });
    return syncSubscribe;
}

export function renderSandboxBilling(parent, billing, onAction) {
    const panel=add(parent,'section',null,'teacher-plan-sandbox');
    panel.setAttribute('aria-labelledby','teacherSandboxTitle');
    const state=sandboxBillingState(billing);
    panel.dataset.billingState=state;
    const header=add(panel,'header',null,'teacher-plan-sandbox-heading');
    const heading=add(header,'h2',summaries[state][0]);
    heading.id='teacherSandboxTitle'; heading.tabIndex=-1;
    add(header,'p',summaries[state][1]);
    const actionArea=add(panel,'div',null,'teacher-actions teacher-plan-sandbox-actions');
    const feedback=add(panel,'p',null,'teacher-plan-sandbox-feedback');
    feedback.setAttribute('role','status');feedback.hidden=true;
    let busy=false;

    async function run(action) {
        if(busy)return;
        busy=true;
        for(const control of panel.querySelectorAll('button,select'))control.disabled=true;
        feedback.hidden=false;feedback.textContent='Updating your subscription…';
        try{await onAction(action,billing.revision);}
        catch(error){
            if(!panel.isConnected)return;
            feedback.textContent=error?.code==='functions/unauthenticated'
                ?'Your session ended. Sign in again to manage your subscription.'
                :'Could not update your subscription. Try again.';
        } finally {
            busy=false;
            if(panel.isConnected)for(const control of panel.querySelectorAll('button,select'))control.disabled=false;
        }
    }

    function button(target,label,action,secondary=false,confirm='') {
        const control=add(target,'button',label,secondary?'secondary':'');
        control.type='button';
        control.addEventListener('click',async()=>{if(!confirm||await appConfirm(confirm))await run(action);});
        return control;
    }

    if(state==='active'||state==='ending') {
        add(header,'p',`${state==='active'?'Next billing date':'Teacher Lakbay Plus access ends'} on ${date.format(billing.periodEnd)}`,'teacher-plan-test-price');
        if(state==='active')button(actionArea,'Cancel renewal','cancel',true,'Cancel renewal? Teacher Lakbay Plus stays active through the end of your billing period.');
        else button(actionArea,'Resume renewal','resume');
    }
    if(state==='past_due')button(actionArea,'Retry payment','retry');
    return heading;
}

export function renderPaymentHistory(parent,history,source) {
    const panel=add(parent,'section',null,'teacher-plan-sandbox-history');
    panel.setAttribute('aria-labelledby','teacherPaymentHistoryTitle');
    const header=add(panel,'header',null,'teacher-plan-history-header');
    add(header,'span',null,'teacher-plan-history-emblem').setAttribute('aria-hidden','true');
    const title=add(header,'div',null,'teacher-plan-history-title');
    add(title,'h2','Payment History').id='teacherPaymentHistoryTitle';
    add(title,'p','Recent Lakbay Plus test payments · Philippine time');
    if(!history.length){
        const empty=add(panel,'div',null,'teacher-plan-history-empty');
        const [heading,message]=source==='xendit'
            ?['No Xendit payments recorded','Completed Xendit test payments and failed payment attempts appear here after checkout status refreshes.']
            :source==='test'
                ?['No payments yet','Lakbay Plus test payments and renewal attempts will appear here.']
                :['No payments to show','Online subscriptions are unavailable in this workspace.'];
        add(empty,'h3',heading);
        add(empty,'p',message);
        return;
    }
    const columns=add(panel,'div',null,'teacher-plan-history-columns');
    columns.setAttribute('aria-hidden','true');
    for(const label of ['Payment','Date (PHT)','Amount','Status'])add(columns,'span',label);
    const entries=add(panel,'ol',null,'teacher-plan-history-list');
    entries.setAttribute('role','list');
    const sorted=[...history].sort((a,b)=>b.at-a.at);
    for(const item of sorted.slice(0,5))renderEntry(entries,item);
    if(sorted.length>5){
        const older=add(panel,'details',null,'teacher-plan-history-older');
        const count=sorted.length-5;
        add(older,'summary',`Show ${count} older ${count===1?'payment':'payments'}`);
        const olderEntries=add(older,'ol',null,'teacher-plan-history-list');
        olderEntries.start=6;
        olderEntries.setAttribute('role','list');
        for(const item of sorted.slice(5))renderEntry(olderEntries,item);
    }

    function renderEntry(list,item){
        const entry=add(list,'li',null,'teacher-plan-history-entry');
        const payment=add(entry,'div',null,'teacher-plan-history-payment');
        add(payment,'strong',item.kind==='renewal'?'Subscription renewal':'Initial payment');
        add(payment,'span',item.source==='xendit'?'Xendit':'Billing sandbox');
        const paymentDate=add(entry,'div',null,'teacher-plan-history-date');
        add(paymentDate,'time',date.format(item.at)).dateTime=new Date(item.at).toISOString();
        if(item.scheduled)add(paymentDate,'span','Cycle date');
        else if(item.source==='xendit')add(paymentDate,'span',time.format(item.at));
        add(entry,'strong',currency.format(item.amount/100),'teacher-plan-history-amount');
        const failedLabel=item.source==='xendit'?'Failed':'Declined';
        const status=add(entry,'span',item.status==='paid'?'Paid':failedLabel,'teacher-plan-history-status');
        status.dataset.status=item.status==='paid'?'paid':'failed';
    }
}
