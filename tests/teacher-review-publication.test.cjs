const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const records=new Map(),stamp=()=>({toMillis:()=>1}),key=r=>r.name+'/'+r.id;
let next=0,beforeTransaction=null,failReads=false,reviewQueryCount=0;
const snapshot=r=>({id:r.id,exists:()=>records.has(key(r)),data:()=>records.get(key(r))});
const context=vm.createContext({console,auth:{currentUser:{uid:'t',emailVerified:true}},db:{},Object,Set,Map,Date,Timestamp:{fromMillis:stamp},serverTimestamp:stamp,
 doc:(first,name,id,...segments)=>segments.length?{name:[name,id,...segments.slice(0,-1)].join('/'),id:segments.at(-1)}:id?{name,id}:first.name?{name:first.name,id:'auto'+(++next)}:{name,id:name},collection:(_,name)=>({name}),where:(field,op,value)=>({field,value}),orderBy:()=>({}),documentId:()=> '__name__',limit:value=>({limit:value}),startAfter:()=>({}),query:(r,...filters)=>({...r,filters}),
 getDocFromServer:async r=>{if(failReads&&r.name==='classReviewPublicationState')throw Error('offline');return snapshot(r);},
 getDocsFromServer:async q=>{if(q.name==='classReviewAssignments')reviewQueryCount++;if(failReads)throw Error('offline');const docs=[...records].filter(([k,v])=>k.startsWith(q.name+'/')&&q.filters.filter(f=>f.field).every(f=>v[f.field]===f.value)).map(([k,v])=>({id:k.split('/')[1],data:()=>v}));return{docs,size:docs.length};},
 runTransaction:async(_,work)=>{
  if(beforeTransaction){const fn=beforeTransaction;beforeTransaction=null;fn();}
  const writes=[];
  await work({
   get:async r=>snapshot(r),
   set:(r,v)=>writes.push(()=>records.set(key(r),v)),
   update:(r,v)=>writes.push(()=>records.set(key(r),{...records.get(key(r)),...v})),
   delete:r=>writes.push(()=>records.delete(key(r)))
  });
  for(const write of writes)write();
 }
});
for(const f of ['js/teacher-class-policy.js','js/classroom-submission-policy.js','js/teacher-class-client.js'])vm.runInContext(fs.readFileSync(f,'utf8').replace(/import[\s\S]*?from\s*['"][^'"]+['"];?/g,'').replace(/export /g,''),context);
records.set('users/t',{role:'teacher',status:'active',teacherVerifiedRevision:1});records.set('teacherApplications/t',{status:'approved',revision:1,emailVerified:true});records.set('classes/c',{teacherId:'t',status:'active'});records.set('classMembers/s_c',{userId:'s',classId:'c',status:'active'});
const values={assignmentType:'targeted-review',userId:'s',missionId:'m',chapterId:'ch',title:'Clues',instructions:'Explain the clue.',status:'published',reflectionQuestion:'What is your clue?'},checks=[];
(async()=>{
 const approval=records.get('teacherApplications/t'),profile=records.get('users/t');
 for(const patch of [{emailVerified:false},{revision:0},{revision:'1'},{email:'old@example.com'}]){
  records.set('teacherApplications/t',{...approval,...patch});
  records.set('users/t',{...profile,teacherVerifiedRevision:patch.revision??1});
  await assert.rejects(()=>context.createTeacherReviews('c',values,['s'],{s:'blocked'}),{code:'failed-precondition'});
  assert(!records.has('classReviewAssignments/blocked'));
 }
 records.set('teacherApplications/t',approval);records.set('users/t',profile);
 await assert.rejects(()=>context.createTeacherReviews('c',{...values,status:'closed'},['s']),{code:'failed-precondition'});
 await context.createTeacherReviews('c',values,['s'],{s:'first'});assert.equal(records.get('classReviewPublicationState/c').revision,1);checks.push('new review and publication revision commit together');
 const originalUser=context.auth.currentUser;
 let started=false;beforeTransaction=()=>{started=true;};
 await assert.rejects(()=>context.createTeacherReviews('c',values,['s'],{s:'switched'},()=>{
  context.auth.currentUser={...originalUser};return true;
 }),/session changed/);
 context.auth.currentUser=originalUser;beforeTransaction=null;
 assert(!started&&!records.has('classReviewAssignments/switched'));checks.push('session replacement during confirmation stops publication before the transaction');
 await assert.rejects(()=>context.createTeacherReviews('c',values,['s'],{s:'cancel'},()=>false),{code:'failed-precondition'});assert(!records.has('classReviewAssignments/cancel'));checks.push('cancel preserves existing round without a write');
 await context.createTeacherReviews('c',values,['s'],{s:'intentional'},()=>true);checks.push('explicit additional round preserves earlier review');
 records.set('classReviewAssignments/draft',{...values,classId:'c',status:'draft',assignedAt:null});const draft=records.get('classReviewAssignments/draft'),edit={...values,expectedVersion:context.publicationVersion(draft)};
 await assert.rejects(()=>context.saveTeacherPublication('c','assignment',edit,'draft',null,()=>false),{code:'failed-precondition'});assert.equal(records.get('classReviewAssignments/draft').status,'draft');checks.push('saved draft publication requires duplicate confirmation');
 await context.saveTeacherPublication('c','assignment',edit,'draft',null,()=>true);checks.push('confirmed saved draft publishes');
 beforeTransaction=()=>{const state=records.get('classReviewPublicationState/c');records.set('classReviewPublicationState/c',{...state,revision:state.revision+1});};
 await assert.rejects(()=>context.createTeacherReviews('c',values,['s'],{s:'stale'},()=>true),{code:'failed-precondition'});assert(!records.has('classReviewAssignments/stale'));checks.push('intervening publication rejects stale confirmation before writes');
 failReads=true;await assert.rejects(()=>context.createTeacherReviews('c',values,['s'],{s:'offline'},()=>true),{code:'failed-precondition'});assert(!records.has('classReviewAssignments/offline'));failReads=false;checks.push('failed preflight cannot publish');
 const firstSaved=records.get('classReviewAssignments/first'),revisionBefore=records.get('classReviewPublicationState/c').revision;
 await assert.rejects(()=>context.createTeacherReviews('c',{...values,title:'Overwrite attempt'},['s'],{s:'first'},()=>true),{code:'failed-precondition'});assert.strictEqual(records.get('classReviewAssignments/first'),firstSaved);assert.equal(records.get('classReviewPublicationState/c').revision,revisionBefore);checks.push('replaying review creation cannot overwrite saved work or reset its evidence anchor');
 await context.saveTeacherPublication('c','assignment',{...values,assignmentType:'class-goal'},null,'goal');const goalSaved=records.get('classAssignments/goal');await assert.rejects(()=>context.saveTeacherPublication('c','assignment',{...values,assignmentType:'class-goal',title:'Overwrite'},null,'goal'),{code:'failed-precondition'});assert.strictEqual(records.get('classAssignments/goal'),goalSaved);checks.push('replaying class-goal creation cannot overwrite saved work');
 await context.saveTeacherPublication('c','announcement',{title:'Saved',body:'Original',status:'published'},null,'notice');await assert.rejects(()=>context.saveTeacherPublication('c','announcement',{title:'Changed',body:'Changed',status:'published'},null,'notice'),{code:'failed-precondition'});assert.equal(records.get('classAnnouncements/notice').body,'Original');checks.push('replaying announcement creation cannot bypass edit conflict protection');
 records.set('classMembers/s2_c',{userId:'s2',classId:'c',status:'active'});await assert.rejects(()=>context.createTeacherReviews('c',values,['s','s2'],{s:'first',s2:'batch-new'},()=>true),{code:'failed-precondition'});assert(!records.has('classReviewAssignments/batch-new'));checks.push('one existing review ID rejects the entire batch without partially assigning classmates');
 beforeTransaction=()=>records.set('classAssignments/raced',{classId:'c',title:'Saved concurrently'});await assert.rejects(()=>context.saveTeacherPublication('c','assignment',{...values,assignmentType:'class-goal'},null,'raced'),{code:'failed-precondition'});assert.equal(records.get('classAssignments/raced').title,'Saved concurrently');checks.push('creation guard checks inside the transaction after a concurrent save');
 records.get('classMembers/s_c').status='removed';await assert.rejects(()=>context.createTeacherReviews('c',values,['s'],{s:'removed'},()=>true),{code:'failed-precondition'});assert(!records.has('classReviewAssignments/removed'));checks.push('membership is rechecked inside the publication transaction');
 const readsBefore=reviewQueryCount;await context.prepareReviewPublication({check:()=>{}},'c',{...values,status:'draft'},['s'],[],null);assert.equal(reviewQueryCount,readsBefore);checks.push('nonpublishing review changes do not scan class review history');
 await context.prepareReviewPublication({check:()=>{}},'c',values,['s'],[],()=>true);assert.equal(reviewQueryCount,readsBefore+1);checks.push('publishing retains the duplicate-review query');
 await context.saveTeacherPublication('c','assignment',{...goalSaved,expectedVersion:context.publicationVersion(goalSaved)},'goal');
 assert.strictEqual(records.get('classAssignments/goal'),goalSaved);
 checks.push('saving an unchanged published goal preserves its version and submission anchor');
 const shownGoal={id:'goal',...goalSaved};
 records.set('classMembers/late_c',{classId:'c',userId:'late',status:'active',joinedAt:{toMillis:()=>20}});
 const recipients=await context.loadTeacherActivityProgressContext('c',shownGoal);
 assert(recipients.some(member=>member.userId==='late'));
 records.set('classAssignments/goal',{...goalSaved,submissionVersion:2});
 assert.equal(await context.loadTeacherActivityProgressContext('c',shownGoal),null);
 checks.push('activity reports include late joiners and reject a stale goal version');
 const newerMembership=records.get('classMembers/late_c');
 records.set('classes/c/classmates/late',{avatarId:'traveler'});
 await assert.rejects(()=>context.removeTeacherClassMember('c','late',{toMillis:()=>10}),{code:'class/membership-changed'});
 assert.strictEqual(records.get('classMembers/late_c'),newerMembership);
 await context.removeTeacherClassMember('c','late',newerMembership.joinedAt);
 assert(!records.has('classMembers/late_c')&&!records.has('classes/c/classmates/late')&&records.has('classes/c'));
 checks.push('an old roster cannot remove a newer enrollment');
 const requestedAt={isEqual:other=>other===requestedAt};
 const request={id:'late',userId:'late',classId:'c',status:'pending',requestedAt};
 records.set('classJoinRequests/late',request);
 beforeTransaction=()=>{records.get('classes/c').status='archived';};
 await assert.rejects(()=>context.reviewTeacherJoinRequest('c',request,'declined'),{code:'failed-precondition'});
 assert.equal(records.get('classJoinRequests/late').status,'pending');
 records.get('classes/c').status='active';
 await context.reviewTeacherJoinRequest('c',request,'declined');
 assert.equal(records.get('classJoinRequests/late').status,'declined');
 checks.push('join decisions recheck the classroom status in the transaction');
 console.log(JSON.stringify({pass:true,checks},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});

