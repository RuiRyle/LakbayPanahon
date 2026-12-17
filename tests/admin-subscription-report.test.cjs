const test=require('node:test');
const assert=require('node:assert/strict');
const {teacherPlanHandler}=require('../functions/teacher-plan-callable');

function request(history,role='admin',status='active',report=true){
    const doc=data=>({data:()=>data,id:'teacher'});
    const snapshot={docs:[doc({provider:'xendit',state:'active',history})],size:1};
    const db={
        doc:()=>({get:async()=>doc({role,status})}),
        getAll:async()=>[doc({role:'teacher'})],
        collection:()=>({orderBy:()=>({limit:()=>({get:async()=>snapshot})})})
    };
    const handler=teacherPlanHandler({db,HttpsError:Error,sandboxEnabled:true});
    return handler({auth:{uid:'actor'},data:{action:'listSubscriptions',source:'test',report}});
}
test('subscription reporting requires an active administrator',async()=>{
    await assert.rejects(request([],'teacher'));
    await assert.rejects(request([],'admin','inactive'));
});
test('legacy Plus activations are visible without inflating payment or failure counts',async()=>{
    const activation={source:'demo',status:'paid',amount:0,kind:'initial',at:50};
    const cycle={source:'xendit',status:'paid',amount:19900,kind:'initial',at:100,cycleKey:'cycle'};
    const {rows:[row]}=await request([activation,activation,cycle]);
    assert.deepEqual(row.payments.map(p=>[p.status,p.amount]),[['paid',19900],['no_charge',0]]);
    assert.deepEqual(row.totals,{amount:19900,paid:1,failed:0});
});
test('local checkout and admin report agree through failure, payment, cancellation and renewal',async()=>{
    const email='teacher@example.test';
    const records={
        'learningSettings/teacherPlans':{enabled:true},
        'users/admin':{role:'admin',status:'active'},
        'users/teacher':{role:'teacher',status:'active',teacherVerifiedRevision:1,email},
        'teacherApplications/teacher':{status:'approved',email,emailVerified:true,revision:1,legalName:'Ana Reyes'}
    };
    const path='teacherSandboxSubscriptions/teacher';
    const snapshot=key=>({id:'teacher',data:()=>records[key]});
    const db={
        doc:key=>({key,get:async()=>snapshot(key)}),
        getAll:async(...refs)=>refs.map(ref=>snapshot(ref.key)),
        runTransaction:fn=>fn({get:ref=>ref.get(),set:(ref,data)=>{records[ref.key]=data;}}),
        collection:()=>({orderBy:()=>({limit:()=>({get:async()=>({docs:[snapshot(path)],size:1})})})})
    };
    const call=teacherPlanHandler({db,HttpsError:Error,sandboxEnabled:true});
    const bill=operation=>call({auth:{uid:'teacher',token:{email,email_verified:true}},
        data:{action:'sandboxBilling',operation,expectedRevision:records[path]?.revision??0}});
    const report=async(handler=call)=>(await handler({auth:{uid:'admin'},
        data:{action:'listSubscriptions',source:'test',report:true}})).rows[0];
    await bill('start');
    await bill('decline');
    assert.deepEqual((await report()).totals,{amount:0,paid:0,failed:1});
    const paid=await bill('pay');
    const row=await report();
    assert.equal(row.name,'Ana Reyes');
    assert.equal(row.payments.find(p=>p.status==='paid').at,paid.periodStart);
    assert.deepEqual(row.totals,{amount:19900,paid:1,failed:1});
    await bill('cancel');
    await bill('resume');
    assert.deepEqual((await report()).totals,row.totals);
    await bill('renew');
    records[path].history.push({...paid.history[0]});
    const renewed=await report();
    assert.deepEqual(renewed.totals,{amount:39800,paid:2,failed:1});
    assert.equal(renewed.payments.length,3);
    const hosted=teacherPlanHandler({db,HttpsError:Error,hostedTestEnabled:true,xenditTestKey:'xnd_development_fixture'});
    assert.deepEqual((await report(hosted)).payments,[]);
});
test('a successful renewal adds another ₱199 exactly once',async()=>{
    const first={source:'xendit',status:'paid',kind:'initial',cycleKey:'plan:1',amount:19900,at:100};
    const renewal={...first,kind:'renewal',cycleKey:'plan:2',at:200};
    const {rows:[row]}=await request([first,renewal,renewal]);
    assert.deepEqual(row.totals,{amount:39800,paid:2,failed:0});
    assert.equal(row.payments.length,2);
});
test('report counts one success per Xendit cycle and preserves failed attempts',async()=>{
    const sample={source:'xendit',status:'paid',kind:'initial',cycleKey:'cycle',amount:19900,at:100,key:'attempt',privateField:'omit'};
    const {rows:[row]}=await request([sample,{...sample,at:99},{...sample,status:'failed',at:90},
        {...sample,source:'demo',cycleKey:'demo'},{...sample,cycleKey:'other',amount:-1}]);
    assert.deepEqual(row.totals,{amount:19900,paid:1,failed:1});
    assert.deepEqual(row.payments.map(p=>p.at),[100,90]);
    assert.equal(row.payments[0].reference,'attempt');
    assert.equal('privateField' in row.payments[0],false);
    const legacy=await request([sample],'admin','active',false);
    assert.equal('payments' in legacy.rows[0],false);
});
test('hosted simulation grants one month once, preserves earlier payments and restricts actions',async()=>{
    const email='teacher@example.test';
    const path='teacherSandboxSubscriptions/teacher';
    const settings={enabled:true,publicTestCheckout:true};
    const profile={role:'teacher',status:'active',teacherVerifiedRevision:1,email};
    const records={
        'learningSettings/teacherPlans':settings,
        'users/admin':{role:'admin',status:'active'},
        'users/teacher':profile,
        'teacherApplications/teacher':{status:'approved',email,emailVerified:true,revision:1,legalName:'Ana Reyes'},
        [path]:{state:'checkout',provider:'xendit',sessionId:'old',revision:2,history:[
            {source:'xendit',status:'paid',kind:'initial',amount:19900,at:100,cycleKey:'old'}]}
    };
    const snapshot=key=>({id:'teacher',data:()=>records[key]});
    const db={
        doc:key=>({key,get:async()=>snapshot(key)}),
        getAll:async(...refs)=>refs.map(ref=>snapshot(ref.key)),
        runTransaction:fn=>fn({get:ref=>ref.get(),set:(ref,data)=>{records[ref.key]=data;}}),
        collection:()=>({orderBy:()=>({limit:()=>({get:async()=>({docs:[snapshot(path)],size:1})})})})
    };
    const call=teacherPlanHandler({db,HttpsError:Error,hostedTestEnabled:true,simulatedCheckout:true});
    const pay=(extra={})=>call({auth:{uid:'teacher',token:{email,email_verified:true}},
        data:{action:'simulatePayment',expectedRevision:2,...extra}});
    await assert.rejects(pay({amount:1}));
    await assert.rejects(pay({action:'xenditTestBilling',operation:'startEmbedded'}));
    await assert.rejects(pay({action:'sandboxBilling',operation:'renew'}));
    settings.publicTestCheckout=false;
    await assert.rejects(pay());
    settings.publicTestCheckout=true;
    profile.status='inactive';
    await assert.rejects(pay());
    profile.status='active';
    assert.equal((await pay()).state,'active');
    assert.equal(records[path].sessionId,undefined);
    assert.ok(records[path].periodEnd>Date.now());
    await assert.rejects(pay());
    await assert.rejects(pay({expectedRevision:3}));
    const {rows:[row]}=await call({auth:{uid:'admin'},data:{action:'listSubscriptions',source:'test',report:true}});
    assert.deepEqual(row.totals,{amount:39800,paid:2,failed:0});
    assert.equal(row.payments[0].amount,19900);
});
