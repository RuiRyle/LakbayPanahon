const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-register-'));
let html=fs.readFileSync(path.join(root,'pages/register.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
const style=fs.readFileSync(path.join(root,'css/auth.css'),'utf8');
const source=fs.readFileSync(path.join(root,'js/student-username-signup.js'),'utf8')
 .replace(/^import .*$/gm,'').replace("import('./student-access-client.js')","Promise.resolve({studentAccessRequest:register})")
 .replace("window.location.replace(", "redirect(");
const script=`
const studentAccessConfiguration=async()=>({selfSignup:true,guardianMail:true}),studentTabStorage=sessionStorage;
const calls=[];let destination,release;
const redirect=url=>destination=url;
async function register(body){calls.push(body);if(calls.length===1){await new Promise(resolve=>release=resolve);throw Error('offline');}}
${source}
const check=(ok,msg)=>{if(!ok)throw Error(msg)},tick=()=>new Promise(r=>setTimeout(r,50));
(async()=>{
 await tick();
 const byId=id=>document.getElementById(id),form=byId('studentRegisterForm');
 const input=(id,v)=>{const el=byId(id);el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));};
 form.closest('[hidden]')?.removeAttribute('hidden');
 for(const [id,value] of Object.entries({firstName:'Ana',lastName:'Cruz',studentSignupUsername:'anaExplorer',studentPassword:'Password123!',studentConfirmPassword:'wrongPassword'}))input(id,value);
 byId('studentTerms').checked=true;
 const question=byId('studentRecoveryQuestion');question.selectedIndex=1;question.dispatchEvent(new Event('change'));
 input('studentRecoveryAnswer','Blue moon');input('studentConfirmRecoveryAnswer','Different');
 check(!form.checkValidity(),'Mismatched answers allowed');
 input('studentConfirmRecoveryAnswer','Blue moon');
 check(form.checkValidity(),'Invalid fields: '+[...form.querySelectorAll(':invalid')].map(n=>n.id));
 form.requestSubmit();await tick();check(!calls.length,'Mismatched passwords sent');
 input('studentConfirmPassword','Password123!');
 form.requestSubmit();form.requestSubmit();await tick();
 check(calls.length===1,'Duplicate signup or no submission');
 check(calls[0].answer==='Blue moon'&&!calls[0].guardianEmail,'Wrong recovery method');
 release();await tick();form.requestSubmit();await tick();
 check(calls.length===2&&calls[0].registrationKey===calls[1].registrationKey,'Retry identity changed');
 check(destination==='login.html?reason=student-account-created','Missing login redirect');
 check(!byId('studentRecoveryAnswer').value&&!byId('studentPassword').value,'Private fields retained');
 byId('result').textContent='PASS: username signup, password and recovery checks, duplicate prevention, retry, cleanup and login redirect';
})().catch(error=>document.getElementById('result').textContent='FAIL: '+error.message);
`;
html=html.replace('</head>','<style>'+style+'</style></head>').replace('</body>','<output id="result">RUNNING</output><script type="module">'+script+'</script></body>');
const file=path.join(temp,'register.html');fs.writeFileSync(file,html);
const result=spawnSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--window-size=390,844','--user-data-dir='+path.join(temp,'browser'),'--dump-dom','--virtual-time-budget=3000','file:///'+file.replaceAll('\\','/')],{encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024,windowsHide:true});
if(result.error)throw result.error;const match=result.stdout.match(/<output id="result">([^<]+)<\/output>/);console.log(match?.[1]||'FAIL: no browser result');process.exitCode=match?.[1].startsWith('PASS:')?0:1;
