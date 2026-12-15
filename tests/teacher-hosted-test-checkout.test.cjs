const assert=require('node:assert/strict');
const {test}=require('node:test');
const {teacherPlanHandler}=require('../functions/teacher-plan-callable');
const {createRequire}=require('node:module');
const {HttpsError}=createRequire(require.resolve('../functions/package.json'))('firebase-functions/v2/https');

test('hosted checkout requires an approved teacher, test eligibility and a development key',async()=>{
    const uid='teacher-1';
    const email='teacher@example.test';
    const records=new Map([
        ['learningSettings/teacherPlans',{enabled:true}],
        [`users/${uid}`,{role:'teacher',status:'active',teacherVerifiedRevision:1}],
        [`teacherApplications/${uid}`,{email,emailVerified:true,status:'approved',revision:1}]
    ]);
    const db={doc:path=>({get:async()=>({data:()=>records.get(path)})})};
    const handler=(key,enabled=true)=>teacherPlanHandler({db,HttpsError,hostedTestEnabled:enabled,xenditTestKey:key});
    const request={auth:{uid,token:{email,email_verified:true}},data:{action:'xenditTestBilling',operation:'status'}};
    await assert.rejects(handler('xnd_development_example')(request),{code:'permission-denied'});
    records.set(`teacherCheckoutTesters/${uid}`,{enabled:true});
    await assert.rejects(handler('xnd_development_example',false)(request),{code:'unavailable'});
    await assert.rejects(handler('xnd_production_example')(request),{code:'unavailable'});
    await assert.rejects(handler('xnd_development_example')({...request,auth:{uid,token:{email,email_verified:false}}}),{code:'permission-denied'});
    assert.deepEqual(await handler('xnd_development_example')(request),{available:true});
    records.delete(`teacherCheckoutTesters/${uid}`);
    records.set('learningSettings/teacherPlans',{enabled:true,publicTestCheckout:true});
    assert.deepEqual(await handler('xnd_development_example')(request),{available:true});
    records.set(`users/${uid}`,{role:'teacher',status:'pending'});
    await assert.rejects(handler('xnd_development_example')(request),{code:'permission-denied'});
});

test('class creation honors public demo access, expiry, approval and the five-class limit',async()=>{
    const email='demo@example.test';
    const config={enabled:true,publicTestCheckout:true};
    const profile={role:'teacher',status:'active',teacherVerifiedRevision:1};
    const subscription={provider:'xendit',state:'active',periodEnd:Date.now()+60000};
    const records=new Map([
        ['learningSettings/teacherPlans',config],
        ['users/demo',profile],
        ['teacherApplications/demo',{email,emailVerified:true,status:'approved',revision:1}],
        ['teacherSandboxSubscriptions/demo',subscription]
    ]);
    let count=1;
    const db={
        doc:path=>({path}),
        collection:()=>({where(){return this;},limit(max){return {size:Math.min(count,max)};}}),
        runTransaction:work=>work({
            get:async ref=>ref.path?{data:()=>records.get(ref.path)}:ref,
            set(){},create(){count++;}
        })
    };
    const handler=teacherPlanHandler({db,HttpsError,hostedTestEnabled:true,xenditTestKey:'xnd_development_example',timestamp:Date.now});
    const create=()=>handler({auth:{uid:'demo',token:{email,email_verified:true}},data:{action:'create',section:'Ruby',classId:'class'+count}});
    for(let i=1;i<5;i++)await create();
    assert.equal(count,5);
    await assert.rejects(create(),{code:'resource-exhausted'});
    count=1;
    config.publicTestCheckout=false;
    await assert.rejects(create(),{code:'resource-exhausted'});
    config.publicTestCheckout=true;
    subscription.periodEnd=Date.now()-1;
    await assert.rejects(create(),{code:'resource-exhausted'});
    profile.status='pending';
    await assert.rejects(create(),{code:'permission-denied'});
});

test('a confirmed public demo unlocks Plus only during the active Xendit period',()=>{
    const vm=require('node:vm');
    const source=require('node:fs').readFileSync(require.resolve('../js/teacher-plan-client.js'),'utf8');
    const summary=source.slice(source.indexOf('function planSummary('),source.indexOf('export const loadTeacherPlan'));
    const context=vm.createContext({});
    vm.runInContext(summary,context);
    const demo={provider:'xendit',state:'active',periodEnd:Date.now()+3600000};
    const publicPlan=context.planSummary(true,null,demo,'public');
    assert.equal(publicPlan.premium,true);
    assert.equal(publicPlan.classLimit,5);
    assert.equal(publicPlan.sandboxPremium,true);
    for(const change of [{state:'pending'},{state:'initial_failed'},{state:'expired'},{periodEnd:Date.now()-1},{provider:'other'}]){
        assert.equal(context.planSummary(true,null,{...demo,...change},'public').classLimit,1);
    }
    assert.equal(publicPlan.sandbox.state,'active');
    assert.equal(context.planSummary(true,null,demo,'designated').classLimit,5);
    assert.equal(context.planSummary(true,null,{...demo,provider:'demo'},'demo').classLimit,5);
    assert.equal(context.planSummary(true,null,{...demo,provider:'demo'},'public').classLimit,1);
});

test('fictional checkout grants one period without card data or a provider request',async()=>{
    const email='teacher@example.test';
    const config={enabled:true,publicTestCheckout:true};
    const profile={role:'teacher',status:'active',teacherVerifiedRevision:1};
    const records=new Map([
        ['learningSettings/teacherPlans',config],['users/t',profile],
        ['teacherApplications/t',{email,emailVerified:true,status:'approved',revision:1}],
        ['teacherSandboxSubscriptions/t',{provider:'xendit',revision:1,state:'initial_failed',sessionId:'old'}]
    ]);
    const db={doc:path=>path,runTransaction:work=>work({
        get:async path=>({data:()=>records.get(path)}),set:(path,data)=>records.set(path,data)
    })};
    const handler=teacherPlanHandler({db,HttpsError,hostedTestEnabled:true});
    const request={auth:{uid:'t',token:{email,email_verified:true}},data:{action:'activateDemoPlus'}};
    await assert.rejects(handler({...request,data:{...request.data,card:'fictional'}}),{code:'failed-precondition'});
    config.publicTestCheckout=false;
    await assert.rejects(handler(request),{code:'failed-precondition'});
    config.publicTestCheckout=true;
    profile.status='pending';
    await assert.rejects(handler(request),{code:'permission-denied'});
    profile.status='active';
    const result=await handler(request);
    assert.deepEqual(await handler(request),result);
    const record=records.get('teacherSandboxSubscriptions/t');
    assert.equal(record.provider,'demo');
    assert.equal(record.sessionId,undefined);
    assert.equal(record.history.length,1);
    assert.equal(record.history[0].amount,0);
    assert.ok(result.periodEnd>Date.now()+27*86400000);
});
