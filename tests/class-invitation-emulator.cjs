const fs=require('fs'),assert=require('node:assert/strict');
const project='demo-lakbay-local',root=`projects/${project}/databases/(default)/documents`,base='http://127.0.0.1:8180/v1/'+root;
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,{stringValue:v}]));
async function call(url,method,body,token='owner'){const r=await fetch(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,data:await r.json().catch(()=>({}))};}
async function login(email,create=false){const r=await call('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'+(create?'signUp':'signInWithPassword')+'?key=local','POST',{email,password:'LakbayLocal123!',returnSecureToken:true});assert.equal(r.status,200);if(create)return login(email);assert.ok(r.data.idToken);return r.data;}
(async()=>{assert.equal((await call('http://127.0.0.1:8180/emulator/v1/projects/'+project+':securityRules','PUT',{rules:{files:[{name:'firestore.rules',content:fs.readFileSync('firestore.rules','utf8')}]}})).status,200);
 const teacher=await login('teacher@lakbay.local'),student=await login('approval-'+Date.now()+'@example.com',true),id='invite-check-'+Date.now(),a=id+'a',b=id+'b',code=require('crypto').randomBytes(6).toString('hex').toUpperCase();const requests='classJoinRequests/'+student.localId,slot='studentClassSlots/'+student.localId;const paths=['users/'+student.localId,requests,slot,'classes/'+a,'classes/'+b,'classJoinCodes/'+code,'classMembers/'+student.localId+'_'+a,'classMembers/'+student.localId+'_'+b];
 const commit=(writes,token)=>call(base+':commit','POST',{writes},token);
 try{
 assert.equal((await call(base+'/users/'+student.localId,'PATCH',{fields:fields({role:'student',status:'active'})})).status,200);
 for(const c of [a,b])assert.equal((await call(base+'/classes/'+c,'PATCH',{fields:{...fields({name:c,description:'',teacherId:teacher.localId,teacherName:'Local Teacher',status:'active',currentJoinCode:''}),createdAt:{timestampValue:new Date().toISOString()},updatedAt:{timestampValue:new Date().toISOString()}}})).status,200);
 const inviteWrite={update:{name:root+'/classJoinCodes/'+code,fields:{...fields({classId:a,teacherId:teacher.localId,className:a,teacherName:'Local Teacher',status:'active'}),expiresAt:{timestampValue:new Date(Date.now()+86400000).toISOString()}}},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}]};
 const link=c=>({update:{name:root+'/classes/'+c,fields:fields({currentJoinCode:code})},updateMask:{fieldPaths:['currentJoinCode']},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]});
 assert.equal((await commit([inviteWrite,link(a)],teacher.idToken)).status,200,'teacher reserves unique code for class A');
 assert.equal((await commit([link(b)],teacher.idToken)).status,403,'class B cannot adopt class A code');
 const member=c=>({update:{name:root+'/classMembers/'+student.localId+'_'+c,fields:fields({userId:student.localId,classId:c,joinCode:code,status:'active'})},updateTransforms:[{fieldPath:'joinedAt',setToServerValue:'REQUEST_TIME'}]});
 assert.equal((await commit([member(b)],student.idToken)).status,403,'code cannot enroll into class B');
 const createRequest={update:{name:root+'/'+requests,fields:fields({userId:student.localId,classId:a,joinCode:code,displayName:'Test Student',status:'pending'})},updateTransforms:[{fieldPath:'requestedAt',setToServerValue:'REQUEST_TIME'}]};
 const slotWrite={update:{name:root+'/'+slot,fields:fields({classId:a})}};
 const decision=status=>({update:{name:root+'/'+requests,fields:fields({status})},updateMask:{fieldPaths:['status']},updateTransforms:[{fieldPath:'reviewedAt',setToServerValue:'REQUEST_TIME'}]});
 assert.equal((await commit([member(a),slotWrite],student.idToken)).status,403,'code does not grant access by itself');
 assert.equal((await commit([createRequest],student.idToken)).status,200);
 assert.equal((await call(base+'/classes/'+a,'GET',null,student.idToken)).status,403,'pending students cannot open their class');
 assert.equal((await commit([decision('approved'),member(a),slotWrite],student.idToken)).status,403,'student cannot self-approve');
 assert.equal((await commit([decision('approved')],teacher.idToken)).status,403,'standalone approval must not leave a broken membership');
 assert.equal((await commit([decision('declined')],teacher.idToken)).status,200);
 assert.equal((await call(base+'/classes/'+a,'GET',null,student.idToken)).status,403,'declined students cannot open their class');
 assert.equal((await commit([createRequest],student.idToken)).status,200);
 const approval=await commit([decision('approved'),member(a),slotWrite],teacher.idToken);
 assert.equal(approval.status,200,JSON.stringify(approval.data));
 assert.equal((await call(base+'/classes/'+a,'GET',null,student.idToken)).status,200,'approved members can open the class');
 console.log('PASS: leaked code does not enroll, pending and declined access blocked, and teacher approval grants access atomically.');
 }finally{for(const p of paths)await call(base+'/'+p,'DELETE');await call('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:delete?key=local','POST',{idToken:student.idToken});}
})().catch(e=>{console.error(e);process.exitCode=1;});
