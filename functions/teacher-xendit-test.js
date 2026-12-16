const {randomUUID}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {sandboxAccessUntil,nextMonth}=require('./teacher-billing-sandbox');

const amount=199;
const historyLimit=50;
const monthDay=ms=>new Date(ms+8*3600000).getUTCDate();

function paymentStatus(status) {
    if(status==='SUCCEEDED')return 'paid';
    if(status==='FAILED')return 'failed';
    return null;
}

function cyclePayments(cycle) {
    if(!Number.isSafeInteger(cycle.cycle_number))return [];
    const cycleKey=`${cycle.plan_id}:${cycle.cycle_number}`;
    const payment={cycleKey,source:'xendit',kind:cycle.type==='IMMEDIATE'?'initial':'renewal',amount:Math.round(cycle.amount*100)};
    const attempts=Array.isArray(cycle.attempt_details)?cycle.attempt_details:[];
    const entries=[];
    for(const attempt of attempts){
        const status=paymentStatus(attempt?.status);
        if(status==='paid'&&cycle.status!=='SUCCEEDED')continue;
        const at=Date.parse(attempt?.created);
        if(!status||!Number.isFinite(at)||!Number.isSafeInteger(attempt.attempt_number)||!Number.isSafeInteger(attempt.action_number))continue;
        entries.push({...payment,at,status,key:`${cycleKey}:${attempt.attempt_number}:${attempt.action_number}`});
    }
    const status=paymentStatus(cycle.status);
    const at=Date.parse(cycle.scheduled_timestamp);
    if(status&&Number.isFinite(at)&&!entries.some(entry=>entry.status===status)){
        entries.push({...payment,at,status,key:cycleKey,scheduled:true});
    }
    return entries;
}

function mergePaymentHistory(previous, received) {
    const entries=new Map();
    const detailedCycles=new Set();
    for(const entry of [...previous,...received]){
        const key=entry.key??`sandbox:${entry.at}:${entry.kind}:${entry.status}:${entry.amount}`;
        entries.set(key,entry);
        if(entry.cycleKey&&!entry.scheduled)detailedCycles.add(`${entry.cycleKey}:${entry.status}`);
    }
    return [...entries.values()].filter(entry=>!entry.scheduled||!detailedCycles.has(`${entry.cycleKey}:${entry.status}`))
        .sort((a,b)=>b.at-a.at).slice(0,historyLimit);
}

function checkoutURL(value) {
    try {
        const url=new URL(value);
        return url.protocol==='https:'&&['dev.xen.to','checkout-staging.xendit.co'].includes(url.hostname)&&!url.username&&!url.password
            ? url.href : null;
    } catch { return null; }
}

