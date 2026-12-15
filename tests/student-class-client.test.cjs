const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const source=fs.readFileSync(path.join(__dirname,'../js/student-class-client.js'),'utf8').replace(/import[\s\S]*?from\s+['"][^'"]+['"];/g,'').replace(/export /g,'').replace("import('./student-access-client.js')",'Promise.resolve({studentAccessRequest})');
function loadClient(context){
 context.doc=(_,name,id)=>name+'/'+id;context.collection=(_,name)=>name;context.where=(field,op,value)=>({field,value});context.query=(...args)=>args;
 context.getDocsFromServer=async()=>({docs:[]});
 context.setTimeout=setTimeout;context.clearTimeout=clearTimeout;
 context.studentAccessRequest??=async()=>({teacherName:'Teacher'});
 vm.runInContext(source,context);
}

test('class codes create one pending request without granting membership',async()=>{
 let saved,writes=0;
 const context=vm.createContext({auth:{currentUser:{uid:'student'}},db:{},serverTimestamp:()=>123,
  getDocFromServer:async()=>({exists:()=>true,data:()=>({status:'active',classId:'c1'})}),
  runTransaction:async(_,fn)=>fn({get:async ref=>({data:()=>saved?.ref===ref?saved.data:undefined}),
   set:(ref,data)=>{writes++;saved={ref,data};}})});
 loadClient(context);
 assert.equal(context.normalizeClassCode('abcd-1234-efgh'),'ABCD1234EFGH');
 assert.throws(()=>context.normalizeClassCode('short'),/12-character/);
 assert.equal((await context.joinStudentClass('ABCD1234EFGH')).pending,true);
 assert.equal(saved.ref,'classJoinRequests/student');
 assert.equal(saved.data.classId,'c1');
 assert.equal(saved.data.status,'pending');
 assert.equal((await context.joinStudentClass('ABCD1234EFGH')).pending,true);
 assert.equal(writes,1);
});
test('expired, revoked and unknown invites never write membership',async()=>{let data={status:'active',classId:'c1',expiresAt:{toMillis:()=>1}},exists=true,writes=0;const context=vm.createContext({auth:{currentUser:{uid:'student'}},db:{},doc:()=>'',getDocFromServer:async()=>({exists:()=>exists,data:()=>data}),runTransaction:async()=>{writes++;}});loadClient(context);await assert.rejects(context.joinStudentClass('ABCD1234EFGH'),/unavailable/);data={status:'revoked',classId:'c1'};await assert.rejects(context.joinStudentClass('ABCD1234EFGH'),/unavailable/);exists=false;await assert.rejects(context.joinStudentClass('ABCD1234EFGH'),/unavailable/);assert.equal(writes,0);});
test('a session replacement during invite lookup cannot join for the previous account',async()=>{let release,writes=0;const context=vm.createContext({auth:{currentUser:{uid:'student'}},db:{},doc:()=>'',getDocFromServer:async()=>{await new Promise(r=>release=r);return{exists:()=>true,data:()=>({status:'active',classId:'c1'})};},runTransaction:async()=>{writes++;}});loadClient(context);const pending=context.joinStudentClass('ABCD1234EFGH');context.auth.currentUser={uid:'other'};release();await assert.rejects(pending,/session changed/);assert.equal(writes,0);});


test('malformed expiry is a safe unavailable-code error and never starts a membership write',async()=>{
 for(const expiresAt of ['tomorrow',{toMillis:()=>NaN},{toMillis:()=>{throw Error('private parse detail');}}]){
  const context=vm.createContext({auth:{currentUser:{uid:'student'}},db:{},doc:()=>'',getDocFromServer:async()=>({exists:()=>true,data:()=>({status:'active',classId:'c1',expiresAt})}),runTransaction:async()=>{throw Error('Unexpected transaction');}});
  loadClient(context);await assert.rejects(context.joinStudentClass('ABCD1234EFGH'),/class code is unavailable/);
 }
});

test('an account switch during membership lookup cannot enqueue an old-account write',async()=>{
 let release,writes=0;const auth={currentUser:{uid:'student'}};
 const context=vm.createContext({auth,db:{},doc:()=>'',serverTimestamp:()=>1,getDocFromServer:async()=>({exists:()=>true,data:()=>({status:'active',classId:'c1'})}),runTransaction:async(_,fn)=>fn({get:async()=>{if(!release)await new Promise(r=>release=r);return {data:()=>undefined};},set:()=>writes++})});
 loadClient(context);const task=context.joinStudentClass('ABCD1234EFGH');await new Promise(r=>setImmediate(r));auth.currentUser={uid:'other'};release();await assert.rejects(task,/session changed/);assert.equal(writes,0);
});

test('confirmation cancellation never writes membership and different codes target only their linked classroom',async()=>{
 let writes=[];const context=vm.createContext({auth:{currentUser:{uid:'student'}},db:{},doc:(_,name,id)=>name+'/'+id,serverTimestamp:()=>1,getDocFromServer:async ref=>({exists:()=>true,data:()=>({status:'active',classId:ref.endsWith('AAAAAAAAAAAA')?'a':'b',className:'Selected classroom',teacherName:'Teacher'})}),runTransaction:async(_,fn)=>fn({get:async()=>({data:()=>undefined}),set:(ref,data)=>writes.push({ref,data})})});loadClient(context);
 context.studentAccessRequest=async request=>{assert.equal(request.action,'classroom-teacher-name');assert.equal(request.code,'AAAAAAAAAAAA');return {teacherName:'Approved Name'};};
 const cancelled=await context.joinStudentClass('AAAAAAAAAAAA',invite=>{assert.equal(invite.classId,'a');assert.equal(invite.className,'Selected classroom');assert.equal(invite.teacherName,'Approved Name');return false;});assert.equal(cancelled.cancelled,true);assert.equal(writes.length,0);
 context.studentAccessRequest=async()=>{throw Error('Unavailable');};
 await context.joinStudentClass('AAAAAAAAAAAA',invite=>{assert.equal(invite.teacherName,'');return false;});assert.equal(writes.length,0);
 await context.joinStudentClass('AAAAAAAAAAAA',()=>true);await context.joinStudentClass('BBBBBBBBBBBB',()=>true);assert.deepEqual(writes.map(w=>w.ref),['classJoinRequests/student','classJoinRequests/student']);assert.deepEqual(writes.map(w=>w.data.classId),['a','b']);
});
