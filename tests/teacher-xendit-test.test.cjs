const {test}=require('node:test');
const assert=require('node:assert/strict');
const {teacherXenditTest}=require('../functions/teacher-xendit-test');
const {sandboxAccessUntil}=require('../functions/teacher-billing-sandbox');

test('hosted test checkout grants access only for a successful matching Xendit cycle',async()=>{
    const records=new Map([
        ['learningSettings/teacherPlans',{enabled:true}],
        ['users/test-teacher',{role:'teacher'}],
        ['teacherApplications/test-teacher',{status:'approved'}]
    ]);
    let transaction=Promise.resolve();
    const db={
        doc(path){return {path,get:async()=>({data:()=>records.get(path)})};},
        runTransaction(callback){
            const next=transaction.then(()=>callback({
                get:ref=>ref.get(),
                set:(ref,value)=>records.set(ref.path,value),
                update:(ref,value)=>records.set(ref.path,{...records.get(ref.path),...value})
            }));
            transaction=next.catch(()=>{});
            return next;
        }
    };
    let session,cycles=[],providerState='ACTIVE',now=Date.parse('2026-12-12T10:00:00Z'),checkoutCount=0;
    const handler=teacherXenditTest({
        db,key:'xnd_development_example',HttpsError:class extends Error {
            constructor(code,message){super(message);this.code=code;}
        },
        isApprovedTeacher:(user,application)=>user?.role==='teacher'&&application?.status==='approved',
        now:()=>now,request:async (url,options)=>{
            if(options.method==='POST'){
                checkoutCount++;
                const body=JSON.parse(options.body);
                assert.equal(body.currency,'PHP');
                assert.equal(body.amount,199);
                assert.deepEqual(body.allowed_payment_channels,['CARDS']);
                assert.equal(body.subscription.immediate_payment,true);
                assert.ok(Date.parse(body.subscription.schedule.anchor_date)>Date.parse(body.expires_at));
                session={...body,status:'ACTIVE',payment_session_id:'ps-test-'+checkoutCount,recurring_plan_id:'repl-test',
                    ...(body.mode==='COMPONENTS'?{components_sdk_key:'temporary-test-key'}:{payment_link_url:'https://dev.xen.to/test-checkout'})};
            }
            const path=new URL(url).pathname;
            const response=path.endsWith('/cycles')?{data:cycles}:path.startsWith('/recurring/plans/')
                ?{id:session.recurring_plan_id,reference_id:session.reference_id,status:providerState}:session;
            return {ok:true,json:async()=>response};
        }
    });
    const uid='test-teacher', identity={email_verified:true};
    const subscription=()=>records.get('teacherSandboxSubscriptions/'+uid);
    const start={operation:'start'},status={operation:'status'};
    await assert.rejects(handler('other-user',identity,start));
    for(const channel of ['PAYMAYA','GRABPAY','invalid']){
        await assert.rejects(handler(uid,identity,{operation:'start',channel}),/Choose a credit or debit card/);
    }
    const first=await handler(uid,identity,start);
    assert.deepEqual(await handler(uid,identity,start),first);
    assert.equal(checkoutCount,1);
    session.status='COMPLETED';
    await handler(uid,identity,status);
    assert.equal(subscription().state,'pending');
    assert.equal(sandboxAccessUntil(subscription(),now),0);
    const cycle={plan_id:'repl-test',cycle_number:1,type:'IMMEDIATE',status:'SUCCEEDED',currency:'PHP',amount:199,
        scheduled_timestamp:'2026-12-12T10:00:00Z'};
    cycles=[{...cycle,plan_id:'unrelated'},{...cycle,currency:'USD'},{...cycle,amount:10}];
    await handler(uid,identity,status);
    assert.equal(sandboxAccessUntil(subscription(),now),0);
    assert.deepEqual(subscription().history,[]);
    cycles=[cycle];
    await handler(uid,identity,status);
    const end=Date.parse('2027-01-12T10:00:00Z');
    assert.equal(sandboxAccessUntil(subscription(),now),end);
    await assert.rejects(handler(uid,identity,start),/already active/);
    assert.equal(subscription().history[0].scheduled,true);
    const failed={attempt_number:1,action_number:1,status:'FAILED',created:'2026-12-12T10:00:01Z',
        payment_token_id:'private-token'};
    const paid={attempt_number:2,action_number:1,status:'SUCCEEDED',created:'2026-12-12T10:00:03Z',
        payment_id:'provider-payment-id'};
    cycles=[{...cycle,attempt_details:[failed]}];
    await handler(uid,identity,status);
    assert.equal(subscription().history.filter(entry=>entry.status==='paid').length,1);
    cycles=[{...cycle,attempt_details:[failed,paid,{...paid,status:'PENDING',attempt_number:3}]}];
    await handler(uid,identity,status);
    const history=subscription().history;
    assert.deepEqual(history.map(({kind,source,status,amount,at})=>[kind,source,status,amount,at]),[
        ['initial','xendit','paid',19900,Date.parse(paid.created)],
        ['initial','xendit','failed',19900,Date.parse(failed.created)]
    ]);
    assert.ok(!JSON.stringify(history).includes('private-token'));
    assert.ok(!JSON.stringify(history).includes('provider-payment-id'));
    const revision=subscription().revision;
    await handler(uid,identity,status);
    assert.equal(subscription().revision,revision);
    now=end+1;
    cycles.push({...cycle,type:'SCHEDULED',cycle_number:2,status:'FAILED',scheduled_timestamp:new Date(end).toISOString()});
    await handler(uid,identity,status);
    assert.equal(sandboxAccessUntil(subscription(),now),0);
    assert.equal(subscription().state,'past_due');
    assert.equal(subscription().history[0].kind,'renewal');
    const pastDueHistory=subscription().history;
    await assert.rejects(handler(uid,identity,start),/still settling/);
    assert.equal(checkoutCount,1,'an active previous provider plan blocks a replacement');
    providerState='INACTIVE';
    const retries=await Promise.allSettled([handler(uid,identity,start),handler(uid,identity,start)]);
    assert.ok(retries.some(result=>result.status==='fulfilled'));
    for(const result of retries.filter(result=>result.status==='rejected'))assert.equal(result.reason.code,'aborted');
    assert.equal(checkoutCount,2);
    assert.deepEqual(subscription().history,pastDueHistory);
    assert.equal(sandboxAccessUntil(subscription(),now),0,'retry needs a new successful payment');
    assert.deepEqual(await handler(uid,identity,start),first);
    assert.equal(checkoutCount,2,'retry reuses the new checkout');
    now=subscription().expiresAt+1;
    await assert.rejects(handler(uid,identity,start),/still open or confirming/);
    assert.equal(checkoutCount,2,'local expiry cannot replace a provider session that is still active');
    session.status='EXPIRED';
    await handler(uid,identity,start);
    assert.equal(checkoutCount,3,'provider-confirmed expiry permits a replacement checkout');
    assert.deepEqual(subscription().history,pastDueHistory);
    session.status='COMPLETED';
    cycles=[];
    await handler(uid,identity,status);
    await assert.rejects(handler(uid,identity,start),/still open or confirming/);
    assert.equal(sandboxAccessUntil(subscription(),now),0);
    cycles=[{...cycle,scheduled_timestamp:new Date(now).toISOString()}];
    await handler(uid,identity,status);
    assert.ok(sandboxAccessUntil(subscription(),now)>now,'a matching payment restores Plus');
    now=subscription().periodEnd+1;
    const embedded={operation:'startEmbedded'};
    const result=await handler(uid,identity,embedded);
    assert.equal(session.mode,'COMPONENTS');
    assert.equal(session.session_type,'SUBSCRIPTION');
    assert.deepEqual(session.components_configuration.origins,['https://lakbaypanahon.web.app']);
    assert.deepEqual(result,{componentsSdkKey:'temporary-test-key'});
    assert.equal(subscription().embedded,true);
    assert.equal(subscription().checkoutUrl,undefined);
    assert(!JSON.stringify(subscription()).includes('temporary-test-key'));
    assert.deepEqual(await handler(uid,identity,embedded),result);
    assert.equal(checkoutCount,4,'resuming an embedded checkout reuses the subscription');
    assert.deepEqual(await handler(uid,identity,status),{available:true,state:'checkout'});
    await assert.rejects(handler(uid,identity,start),/still open/);
});