function teacherXenditTest({db,HttpsError,isApprovedTeacher,key,checkoutOrigin='https://lakbaypanahon.web.app',request=fetch,now=Date.now}) {
    if (!/^xnd_development_\S+$/.test(key??'')) return null;
    async function api(path,body) {
        try {
            const response=await request('https://api.xendit.co'+path,{
                method:body?'POST':'GET',
                headers:{Authorization:'Basic '+Buffer.from(key+':').toString('base64'),'Content-Type':'application/json','api-version':'2026-01-01'},
                body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000)
            });
            const payload=await response.json();
            if(response.ok)return payload;
            const code=/^[A-Z0-9_]{1,80}$/.test(payload?.error_code??'')?payload.error_code:'UNKNOWN';
            console.warn('Xendit test API request failed',response.status,code);
        } catch {}
        throw new HttpsError('unavailable','Xendit could not complete the request. Try again shortly.');
    }

    return async (uid,identity,{operation,channel='CARDS'})=>{
        const ref=db.doc(`teacherSandboxSubscriptions/${uid}`);
        const [settings,profile,application]=await Promise.all([
            db.doc('learningSettings/teacherPlans').get(),db.doc(`users/${uid}`).get(),db.doc(`teacherApplications/${uid}`).get()
        ]);
        if(settings.data()?.enabled!==true)throw new HttpsError('failed-precondition','Teacher plans are unavailable.');
        if(identity?.email_verified!==true||!isApprovedTeacher(profile.data(),application.data(),identity.email)) {
            throw new HttpsError('permission-denied','An approved teacher account is required.');
        }

        const existing=(await ref.get()).data();
        if(operation==='status') {
            if(existing?.provider!=='xendit'||!existing.sessionId)return {available:true};
            const {state}=await refreshSubscription(existing,ref);
            return {available:true,state};
        }
        const embedded=operation==='startEmbedded';
        if(!embedded&&operation!=='start')throw new HttpsError('invalid-argument','Invalid checkout action.');
        if(channel!=='CARDS')throw new HttpsError('invalid-argument','Choose a credit or debit card to continue.');

        let checked;
        if(existing?.provider==='xendit'&&existing.sessionId){
            checked=await refreshSubscription(existing,ref);
            if(checked.sessionStatus==='COMPLETED'&&['expired','initial_failed','past_due'].includes(checked.state)){
                const providerPlan=await api('/recurring/plans/'+encodeURIComponent(existing.providerPlanId));
                checked.canReplace=providerPlan.id===existing.providerPlanId&&providerPlan.status==='INACTIVE';
                if(!checked.canReplace)throw new HttpsError('failed-precondition','Xendit is still settling your previous subscription. Check its status before trying again.');
            }
        }
        const reference='lp-test-'+randomUUID();
        const start=now();
        const choice=await db.runTransaction(async tx=>{
            const [snapshot,config,account,approval,pilot]=await Promise.all([
                tx.get(ref),tx.get(db.doc('learningSettings/teacherPlans')),tx.get(db.doc(`users/${uid}`)),
                tx.get(db.doc(`teacherApplications/${uid}`)),tx.get(db.doc(`teacherPlans/${uid}`))
            ]);
            if(config.data()?.enabled!==true)throw new HttpsError('failed-precondition','Teacher plans are unavailable.');
            if(!isApprovedTeacher(account.data(),approval.data(),identity.email))throw new HttpsError('permission-denied','An approved teacher account is required.');
            const previous=snapshot.data();
            if(sandboxAccessUntil(previous,start)||pilot.data()?.expiresAt?.toMillis()>start){
                throw new HttpsError('failed-precondition','Teacher Lakbay Plus is already active.');
            }
            if(previous?.provider==='xendit') {
                if(previous.sessionId){
                    if(!checked||checked.revision!==previous.revision||existing.sessionId!==previous.sessionId){
                        throw new HttpsError('aborted','Your subscription changed. Try again to refresh its status.');
                    }
                    const url=checkoutURL(previous.checkoutUrl);
                    if(checked.sessionStatus==='ACTIVE'&&previous.channel==='CARDS'&&previous.expiresAt>start){
                        if(embedded&&checked.componentsSdkKey)return {componentsSdkKey:checked.componentsSdkKey};
                        if(!embedded&&url)return {checkoutUrl:url};
                    }
                    if(!checked.canReplace&&!['EXPIRED','CANCELED'].includes(checked.sessionStatus)){
                        throw new HttpsError('failed-precondition','Your previous checkout is still open or confirming. Check its status before starting another.');
                    }
                }else if(previous.state==='checkout'&&previous.expiresAt>start){
                    throw new HttpsError('aborted','Checkout is being prepared. Try again shortly.');
                }
            }
            tx.set(ref,{provider:'xendit',state:'checkout',channel,reference,expiresAt:start+60000,
                history:previous?.history??[],revision:(previous?.revision??0)+1});
            return null;
        });
        if(choice)return choice;

        const expiresAt=start+30*60000;
        const anchor=nextMonth(start,Math.min(monthDay(start),28));
        // Use an app-specific customer reference and synthetic details for Test Mode.
        const session=await api('/sessions',{
            reference_id:reference,customer:{reference_id:reference,type:'INDIVIDUAL',individual_detail:{given_names:'Teacher'}},
            session_type:'SUBSCRIPTION',mode:embedded?'COMPONENTS':'PAYMENT_LINK',currency:'PHP',country:'PH',amount,
            ...(embedded?{components_configuration:{origins:[checkoutOrigin]}}:{}),
            allowed_payment_channels:['CARDS'],
            description:'Teacher Lakbay Plus',expires_at:new Date(expiresAt).toISOString(),
            subscription:{schedule:{interval:'MONTH',interval_count:1,anchor_date:new Date(anchor).toISOString()},
                immediate_payment:true,failed_cycle_action:'STOP'}
        });
        const url=checkoutURL(session.payment_link_url);
        if(!session.payment_session_id||!session.recurring_plan_id||(!embedded&&!url)) {
            throw new HttpsError('unavailable','Xendit could not prepare the subscription.');
        }
        await db.runTransaction(async tx=>{
            if((await tx.get(ref)).data()?.reference!==reference)throw new HttpsError('aborted','Checkout changed. Try again.');
            tx.update(ref,{...(embedded?{embedded:true}:{checkoutUrl:url}),sessionId:session.payment_session_id,providerPlanId:session.recurring_plan_id,expiresAt,anchor});
        });
        if(embedded){
            if(!session.components_sdk_key)throw new HttpsError('unavailable','Embedded checkout is unavailable.');
            return {componentsSdkKey:session.components_sdk_key};
        }
        return {checkoutUrl:url};
    };

    async function refreshSubscription(record,ref) {
        const session=await api('/sessions/'+encodeURIComponent(record.sessionId));
        if(session.reference_id!==record.reference||session.recurring_plan_id!==record.providerPlanId||
            session.payment_session_id!==record.sessionId||session.session_type!=='SUBSCRIPTION'||
            session.currency!=='PHP'||session.amount!==amount||
            !['ACTIVE','COMPLETED','EXPIRED','CANCELED'].includes(session.status)) {
            throw new HttpsError('failed-precondition','The checkout does not match this subscription.');
        }
        const {data:cycles}=session.status==='COMPLETED'
            ? await api('/recurring/plans/'+encodeURIComponent(record.providerPlanId)+'/cycles?limit=100') : {data:[]};
        if(!Array.isArray(cycles))throw new HttpsError('unavailable','The payment status is temporarily unavailable.');
        const matching=cycles.filter(cycle=>cycle?.plan_id===record.providerPlanId&&cycle.currency==='PHP'&&cycle.amount===amount&&
            Number.isSafeInteger(cycle.cycle_number))
            .sort((a,b)=>b.cycle_number-a.cycle_number);
        const received=matching.flatMap(cyclePayments);
        const paid=matching.find(cycle=>cycle.status==='SUCCEEDED'&&
            (cycle.type==='IMMEDIATE'||cycle.type==='SCHEDULED'&&Number.isFinite(Date.parse(cycle.scheduled_timestamp))));
        const failed=matching.find(cycle=>cycle.status==='FAILED'&&(!paid||cycle.cycle_number>paid.cycle_number));
        const paidDate=Date.parse(paid?.scheduled_timestamp??'');
        const periodEnd=Number.isFinite(record.anchor)
            ?paid?.type==='IMMEDIATE'?record.anchor:Number.isFinite(paidDate)?nextMonth(paidDate,monthDay(record.anchor)):0
            :0;
        const state=periodEnd>now()?'active':failed?(paid?'past_due':'initial_failed')
            :paid||['EXPIRED','CANCELED'].includes(session.status)?'expired':session.status==='COMPLETED'?'pending':'checkout';
        return db.runTransaction(async tx=>{
            const current=(await tx.get(ref)).data();
            if(current?.sessionId!==record.sessionId)throw new HttpsError('aborted','Checkout changed. Check the latest status.');
            if(current.revision!==record.revision)throw new HttpsError('aborted','Payment status changed. Check the latest status.');
            const previous=current.history??[];
            const history=mergePaymentHistory(previous,received);
            const changes={};
            if(!isDeepStrictEqual(previous,history))changes.history=history;
            const paidCycle=paid?.cycle_number??0;
            if((current.paidCycle??0)<=paidCycle&&(current.periodEnd??0)<=periodEnd&&
                (current.state!==state||(current.periodEnd??0)!==periodEnd||(current.paidCycle??0)!==paidCycle)){
                Object.assign(changes,{state,periodEnd,paidCycle});
            }
            const revision=current.revision+Number(Object.keys(changes).length>0);
            if(revision!==current.revision)tx.update(ref,{...changes,revision});
            return {state:changes.state??current.state,revision,sessionStatus:session.status,
                componentsSdkKey:record.embedded&&session.mode==='COMPONENTS'?session.components_sdk_key:null};
        });
    }
}

module.exports={teacherXenditTest};
