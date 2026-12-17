const fs=require('fs'),os=require('os'),path=require('path');
const {runFixture}=require('./student-missing-features-browser.cjs');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'lp-feedback-'));
const workspace=fs.readFileSync('js/teacher-workspace.js','utf8');
const css=['teacher-workspace','class-feedback'].map(name=>fs.readFileSync('css/'+name+'.css','utf8').replace(/@import[^;]+;/g,'')).join('\n');
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style>
<body class="classroom-home-page lakbay-theme" data-role="teacher"><main id="teacher-main"></main>
<output id="fixtureResult">RUNNING</output><script type="module">
${workspace.slice(workspace.indexOf('function feedbackAnswer('),workspace.indexOf('function renderTeacherFeedback('))}
${workspace.slice(workspace.indexOf('async function openAssignmentFeedback('),workspace.indexOf('let assignmentProgressFeed;'))}
const $=id=>document.getElementById(id),host=$('teacher-main'),output=$('fixtureResult');
const selected='c',epoch=1,auth={currentUser:{}},busy=false,detail={classroom:{status:'active',name:'History'}},formBaselines=new Map();
const node=(tag,text,parent,css)=>{const el=document.createElement(tag);el.textContent=text;el.className=css||'';parent.append(el);return el};
const button=(text,parent,fn)=>{const el=node('button',text,parent);el.type='button';el.onclick=fn;return el};
const missions=[{id:'m',title:'Trade'}],date=()=> 'Today',rememberEdits=()=>{},message=()=>{},operationError=e=>e.message;
let row={id:'f1',userId:'s',missionId:'m',body:'Read the clue',understanding:'needs-help',revision:1,responseRevision:1,understandingAt:{toMillis:()=>1}};
const loadFeedbackRequests=async()=>({rows:row?[row]:[]}),loadTeacherFeedback=async()=>[row],loadTeacherRosterNames=async()=>[{userId:'s',name:'Ana'}];
const sendTeacherFeedback=async(c,u,m,body,revision,answer)=>{
 if(c!=='c'||u!=='s'||m!=='m'||revision!==1||answer!=='needs-help'||body!=='Another clue')throw Error('Invalid follow-up');
 row=null;
};
const tick=()=>new Promise(r=>setTimeout(r,80));
try{
 const names=new Map();
 renderFeedbackRequests(host,'c',()=>true,id=>names.get(id),names);
 host.querySelector('details').dispatchEvent(new CustomEvent('feedback:target',{detail:'f1'}));await tick();
 if(!host.querySelector('details').open||document.activeElement?.dataset.feedbackRequest!=='f1')throw Error('Feedback alert target missing');
 if(!host.textContent.includes('Ana')||!host.textContent.includes('Still needs help'))throw Error('Missing student response');
 if(document.documentElement.scrollWidth>innerWidth+1)throw Error('Overflow');
 host.querySelector('article button').click();await tick();
 const form=$('assignmentFeedbackForm');
 if(form.body.value!=='Read the clue')throw Error('Previous guidance missing');
 form.body.value='Another clue';form.requestSubmit();await tick();
 if(row||host.querySelector('article')||!host.textContent.includes('No students'))throw Error('Follow-up did not clear');
 output.textContent='PASS: Teacher feedback follow-up '+innerWidth;
}catch(e){output.textContent='FAIL: '+e.message}
</script>`;
(async()=>{
 for(const width of [390,768,1440]){
  const file=path.join(out,width+'.html');fs.writeFileSync(file,html);
  const result=await runFixture(file,width);console.log(result);
  if(!result?.startsWith('PASS:'))process.exitCode=1;
 }
})().catch(e=>{console.error(e);process.exitCode=1});
