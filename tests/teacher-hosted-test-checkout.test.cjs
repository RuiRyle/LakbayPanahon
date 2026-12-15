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
    await assert.rejects(handler('xnd_development_example',false)(request),{code:'permission-denied'});
    await assert.rejects(handler('xnd_production_example')(request),{code:'unavailable'});
    await assert.rejects(handler('xnd_development_example')({...request,auth:{uid,token:{email,email_verified:false}}}),{code:'permission-denied'});
    assert.deepEqual(await handler('xnd_development_example')(request),{available:true});
});
