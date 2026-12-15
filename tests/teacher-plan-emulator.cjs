const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const projectId = 'demo-lakbay-local';
const documentPath = `projects/${projectId}/databases/(default)/documents`;
const firestoreURL = `http://127.0.0.1:8180/v1/${documentPath}`;
const endpoint = `http://127.0.0.1:5001/${projectId}/asia-southeast1/teacherClassroomPlan`;
const encode = value => value instanceof Date ? {timestampValue:value.toISOString()}
    : typeof value === 'number' ? {integerValue:String(value)}
    : typeof value === 'boolean' ? {booleanValue:value} : {stringValue:value};
const fields = values => Object.fromEntries(Object.entries(values).map(([name,value])=>[name,encode(value)]));
const timestampParts = value => ({seconds:Math.floor(Date.parse(value)/1000), nanoseconds:Number(value.match(/\.(\d+)Z$/)?.[1]?.padEnd(9,'0') ?? 0)});
async function firestore(suffix, body, token = 'owner') {
    const response = await fetch(firestoreURL + suffix,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
    return {status:response.status,body:await response.json()};
}
async function seed(records) {
    const result = await firestore(':commit',{writes:records.map(([name,data])=>({update:{name:`${documentPath}/${name}`,fields:fields(data)}}))});
    assert.equal(result.status,200,JSON.stringify(result.body));
}
async function count(collectionId, matches) {
    const filters = Object.entries(matches).map(([fieldPath,value])=>({fieldFilter:{field:{fieldPath},op:'EQUAL',value:encode(value)}}));
    const result = await firestore(':runQuery',{structuredQuery:{from:[{collectionId}],where:{compositeFilter:{op:'AND',filters}}}});
    assert.equal(result.status,200);
    return result.body.filter(row=>row.document).length;
}

test('teacher plans enforce class and seat limits against existing emulator records', async () => {
    assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8180');
    assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
    const key = randomUUID();
    const email = `teacher-plan-${key}@example.test`, password = randomUUID();
    const authCall = async (action, body) => {
        const response = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:${action}?key=local-emulator-key`, {
            method:'POST', headers:{Authorization:'Bearer owner','Content-Type':'application/json'}, body:JSON.stringify(body)
        });
        assert.equal(response.status,200);
        return response.json();
    };
    const {localId:teacherId} = await authCall('signUp',{email,password,returnSecureToken:true});
    await authCall('update',{localId:teacherId,emailVerified:true});
    const adminEmail = `admin-plan-${key}@example.test`;
    const {localId:adminId} = await authCall('signUp',{email:adminEmail,password,returnSecureToken:true});
    await seed([
        ['learningSettings/teacherPlans', {enabled: true}],
        [`users/${teacherId}`, {role:'teacher', status:'active', email, teacherVerifiedRevision:1, firstName:'Test',lastName:'Teacher'}],
        [`teacherApplications/${teacherId}`, {status:'approved', email, emailVerified:true, revision:1}],
        [`users/${adminId}`, {role:'admin', status:'active'}]
    ]);

    const {idToken:token} = await authCall('signInWithPassword',{email,password,returnSecureToken:true});
    const {idToken:adminToken} = await authCall('signInWithPassword',{email:adminEmail,password,returnSecureToken:true});
    const call = async (data, authorization = token) => {
        const response = await fetch(endpoint, {method:'POST',headers:{'Content-Type':'application/json',...(authorization?{Authorization:`Bearer ${authorization}`}:{})},
            body:JSON.stringify({data}),signal:AbortSignal.timeout(35000)});
        return {status:response.status, body:await response.json()};
    };
    const classId = n => `plan-${key}-${n}`;
    const create = n => ({action:'create',classId:classId(n),section:`Section ${n}`});
    assert.equal((await call(create(0), false)).status, 401);
    const attempts = await Promise.all([call(create(1)),call(create(2))]);
    assert.deepEqual(attempts.map(result=>result.status).sort(),[200,429],JSON.stringify(attempts));
    assert.equal(attempts.find(result=>result.status===429).body.error.details.reason,'active-class-limit');
    const active = attempts.find(result=>result.status===200).body.result.classId;
    assert.equal((await call({action:'create',classId:active,section:active.endsWith('-1')?'Section 1':'Section 2'})).status,200,'same create request can be retried');

    const rulesResponse = await firestore(':commit', {writes:[{
            update:{name:`${documentPath}/classes/${classId('direct')}`,fields:fields({
                name:'Grade 5 - Direct',description:'',teacherId,teacherName:'Test Teacher',status:'active',currentJoinCode:''
            })},
            updateTransforms:['createdAt','updatedAt'].map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))
        }]},token);
    assert.equal(rulesResponse.status,403,'the client cannot write a classroom directly');

    const roster = [];
    for(let n=1;n<=49;n++) roster.push([`classMembers/seed-${key}-${n}_${active}`, {classId:active,status:'active'}]);
    const joiners = [1,2].map(n=>`student-plan-${key}-${n}`), requestedAt=new Date();
    for (const studentId of joiners) {
        roster.push([`users/${studentId}`, {role:'student',status:'active'}]);
        roster.push([`classJoinRequests/${studentId}`, {userId:studentId,classId:active,joinCode:'LOCALCODE123',status:'pending',requestedAt}]);
    }
    await seed(roster);
    const approvals = await Promise.all(joiners.map(studentId=>call({action:'approve',classId:active,studentId,requestedAt:timestampParts(requestedAt.toISOString())})));
    assert.deepEqual(approvals.map(result=>result.status).sort(),[200,429],JSON.stringify(approvals));
    assert.match(approvals.find(result=>result.status===429).body.error.message,/request is still pending/);
    assert.equal(approvals.find(result=>result.status===429).body.error.details.reason,'class-seat-limit');
    assert.equal(await count('classMembers',{classId:active,status:'active'}),50);

    const futureDate = new Date(Date.now()+2*86400000).toISOString().slice(0,10);
    const grant = {action:'setPilot',teacherId,endDate:futureDate,expectedRevision:0};
    assert.equal((await call({action:'requestPilot'})).status,400,'upgrades no longer create admin requests');
    assert.equal((await call(grant)).status,403,'teachers cannot grant themselves Premium');
    assert.equal((await call(grant,adminToken)).body.result.revision,1);
    assert.equal((await call(grant,adminToken)).body.result.revision,1,'grant retry is idempotent');
    assert.equal((await call({...grant,endDate:null},adminToken)).status,409,'stale plan changes are rejected');
    assert.equal(await count('teacherPlanChanges',{teacherId,actorId:adminId}),1);
    for(let n=3;n<=6;n++) assert.equal((await call(create(n))).status,200);
    assert.equal((await call(create(7))).status,429);
    assert.equal((await call({...grant,endDate:null,expectedRevision:1},adminToken)).body.result.revision,2);
    assert.equal(await count('teacherPlanChanges',{teacherId,actorId:adminId}),2);
    assert.equal((await call(create(7))).status,429);
    assert.equal(await count('classes',{teacherId,status:'active'}),5);
    assert.equal((await call({action:'setStatus',classId:classId(3),status:'archived'})).status,200);
    assert.equal((await call({action:'setStatus',classId:classId(3),status:'active'})).status,429);
    assert.equal(await count('classMembers',{classId:active,status:'active'}),50);

    const billing = (operation,expectedRevision,authorization=token) => call({action:'sandboxBilling',operation,expectedRevision},authorization);
    assert.equal((await billing('start',0,adminToken)).status,403);
    assert.equal((await billing('start',0)).body.result.state,'checkout');
    assert.equal((await billing('decline',1)).body.result.state,'initial_failed');
    assert.equal((await call(create(7))).status,429,'a declined test payment does not unlock Premium');
    const initial = await Promise.all([billing('pay',2),billing('pay',2)]);
    assert.deepEqual(initial.map(result=>result.status).sort(),[200,409],'a duplicate checkout attempt cannot charge twice');
    const paid = initial.find(result=>result.status===200).body.result;
    assert.equal(paid.state,'active');
    assert.equal(paid.history.filter(item=>item.status==='paid').length,1);
    const request = await fetch(`${firestoreURL}/teacherPilotRequests/${teacherId}`,{headers:{Authorization:'Bearer owner'}});
    assert.equal(request.status,404,'payment activates Premium without an admin request');
    assert.equal((await call(create(7))).status,200,'test checkout activates the Premium class allowance');
    assert.equal((await call(create(8))).status,429);
    const renewed = (await billing('renew',3)).body.result;
    assert.ok(renewed.periodEnd>paid.periodEnd);
    assert.equal(renewed.history[0].kind,'renewal');
    const failed = (await billing('failRenewal',4)).body.result;
    assert.equal(failed.state,'past_due');
    assert.equal(failed.history[0].status,'failed');
    assert.equal((await billing('retry',5)).body.result.state,'active');
    const ending = (await billing('cancel',6)).body.result;
    assert.equal(ending.state,'ending');
    assert.equal((await billing('renew',7)).status,400,'no renewal is accepted after cancellation');
    assert.equal((await billing('finish',7)).body.result.state,'expired');
    assert.equal(await count('classes',{teacherId,status:'active'}),5,'ending the test plan keeps existing classes');
    assert.equal((await call(create(8))).status,429);
});
