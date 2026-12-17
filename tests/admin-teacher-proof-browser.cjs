const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'lp-proof-review-'));
const strip=f=>read(f).replace(/^import .*$/gm,'').replace(/export /g,'');
const workspace=read('js/admin-workspace.js');
const dossier=workspace.slice(workspace.indexOf('function mountReviewDossier'),workspace.indexOf('function revealAdminAccessForm'));
const css=[...read('pages/admin-applications.html').matchAll(/href="[.][.]\/(css\/[^?"]+[.]css)/g)].map(m=>read(m[1])).join('\n');
async function exercise(){
 const host=document.querySelector('.qualification-review');
 const profile={id:'t1',email:'teacher@example.org',firstName:'Ana',lastName:'Reyes',status:'pending'};
 const now={toDate:()=>new Date(),toMillis:()=>Date.now()};
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 async function render(changes={}){
  const data={applicantType:'general_teacher',email:profile.email,emailVerified:true,legalName:'Ana Reyes',status:'submitted',revision:1,evidenceRevision:1,evidenceName:'Teacher-document.pdf',evidenceUploadedAt:now,updatedAt:now,...changes};
  await mountTeacherReview(host,profile,()=>{},{exists:()=>true,data:()=>data});
  const history=document.createElement('section');history.className='qualification-history-panel';
  host.querySelector('.qualification-information-side').append(history);
  mountReviewDossier(host);
 }
 {
  await render();
  check(host.querySelector('.review-proof-guide').textContent.includes('Independent educators'),'independent proof guidance');
  check(!host.querySelector('button[data-decision=approved]').disabled,'valid proof blocked');
  host.querySelector('button[data-decision=approved]').click();
  const form=host.querySelector('.qualification-review-form');
  check(!form.elements.affiliation.closest('label').hidden,'teaching role check hidden');
  form.elements.identity.checked=true;
  form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  check(host.querySelector('.qualification-form-feedback').textContent.includes('teaching role')&&!form.elements.affiliation.checked,'identity alone must not verify teaching');
  host.querySelector('button[data-decision=needs_changes]').click();
  check(host.querySelector('.qualification-decision-effect').textContent.includes('one PDF'),'revision guidance');
 }
 for(const changes of [{evidenceRevision:0},{evidenceUploadedAt:{toMillis:()=>1}}]){
  await render(changes);
  check(!host.querySelector('.qualification-document-row')&&host.querySelector('button[data-decision=approved]').disabled,'missing proof approval');
 }
 await render({status:'approved',evidenceRevision:0});
 check(host.querySelector('.review-proof').textContent.includes('Review closed')&&!host.querySelector('.qualification-document-row'),'closed review');
 await render({evidenceName:'Workshop-program-for-Philippine-history-instructors-2026.pdf'});
 const panel=host.querySelector('.qualification-documents-panel');
 check(panel.scrollWidth<=panel.clientWidth+1 && panel.clientWidth>0,'proof overflow');
 panel.scrollIntoView({behavior:'instant',block:'center'});
}
const script=`
const auth={currentUser:{uid:'admin'}},readTeacherEvidence=async()=>{},text=(tag,value,parent)=>{const n=document.createElement(tag);n.textContent=value;parent?.append(n);return n};
${strip('js/teacher-application-policy.js')}
${strip('js/teacher-review-panel.js')}
${dossier}
(${exercise})().then(()=>parent.postMessage('PASS','*')).catch(e=>parent.postMessage('FAIL '+e.stack,'*'));`;
const file=path.join(temp,'index.html');
fs.writeFileSync(file,`<!doctype html><base href="${pathToFileURL(root+'/pages/').href}"><style>${css}</style><body class="lakbay-theme teacher-workspace admin-workspace" data-admin-view="applications" data-admin-page="applications"><output hidden>WAIT</output><main id="admin-main" style="width:100%;max-width:1100px;margin:auto;padding:10px"><select id="adminApplicationStage" hidden></select><section id="adminAccountDetail" class="teacher-panel"><div id="teacherQualificationReview"><section class="qualification-review"></section></div></section></main><script type="module">${script}</script>`);
for(const width of [1100,390]){
 const shell=path.join(temp,'shell.html');
 fs.writeFileSync(shell,'<body style="margin:0"><output hidden>WAIT</output><iframe style="border:0;width:'+width+'px;height:940px" src="index.html"></iframe><script>onmessage=e=>document.querySelector("output").textContent=e.data</script>');
 const r=spawnSync(process.env.CHROME_BIN||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--hide-scrollbars','--window-size='+width+',940','--user-data-dir='+path.join(temp,'chrome'),'--screenshot='+path.join(temp,width+'.png'),'--dump-dom','--virtual-time-budget=4000',pathToFileURL(shell).href],{encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:8e6});
 const result=r.stdout?.match(/<output[^>]*>([^<]+)/)?.[1];console.log(width,result,temp);if(result!=='PASS')process.exitCode=1;
}
