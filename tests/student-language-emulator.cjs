const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const host = process.env.FIRESTORE_EMULATOR_HOST;
const project = 'demo-lakbay-local';
assert.match(host || '', /^(127\.0\.0\.1|localhost):\d+$/);
const root = 'http://' + host + '/v1/projects/' + project + '/databases/(default)/documents/users/';
const prefix = randomUUID();
function token(uid) {
    const now = Math.floor(Date.now()/1000);
    const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
    return encode({alg:'none',typ:'JWT'})+'.'+encode({sub:uid,user_id:uid,iat:now,exp:now+3600,
        aud:project,iss:'https://securetoken.google.com/'+project,auth_time:now,firebase:{sign_in_provider:'password'}})+'.';
}
async function write(id, user, changes, expected) {
    const fields = Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,{stringValue:v}]));
    const mask = Object.keys(fields).map(k=>'updateMask.fieldPaths='+k).join('&');
    const res = await fetch(root+prefix+id+'?'+mask,{
        method:'PATCH',headers:{Authorization:'Bearer '+(user?token(prefix+user):'owner'),'Content-Type':'application/json'},
        body:JSON.stringify({fields})
    });
    assert.equal(res.status,expected,await res.text());
}
(async()=>{
    for(const role of ['student','teacher','admin']){
        await write(role,null,{role,status:'active'},200);
    }
    await write('student','student',{preferredLanguage:'fil'},200);
    await write('student','student',{preferredLanguage:'en'},200);
    await write('student','student',{preferredLanguage:'fr'},403);
    await write('student','student',{preferredLanguage:'fil',role:'admin'},403);
    await write('student','student',{preferredLanguage:'fil',xp:'100'},403);
    await write('student','other',{preferredLanguage:'fil'},403);
    await write('other',null,{role:'student',status:'active'},200);
    await write('student','other',{preferredLanguage:'fil'},403);
    for(const role of ['teacher','admin'])await write(role,role,{preferredLanguage:'fil'},403);
    await write('student',null,{status:'inactive'},200);
    await write('student','student',{preferredLanguage:'fil'},403);
    console.log('PASS student language permissions');
})().catch(e=>{console.error(e);process.exitCode=1;});
