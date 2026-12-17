const {test}=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {createAssessmentService}=require('../functions/student-assessment');
const clone=v=>Array.isArray(v)?v.map(clone):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,clone(x)])):v;
function fixture(){
 let now=1700000000000,queue=Promise.resolve();const rows=new Map(),stamp=()=>({toMillis:()=>now});
 rows.set('users/u',{role:'student',status:'active',xp:0});rows.set('users/other',{role:'student',status:'active',xp:0});
 rows.set('learningSettings/securedAssessment',{enabled:true,protocolVersion:1,attemptTtlSeconds:600,perStudentDailyAttempts:1000,perMinuteAttempts:100});rows.set('learningSettings/progression',{version:1,xpPerLevel:100});
 rows.set('eras/e',{status:'active',requiredChapterIds:[]});rows.set('chapters/c',{status:'active',eraId:'e',order:1});rows.set('missions/m',{status:'active',chapterId:'c',order:1,xpReward:25});
 const store={run(fn){const execute=async()=>{
  const writes=new Map();const tx={get:async p=>rows.has(p)?{...clone(rows.get(p)),id:p.split('/')[1]}:null,
   list:async(c,k,v,filters=[])=>[...rows].filter(([p,r])=>p.startsWith(c+'/')&&r[k]===v&&filters.every(([a,b])=>r[a]===b)).map(([p,r])=>({...clone(r),id:p.split('/')[1]})),
   set:(p,v)=>writes.set(p,clone(v)),update:(p,v)=>writes.set(p,{...clone(rows.get(p)),...clone(v)}),
   create:(p,v)=>{if(rows.has(p)||writes.has(p))throw Error('Duplicate create');writes.set(p,clone(v));},stamp,timestamp:stamp};
  const value=await fn(tx);for(const [p,v]of writes)rows.set(p,v);return value;
 };const task=queue.then(execute);queue=task.catch(()=>{});return task;}};
 return {rows,service:createAssessmentService(store,{clock:()=>now,newId:randomUUID,random:()=>.3}),identity:{kind:'mission',chapterId:'c',missionId:'m',quizId:'q'},tick:()=>now+=700000};
}
function setup(){
 const {rows,service}=fixture();
 const identity={kind:'chapter',chapterId:'c',challengeId:'boss'};
 rows.set('chapterChallenges/boss',{chapterId:'c',status:'active',passingScore:60});
 for(let i=1;i<=3;i++){
   const missionId='m'+i;
   rows.set('missions/'+missionId,{chapterId:'c',status:'active',order:i});
   rows.set('studentProgress/u_'+missionId,{userId:'u',completed:true});
   rows.set('quizzes/q'+i,{missionId,status:'active',questionBlueprint:[{topic:'t',count:1}]});
   for(const difficulty of ['easy','medium','hard']){
     for(const n of [1,2]){
       const id=missionId+difficulty+n;
       rows.set('questions/'+id,{quizId:'q'+i,question:id,status:'active',difficulty,topic:'t',
         optionA:'Correct',optionB:'Other',optionC:'Third',optionD:'Fourth',correctAnswer:'A'});
     }
   }
 }
 rows.delete('missions/m');
 for(let i=1;i<=6;i++)rows.set('chapterChallengeQuestions/base'+i,{challengeId:'boss',order:i,
   status:'active',question:'Original '+i,optionA:'Yes',optionB:'No',optionC:'Three',optionD:'Four',correctAnswer:'A'});
 const start=()=>service.start('u',{...identity,requestId:randomUUID()});
 const lock=(s,answer)=>({attemptId:s.attemptId,revision:s.revision,requestId:randomUUID(),action:'chapterLock',
   questionId:s.questions[s.revision].id,answer});
 const submit=s=>service.submit('u',{attemptId:s.attemptId,revision:s.revision});
 return {rows,start,service,lock,submit};
}
test('chapter adapts, restores locked answers and does not double-count retries',async()=>{
 const {rows,start,service,lock,submit}=setup();
 let s=await start();
 assert.equal(s.questions.length,6);
 assert.equal(s.questions[0].difficulty,'medium');
 assert.ok(s.questions.every(q=>!q.correctAnswer));
 const request=lock(s,'B');
 s=await service.advance('u',request);
 assert.equal(s.questions[1].difficulty,'easy');
 assert.equal(s.chapterHearts.remaining,4);
 assert.deepEqual((await service.advance('u',request)).questions,s.questions);
 assert.deepEqual((await service.resume('u',{attemptId:s.attemptId})).questions,s.questions);
 while(s.revision<6)s=await service.advance('u',lock(s,'A'));
 assert.equal(new Set(s.questions.map(q=>q.id)).size,6);
 const result=await submit(s);
 assert.equal(result.correctAnswers,5);
 await submit(s);
 assert.equal(rows.get('serverAssessmentHistory/chapter:u:boss').attempts,1);
 const retry=await start();
 assert.match(retry.questions[0].id,/^m1easy/);
 assert.notEqual(retry.questions[0].id,s.questions[0].id);
});
test('correct answer promotes difficulty and five mistakes end the challenge',async()=>{
 const {service,start,lock,submit}=setup();
 let s=await start();
 s=await service.advance('u',lock(s,'A'));
 assert.equal(s.questions[1].difficulty,'hard');
 while(s.revision<6)s=await service.advance('u',lock(s,'B'));
 assert.equal(s.chapterHearts.exhausted,true);
 assert.equal((await submit(s)).passed,false);
});
test('an unavailable mission bank leaves the original activity playable',async()=>{
 const {rows,start}=setup();
 rows.delete('quizzes/q1');
 assert.equal((await start()).questions[0].id,'base1');
});
test('filtered hard templates fall back to a suitable question from the same mission',async()=>{
 const {rows,start,service,lock}=setup();
 for(const n of [1,2])rows.get('questions/m2hard'+n).optionA='The note answers every question about this topic by itself.';
 const s=await start();
 const next=await service.advance('u',lock(s,'A'));
 assert.match(next.questions[1].id,/^m2medium/);
});
test('a stale question cannot replace a newly selected question',async()=>{
 const {start,service,lock}=setup();
 const s=await start();
 const next=await service.advance('u',lock(s,'A'));
 await assert.rejects(service.advance('u',{...lock(next,'A'),questionId:s.questions[1].id}),/unissued-question/);
 assert.equal((await service.resume('u',{attemptId:s.attemptId})).revision,1);
});
test('chapter wording survives resume and review without editing the mission or its grading',async()=>{
 const {rows,start,service,lock,submit}=setup();
 const original="The legend says blue means water. Blue separates Manila's island and Cebu City's island. What can you conclude?";
 const simple='Blue means water on this map. It lies between the islands of Manila and Cebu City. What does this show?';
 for(const n of [1,2]) rows.get('questions/m1medium'+n).question=original;
 let s=await start();
 const q=s.questions[0];
 assert.equal(q.question,simple);
 assert.equal(q.correctAnswer,undefined);
 assert.equal(rows.get('questions/'+q.id).question,original);
 assert.equal((await service.resume('u',{attemptId:s.attemptId})).questions[0].question,simple);
 while(s.revision<6)s=await service.advance('u',lock(s,'A'));
 const result=await submit(s);
 assert.equal(result.correctAnswers,6);
 assert.equal(result.reviewQuestions[0].question,simple);
 assert.equal(result.reviewQuestions[0].correctAnswer,'A');
 assert.equal(result.reviewQuestions[0].optionA,q.optionA);
});
