const assert=require('node:assert/strict');
const {test}=require('node:test');
const {teacherPlanHandler}=require('../functions/teacher-plan-callable');
const {createRequire}=require('node:module');
const {HttpsError}=createRequire(require.resolve('../functions/package.json'))('firebase-functions/v2/https');

test('hosted test checkout requires a designated approved teacher and a development key',async()=>{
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

test('a public test payment leaves the teacher on the regular plan',()=>{
    const vm=require('node:vm');
    const source=require('node:fs').readFileSync(require.resolve('../js/teacher-plan-client.js'),'utf8');
    const summary=source.slice(source.indexOf('function planSummary('),source.indexOf('export const loadTeacherPlan'));
    const context=vm.createContext({});
    vm.runInContext(summary,context);
    const demo={provider:'xendit',state:'active',periodEnd:Date.now()+3600000};
    const publicPlan=context.planSummary(true,null,demo,'public');
    assert.equal(publicPlan.premium,false);
    assert.equal(publicPlan.classLimit,1);
    assert.equal(publicPlan.sandbox.state,'active');
    assert.equal(context.planSummary(true,null,demo,'designated').classLimit,5);
});
