const fs=require('fs'),os=require('os'),path=require('path');
const {runFixture}=require('./student-missing-features-browser.cjs');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'lp-assignment-status-'));
const workspace=fs.readFileSync('js/teacher-workspace.js','utf8');
const renderer=workspace.slice(workspace.indexOf('function renderPublishedProgressStudent('),workspace.indexOf('function renderNoticeboardPost('));
const policy=fs.readFileSync('js/teacher-class-policy.js','utf8').replace(/^export /gm,'');
const css=fs.readFileSync('css/teacher-workspace.css','utf8').replace(/@import[^;]+;/g,'');
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style>
<body class="classroom-home-page lakbay-theme" data-role="teacher"><main id="assignmentList"><ul class="published-progress-list"></ul></main>
<output id="fixtureResult">RUNNING</output><script type="module">
${policy}
${renderer}
const node=(tag,value,parent,cls)=>{const el=document.createElement(tag);el.className=cls||'';el.textContent=value;parent.append(el);return el};
const output=document.querySelector('output'),list=document.querySelector('ul');
try {
 for(const [readiness,evidence,expected] of [['locked',{},'Earlier lessons needed'],['complete',{},'Personal mission finished'],['ready',{attempted:true,bestScore:40},'review suggested'],['complete',{completed:true,bestScore:90},'Passed'],['unknown',null,'Unavailable']]){
  const item={status:'published'};
  const result=assignmentLifecycle(item,evidence,readiness);
  const details=renderPublishedProgressStudent(list,{userId:'id',name:'Student',record:evidence,submission:evidence?.bestScore?'submitted':'not-submitted',values:['Student',result.teacher,'','No due date'],category:result.category},item,['Student','Submission','Score','Due']);
  details.open=true;
  if(!details.parentNode.querySelector('.published-student-status').textContent.includes(expected))throw Error(expected);
 }
 if(document.documentElement.scrollWidth>innerWidth+1)throw Error('Overflow');
 output.textContent='PASS: Teacher assignment statuses '+innerWidth;
}catch(e){output.textContent='FAIL: '+e.message}
</script>`;
(async()=>{
 for(const width of [390,768,1440]){
  const file=path.join(out,width+'.html');fs.writeFileSync(file,html);
  const result=await runFixture(file,width);console.log(result);
  if(!result?.startsWith('PASS:'))process.exitCode=1;
 }
})().catch(e=>{console.error(e);process.exitCode=1});
