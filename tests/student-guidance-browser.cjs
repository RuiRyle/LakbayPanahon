const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {runFixture}=require('./student-missing-features-browser.cjs');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-guidance-'));
const names=fs.readFileSync('js/student-names.js','utf8').trimStart().replace(/^import .*$/gm,'').replace(/export /g,'');
async function main(){
 for(const page of ['my-profile','student-shell']){
  let html=fs.readFileSync('pages/'+page+'.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
  // Avoid waiting for external fonts in the offline browser fixture.
  const css=[...html.matchAll(/href="\.\.\/css\/([^"?]+)(?:\?[^"]*)?"/g)].map(m=>fs.readFileSync('css/'+m[1],'utf8').replace(/@import[^;]+;/g,'')).join('\n');
  html=html.replace(/<link\b[^>]*>/gi,'').replace('</head>',()=>'<style>'+css+'</style></head>');
  const script=`
  ${require('./student-interface-source.cjs')}
  ${names}
  const result=document.getElementById('fixtureResult');
  const check=(value,label)=>{if(!value)throw Error(label)};
  const tick=()=>new Promise(r=>setTimeout(r,100));
  (async()=>{
    document.body.classList.remove('auth-checking');document.body.classList.add('authenticated');
    document.body.dataset.role='student';
    const byId=id=>document.getElementById(id);
    if(byId('studentJoinScreen')){
        byId('shellLoading').hidden=true;
        byId('studentJoinScreen').hidden=false;
        applyStudentInterface('fil');
        byId('studentJoinStatus').textContent='Could not join right now. Check your connection and try again.';
        await tick();
        check(byId('studentJoinStatus').textContent.includes('Suriin ang internet'),'Join error');
        check(byId('studentJoinTitle').textContent==='Sumali sa klase mo','Join title');
        applyStudentInterface('en');
        check(byId('studentJoinTitle').textContent==='Join Your Class','English join title');
    }else{
        byId('profilePageName').textContent='Home';
        applyStudentInterface('fil');
        check(byId('profilePageName').textContent==='Home','Name changed');
        check(byId('profileFixName').textContent==='Iwasto ang pangalan ko','Name action');
        openNameForm({firstName:'Ana',lastName:'Reyes'}, {id:'c1'},()=>true,()=>{});
        await tick();
        const reason=document.querySelector('.name-fix-dialog textarea');
        reason.value='Home';
        check(reason.placeholder.startsWith('May kulang'),'Localized placeholder');
        check(document.querySelector('#nameFixHeading').textContent==='Iwasto ang pangalan ko','Name modal');
        applyStudentInterface('en');
        check(reason.value==='Home'&&byId('profileFixName').textContent==='Fix my name','English restore with draft');
    }
    result.textContent='PASS: ${page} language at '+innerWidth;
  })().catch(e=>result.textContent='FAIL: '+e.message);
  `;
  html=html.replace('<head>','<head><base href="'+pathToFileURL(path.resolve('pages')).href+'/">').replace('</body>',()=>'<output id="fixtureResult">RUNNING</output><script type="module">'+script+'</script></body>');
  const file=path.join(out,page+'.html');fs.writeFileSync(file,html);
  for(const width of [390,1440]){
   const result=await runFixture(file,width);console.log(result);if(!result?.startsWith('PASS:'))process.exitCode=1;
  }
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});

