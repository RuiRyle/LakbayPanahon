const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'student-recovery-'));
const src=fs.readFileSync('js/student-self-recovery.js','utf8').replace(/^import .*$/m,'').replace("await import('./student-access-client.js')","window");
const test=`
const studentAccessConfiguration=async()=>({selfSignup:true});
(async()=>{
await initializeSelfRecovery('question');
const f=document.querySelector('#studentAccessForm'),u=f.elements.username;
const send=async()=>{f.requestSubmit();await new Promise(r=>setTimeout(r,30))};
const check=(v,msg)=>{if(!v) throw Error(msg)};
window.studentAccessRequest=async()=>{throw Object.assign(Error(),{code:'functions/permission-denied'})};
u.value='unknown_student';await send();
check(f.dataset.recoveryStep==='1'&&document.activeElement===u&&f.elements.code.disabled&&studentAccessStatus.textContent.includes('username'),'Unknown username proceeded or lacked guidance');
window.studentAccessRequest=async()=>{u.value='different_student';return {question:'food'}};
u.value='student_test';await send();
check(f.dataset.recoveryStep==='1'&&studentAccessStatus.textContent.includes('changed'),'Stale response accepted');
window.studentAccessRequest=async()=>({question:'food'});
u.value='student_test';await send();
check(f.dataset.recoveryStep==='2'&&!f.elements.code.disabled&&studentRecoveryPrompt.textContent.trim(),'Valid username blocked');
document.getElementById('result').textContent='PASS: unknown, changed and valid username flows';
})().catch(e=>document.getElementById('result').textContent='FAIL: '+e.stack);
`;
const html=fs.readFileSync('pages/student-access.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'').replace('</body>','<output id="result">RUNNING</output><script type="module">'+src+test+'</script></body>');
const file=path.join(temp,'student-access.html');fs.writeFileSync(file,html);
const result=spawnSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+path.join(temp,'browser'),'--dump-dom','--virtual-time-budget=15000','file:///'+file.replaceAll('\\','/')+'?mode=question'],{encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024,windowsHide:true});
if(result.error)throw result.error;const match=result.stdout.match(/<output id="result">([^<]+)<\/output>/);console.log(match?.[1]||'FAIL: browser returned no result');process.exitCode=match?.[1].startsWith('PASS:')?0:1;
