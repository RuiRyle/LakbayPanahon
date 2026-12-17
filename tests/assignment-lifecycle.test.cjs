const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=name=>fs.readFileSync(require.resolve('../js/'+name+'.js'),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'');
const stamp=ms=>({toMillis:()=>ms});
const assignment={classId:'c',chapterId:'ch',missionId:'m2',id:'goal',status:'published',publishedAt:stamp(2000)};
function harness(){
 const reads=[];
 const context=vm.createContext({
  session:()=>({user:{uid:'teacher'},check(){}}),owned:async()=>{},refFor:(_,id)=>id,setDoc:async()=>{},
  getDocFromServer:async key=>({exists:()=>true,data:()=>({classId:'c',userId:key.split('_')[0],status:'active',joinedAt:stamp(1000)})}),
  where:(field,op,value)=>({field,value}),
  list:async(_,name,filters)=>{
   reads.push(name);
   const id=filters[0].value;
   switch(name){
    case 'eras':return [{id:'e',status:'active'}];
    case 'chapters':return [{id:'ch',eraId:'e',status:'active'}];
    case 'missions':return ['m1','m2'].map((id,i)=>({id,status:'active',order:i+1,chapterId:'ch'}));
    case 'studentChapterProgress':if(id==='offline')throw Error('Offline');return [];
    case 'studentProgress':return (id==='solo'?['m1','m2']:id==='locked'?[]:['m1']).map(missionId=>({missionId,userId:id,chapterId:'ch',completed:true}));
    case 'studentQuizAttempts':return ['failed','passed'].includes(id)?[{userId:id,missionId:'m2',chapterId:'ch',score:id==='passed'?90:40,passed:id==='passed',completedAt:stamp(4000),classroom:{classId:'c',assignmentId:'goal',assignedAt:2000,issuedAt:3000,joinedAtKey:'ms:1000',version:1}}]:[];
    default:throw Error('Unexpected read '+name);
   }
  }
 });
 const loader=source('teacher-class-client').split('async function loadTeacherAssignmentProgress')[1].split('function watchTeacherAssignmentProgress')[0];
 vm.runInContext(['journey-path','teacher-class-policy','classroom-submission-policy'].map(source).join('\n')+'\nasync function loadTeacherAssignmentProgress'+loader,context);
 return {context,reads};
}
test('assignment report separates prerequisites, solo completion, linked retries and missing readiness',async()=>{
 const {context,reads}=harness();
 const rows=await context.loadTeacherAssignmentProgress('c',assignment,['locked','solo','ready','offline','failed','passed']);
 const statuses=Array.from(rows,r=>context.assignmentLifecycle(assignment,r.progress,r.progress?.readiness));
 assert.deepEqual(statuses.map(s=>s.teacher),['Earlier lessons needed','Personal mission finished · class quiz needed','Awaiting quiz','No submission · readiness unknown','Submitted · review suggested','Passed']);
 assert.deepEqual(statuses.map(s=>s.student),['Earlier lessons needed','Class quiz needed','Ready to start','Progress unavailable','Try again','Completed']);
 assert.equal(reads.filter(n=>n==='missions').length,1);
 assert.equal(reads.filter(n=>n==='studentChapterProgress').length,4);
});
test('review, unavailable, closed and withdrawn states do not invite a false completion or retry',()=>{
 const {context:c}=harness();
 assert.equal(c.assignmentLifecycle({...assignment,assignmentType:'targeted-review'},{},'complete').student,'Ready to start');
 assert.equal(c.assignmentLifecycle(assignment,null,'ready').category,'unavailable');
 assert.equal(c.assignmentLifecycle({...assignment,status:'closed'},{attempted:true},'ready').student,'Closed activity');
 assert.equal(c.assignmentLifecycle({...assignment,status:'withdrawn'},{completed:true},'complete').category,'ended');
 assert.equal(c.assignmentLifecycle(assignment,{completed:true,attempted:true},'unknown').student,'Completed');
});
