const fs=require('fs'),os=require('os'),path=require('path');
const {runFixture}=require('./student-missing-features-browser.cjs');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'lp-notifications-'));
const source=file=>fs.readFileSync('js/'+file+'.js','utf8').replace(/^import [^;]+;/gm,'').replace(/^export /gm,'');
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<style id="notificationStyles">${fs.readFileSync('css/notifications.css','utf8')}</style>
<body><header><button id="profile">Profile</button></header><output id="fixtureResult">RUNNING</output>
<script type="module">

${source('student-notifications')}
const auth={currentUser:{uid:'teacher'}},db={},watchTeacherNames=()=>()=>{},watchStudentName=()=>()=>{},
 mountSystemAnnouncements=({onUnread})=>{onUnread(1);return {dispose(){},refresh(){}}};
const collection=(_,name)=>name,doc=(_,name,id)=>({name,id}),where=(key,op,value)=>({key,op,value}),query=(name,...filters)=>({name,filters});
const classActivityStatuses=['published'],publishedAnnouncements=()=>[],readClassNotificationState=()=>({}),saveClassNotificationState=()=>{},classActivityNotifications=()=>({entries:[],state:{}}),dueSoonActivity=()=>false;
const listeners=new Set(),base={userId:'s',classId:'c'},room={id:'c',teacherId:'teacher',name:'Grade 5',status:'active'};
const data={classes:[room],classMembers:[{...base,status:'active',id:'member'}],classHelpRequests:[],classReviewReflections:[],classFeedback:[]};
function send(target,next,metadata={}){
 const docs=(data[target.name]||[]).filter(row=>(target.filters||[]).every(f=>f.op==='in'?f.value.includes(row[f.key]):row[f.key]===f.value)).map(row=>({id:row.id,data:()=>({...row}),exists:()=>true}));
 next(target.id?{...docs[0],metadata}:{docs,metadata,docChanges:()=>metadata.ack?[]:[{}]});
}
function onSnapshot(target,options,next){
 const item={target,next};listeners.add(item);
 queueMicrotask(()=>send(target,next));return ()=>listeners.delete(item);
}
const wait=()=>new Promise(resolve=>setTimeout(resolve,220));
async function update(name,meta){
 for(const {target,next} of listeners)if(target.name===name)send(target,next,meta);
 await wait();
}
const host=document.querySelector('header'),output=document.querySelector('output');
const check=(value,label)=>{if(!value)throw Error(label)};
function count(n){
 const label=host.querySelector('.student-notification-count').textContent;
 check(parseInt(label)===n,'Expected '+n+' got '+label+' '+host.textContent);
}
try{
 const stop=mountWorkspaceNotifications(host,()=>true,'teacher');
 await wait();count(1);
 host.querySelector('.student-notification-toggle').click();
 const feedback={...base,id:'f1',teacherId:'teacher',understanding:'needs-help',revision:1,responseRevision:1};
 data.classFeedback=[feedback];await update('classFeedback');count(2);
 check(host.querySelector('a[href*="feedbackRequest=f1"]'),'feedback destination');
 data.classHelpRequests=[{...base,id:'help',status:'open'}];await update('classHelpRequests');count(3);
 data.classReviewReflections=[{...base,id:'r',response:''}];await update('classReviewReflections');count(4);
 check(host.querySelector('a[href*="followup=explanation"]'),'reflection destination');
 data.classFeedback=[];await update('classFeedback',{hasPendingWrites:true});count(4);
 await update('classFeedback',{ack:true});count(3);
 data.classMembers=[];await update('classMembers');count(1);
 check(listeners.size===2,'old roster listeners');
 stop();check(!listeners.size,'teacher cleanup');
 data.classMembers=[{...base,status:'active',id:'member'}];
 auth.currentUser={uid:'s'};
 const dispose=mountWorkspaceNotifications(host,()=>true,'student',document.getElementById('profile'));
 await wait();count(1);
 data.classRecognition=[{...base,id:'award',seenAt:null}];await update('classRecognition');count(2);
 check(host.querySelector('a[href*="update=recognition"]'),'recognition destination');
 data.classRecognition=[];await update('classRecognition');count(1);
 data.classFeedback=[feedback];await update('classFeedback');count(2);
 feedback.readAt=true;await update('classFeedback');count(1);
 data.classHelpRequests=[{...base,status:'answered',assignmentId:'goal',id:'help'}];await update('classHelpRequests');count(2);
 data.classHelpRequests[0].understanding='needs-help';await update('classHelpRequests');count(1);
 dispose();check(!listeners.size,'student cleanup');
 output.textContent='PASS: teacher and student notifications '+innerWidth;
}catch(e){output.textContent='FAIL: '+e.message}
</script>`;
(async()=>{
 for(const width of [390,1280]){
  const file=path.join(out,width+'.html');fs.writeFileSync(file,html);
  const result=await runFixture(file,width);console.log(result);
  if(!result?.startsWith('PASS:'))process.exitCode=1;
 }
})().catch(e=>{console.error(e);process.exitCode=1});
