const test=require('node:test');
const assert=require('node:assert/strict');
const {deleteInactiveAccountHandler}=require('../functions/delete-inactive-account');
class Failure extends Error {constructor(code,message){super(message);this.code=code;}}
function fixture(role='student'){
    const rows=new Map([['users/admin',{role:'admin',status:'active'}],['users/u',{role,status:'inactive',updatedAt:{toMillis:()=>8}}]]);
    const snapshot=ref=>({ref,data:()=>rows.get(ref),exists:rows.has(ref)});
    const tx={getAll:async(...refs)=>refs.map(snapshot),get:async ref=>typeof ref==='string'?snapshot(ref):ref,
        set:(ref,data)=>rows.set(ref,data),create:(ref,data)=>rows.set(ref,data),delete:ref=>rows.delete(ref),
        update:(ref,data)=>rows.set(ref,{...rows.get(ref),...data})};
    const db={doc:path=>path,runTransaction:f=>f(tx),collection:name=>({where:(field,op,id)=>({
        docs:[...rows.keys()].filter(key=>key.startsWith(name+'/')&&rows.get(key)[field]===id).map(snapshot)
    })})};
    const calls=[],auth={deleteUser:async uid=>calls.push(uid)};
    const handler=deleteInactiveAccountHandler({db,auth,HttpsError:Failure,timestamp:()=>1});
    const run=(data={},actor='admin')=>handler({auth:{uid:actor},data:{role,uid:'u',version:8,confirmation:'DELETE',reason:'Duplicate account',...data}});
    return {rows,calls,auth,run};
}
test('rejects non-admin, self, changed version, missing confirmation, short reason and protected accounts',async()=>{
    const {rows,calls,run}=fixture();
    await assert.rejects(run({},'unknown'));
    await assert.rejects(run({uid:'admin'}));
    for(const data of [{version:9},{confirmation:''},{reason:' '}])await assert.rejects(run(data));
    for(const status of ['active','pending']){rows.get('users/u').status=status;await assert.rejects(run());}
    rows.set('users/u',{role:'admin',status:'inactive'});
    await assert.rejects(run());
    assert.equal(calls.length,0);
    assert.equal(rows.has('accountDeletions/u'),false);
});
test('blocks active classes and Plus, accepts archived classes',async()=>{
    const {rows,run,calls}=fixture('teacher');
    rows.set('classes/a',{teacherId:'u',status:'active'});
    await assert.rejects(run(),/Archive/);
    rows.get('classes/a').status='archived';
    rows.set('teacherSandboxSubscriptions/u',{periodEnd:Date.now()+60000});
    await assert.rejects(run(),/Plus/);
    rows.delete('teacherSandboxSubscriptions/u');
    await run();await run();
    assert.deepEqual(calls,['u']);
    assert.equal(rows.get('users/u').role,'deleted');
    assert.equal(rows.get('accountDeletions/u').actorId,'admin');
});
test('removes student credentials and roster membership, preserves historical records',async()=>{
    const {rows,run}=fixture();
    rows.get('users/u').studentId='LP-1';
    rows.set('studentAccessAccounts/LP-1',{uid:'u',username:'juan'});
    const index='studentAccessUsernames/'+require('node:crypto').createHash('sha256').update('student-username:juan').digest('hex');
    rows.set(index,{studentId:'LP-1'});
    rows.set('classMembers/u_a',{userId:'u'});
    rows.set('studentProgress/u',{score:1});
    await run();
    for(const key of [index,'classMembers/u_a','studentAccessAccounts/LP-1'])assert.equal(rows.has(key),false);
    assert.equal(rows.get('studentProgress/u').score,1);
});
test('interrupted deletion can finish even when Auth already removed the user',async()=>{
    const {auth,rows,run}=fixture();
    auth.deleteUser=async()=>{throw Error('timeout')};
    await assert.rejects(run(),/pending/);
    assert.equal(rows.get('users/u').status,'deleting');
    auth.deleteUser=async()=>{throw Object.assign(Error(),{code:'auth/user-not-found'})};
    await run();
    assert.equal(rows.get('accountDeletions/u').state,'completed');
});
