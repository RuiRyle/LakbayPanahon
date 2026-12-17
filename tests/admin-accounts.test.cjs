const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../js/admin-accounts.js'),'utf8').replace(/import[\s\S]*?from\s*['"][^'"]+['"];?/g,'').replace(/export /g,''),context);
test('teacher activation requires verification and a useful reason',()=>{
 const teacher={role:'teacher',status:'pending'};
 assert.throws(()=>context.moderationDetails(teacher,'active','Verified identity',false));
 assert.throws(()=>context.moderationDetails(teacher,'active','x',true));
 assert.equal(context.moderationDetails(teacher,'active',' Verified identity ',true).reason,'Verified identity');
});
test('administrator and role changes are excluded from the account tool',()=>{
 assert.throws(()=>context.moderationDetails({role:'admin',status:'active'},'inactive','A reason',true));
 assert.throws(()=>context.moderationDetails({role:'student',status:'active'},'active','A reason',true));
 assert.throws(()=>context.moderationDetails({role:'student',status:'active'},'pending','A reason',true));
});
test('student access can be deactivated without teacher verification',()=>{
 assert.equal(context.moderationDetails({role:'student',status:'active'},'inactive','Requested account restriction',false).status,'inactive');
 assert.throws(()=>context.moderationDetails({role:'student',status:'active'},'inactive','x'.repeat(501),false));
});
test('teacher activation requires a verified approval with a matching positive revision',async()=>{
 const writes=[],profile={role:'teacher',status:'pending',teacherVerifiedRevision:1};
 let approval;
 const snap=data=>({exists:()=>true,data:()=>data});
 Object.assign(context,{
  auth:{currentUser:{uid:'admin'}},db:{},doc:(_,name,id)=>({name,id}),collection:()=>({}),
  getDocFromServer:async()=>snap({role:'admin',status:'active'}),
  executeAdminDecision:work=>work(),serverTimestamp:()=>1,
  runTransaction:(_,work)=>work({get:async ref=>snap(ref.name==='users'?profile:approval),
   update:()=>writes.push('account'),set:()=>writes.push('audit')})
 });
 const activate=()=>context.moderateAccount({uid:'teacher',expectedStatus:'pending',expectedRole:'teacher',expectedVersion:0,status:'active',reason:'Teacher proof verified',identityVerified:true});
 for(const revision of [0,-1,'1',1.5,undefined]){
  profile.teacherVerifiedRevision=revision;
  approval={revision,status:'approved',emailVerified:true};
  await assert.rejects(activate,/approve the submitted/);
 }
 profile.teacherVerifiedRevision=1;
 approval={revision:1,status:'approved',emailVerified:false};
 await assert.rejects(activate,/approve the submitted/);
 assert.deepEqual(writes,[]);
 approval.emailVerified=true;
 await activate();
 assert.deepEqual(writes,['account','audit']);
});
