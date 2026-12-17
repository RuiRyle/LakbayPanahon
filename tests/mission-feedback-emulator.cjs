// Local Firestore only. Uses synthetic identities; never uses CLI credentials.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const host = process.env.FIRESTORE_EMULATOR_HOST;
assert.match(host || '', /^127\.0\.0\.1:\d+$/, 'Set FIRESTORE_EMULATOR_HOST to the local test emulator.');
const project = 'demo-lakbay-teacher', database = `projects/${project}/databases/(default)`;
const base = `http://${host}/v1/${database}/documents`, prefix = `${database}/documents/`;
const steps = [];
const SERVER = {serverTime:true};
const unverified=new Set();
const encode = value => value===null ? {nullValue:null} : value instanceof Date ? {timestampValue:value.toISOString()} :
    typeof value === 'string' ? {stringValue:value} : typeof value === 'boolean' ? {booleanValue:value} :
    typeof value === 'number' ? {integerValue:String(value)} : Array.isArray(value) ? {arrayValue:{values:value.map(encode)}} :
    {mapValue:{fields:Object.fromEntries(Object.entries(value).map(([key,v])=>[key,encode(v)]))}};
function token(uid) {
    if (uid === 'owner') return 'owner';
    const part = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    return part({alg:'none',typ:'JWT'})+'.'+part({sub:uid,user_id:uid,aud:project,iss:`https://securetoken.google.com/${project}`,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,email:uid+'@example.com',email_verified:!unverified.has(uid),firebase:{sign_in_provider:'password'}})+'.';
}
async function call(uid, url, method = 'GET', data) {
    const response = await fetch(url,{method,headers:{...(uid?{Authorization:'Bearer '+token(uid)}:{}),'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(10000)});
    const body = await response.json(); return {status:response.status,body};
}
function write(record, data, update = false) {
    const transforms = Object.entries(data).filter(([,v])=>v===SERVER).map(([fieldPath])=>({fieldPath,setToServerValue:'REQUEST_TIME'}));
    const fields = Object.fromEntries(Object.entries(data).filter(([,v])=>v!==SERVER).map(([k,v])=>[k,encode(v)]));
    return {update:{name:prefix+record,fields},...(update?{updateMask:{fieldPaths:Object.keys(data)}}:{}),...(transforms.length?{updateTransforms:transforms}:{})};
}
async function commit(uid, writes) { return call(uid,base+':commit','POST',{writes}); }
async function seed(record, data) { const response = await commit('owner',[write(record,data)]); assert.equal(response.status,200,JSON.stringify(response.body)); }
async function check(name, uid, operation, allowed) {
    const response = await operation();
    assert.equal(response.status, allowed?200:403, name+': '+JSON.stringify(response.body));
    steps.push({name,status:'pass'}); console.log('PASS: '+name); return response;
}
const read = (uid, record) => () => call(uid,base+'/'+record);
const save = (uid, record, data, update = false) => () => commit(uid,[write(record,data,update)]);
const query = (uid, collectionId, filters) => () => call(uid,base+':runQuery','POST',{structuredQuery:{from:[{collectionId}],where:{compositeFilter:{op:'AND',filters:filters.map(([fieldPath,value])=>({fieldFilter:{field:{fieldPath},op:Array.isArray(value)?'IN':'EQUAL',value:encode(value)}}))}},orderBy:[{field:{fieldPath:'__name__'},direction:'ASCENDING'}],limit:100}});
async function main() {
    for (const [uid,role,status] of [['t1','teacher','active'],['t2','teacher','active'],['pending','teacher','pending'],['alice','student','active'],['bob','student','active']]) await seed('users/'+uid,{role,status,firstName:uid,lastName:'Example'});
    for(const uid of ['t1','t2']){await seed('users/'+uid,{role:'teacher',status:'active',firstName:uid,lastName:'Example',email:uid+'@example.com',teacherVerifiedRevision:1,teacherAccessType:'licensed_teacher'});await seed('teacherApplications/'+uid,{status:'approved',revision:1,emailVerified:true,email:uid+'@example.com'});}
    await seed('chapters/c1',{status:'active'}); await seed('missions/m1',{chapterId:'c1',status:'active',title:'Clues'});

    const id='feedback'+Date.now(), path='classFeedback/'+id+'_alice_m1';
    await seed('classes/'+id,{teacherId:'t1',status:'active'});
    const member={classId:id,userId:'alice',status:'active'};
    await seed('classMembers/alice_'+id,member);
    const badgePath='classRecognition/'+id+'_alice_effort';
    const award={classId:id,userId:'alice',teacherId:'t1',badge:'effort',note:'Great work',awardedAt:SERVER,seenAt:null};
    await check('student cannot self-award','alice',save('alice',badgePath,award),false);
    await check('other teacher cannot award','t2',save('t2',badgePath,{...award,teacherId:'t2'}),false);
    await check('invalid badge','t1',save('t1','classRecognition/'+id+'_alice_fake',{...award,badge:'fake'}),false);
    await check('no XP changes','t1',save('t1',badgePath,{...award,xp:500}),false);
    await check('note length','t1',save('t1',badgePath,{...award,note:'a'.repeat(181)}),false);
    await check('teacher awards','t1',save('t1',badgePath,award),true);
    await check('duplicate denied','t1',save('t1',badgePath,award),false);
    await check('other student denied','bob',read('bob',badgePath),false);
    await check('recipient can read','alice',read('alice',badgePath),true);
    await check('teacher history','t1',query('t1','classRecognition',[['classId',id],['userId','alice'],['teacherId','t1']]),true);
    await check('student notifications','alice',query('alice','classRecognition',[['classId',id],['userId','alice'],['seenAt',null]]),true);
    await check('student cannot replace note','alice',save('alice',badgePath,{note:'fake',seenAt:SERVER},true),false);
    await check('student marks seen','alice',save('alice',badgePath,{seenAt:SERVER},true),true);
    await check('cannot undo seen','alice',save('alice',badgePath,{seenAt:null},true),false);
    const message={classId:id,userId:'alice',teacherId:'t1',missionId:'m1',chapterId:'c1',body:'Read the clue.',revision:1,createdAt:SERVER,updatedAt:SERVER,readAt:null};
    await check('send','t1',save('t1',path,message),true);
    const answer={understanding:'needs-help',responseRevision:1,understandingAt:SERVER,readAt:SERVER};
    const respond=(label,data,allowed=false,uid='alice')=>check(label,uid,save(uid,path,data,true),allowed);
    await respond('other student',answer,false,'bob');
    await respond('cannot change message',{...answer,body:'Changed'});
    await respond('invalid choice',{...answer,understanding:'yes'});
    await respond('invalid date',{...answer,understandingAt:new Date(0)});
    await respond('request help',answer,true);
    await check('teacher sees requests','t1',query('t1','classFeedback',[['classId',id],['teacherId','t1'],['userId','alice'],['understanding','needs-help']]),true);
    await seed('classMembers/bob_'+id,{...member,userId:'bob'});
    for(const uid of ['s3','s4','s5'])await seed('classMembers/'+uid+'_'+id,{...member,userId:uid});
    const grouped=await check('grouped feedback notifications','t1',query('t1','classFeedback',[['classId',id],['teacherId','t1'],['userId',['alice','bob','s3','s4','s5']],['understanding','needs-help']]),true);
    assert.equal(grouped.body.filter(result=>result.document).length,1);
    await check('other teacher denied','t2',read('t2',path),false);
    await respond('change response',{understanding:'understood',responseRevision:1,understandingAt:SERVER},true);
    const fields=(await read('t1',path)()).body.fields;
    await check('new guidance','t1',save('t1',path,{...message,revision:2,createdAt:new Date(fields.createdAt.timestampValue),body:'New clue'}),true);
    assert.equal((await read('alice',path)()).body.fields.understanding,undefined);
    await respond('stale reply',answer);
    await respond('read only',{readAt:SERVER},true);
    await seed('classMembers/alice_'+id,{...member,status:'inactive'});
    await check('inactive member excluded from notification access','t1',query('t1','classFeedback',[['classId',id],['teacherId','t1'],['userId',['alice','bob']],['understanding','needs-help']]),false);
    await check('former member cannot receive awards','t1',save('t1','classRecognition/'+id+'_alice_growth',{...award,badge:'growth'}),false);
    await respond('former student',{understanding:'understood',responseRevision:2,understandingAt:SERVER});
}
main().catch(error=>{console.error(error);process.exitCode=1;});
