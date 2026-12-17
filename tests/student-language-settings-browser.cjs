const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {runFixture}=require('./student-missing-features-browser.cjs');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-language-settings-'));
const read=name=>fs.readFileSync('js/'+name+'.js','utf8').trimStart();
const inline=name=>read(name).replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
const guard=read('auth-guard');
const session=guard.slice(guard.indexOf('let verifiedStudent ='),guard.indexOf('function lockProtectedPage()'))
 .replace('export function','function').replace("import('./student-interface.js')","Promise.resolve({applyStudentInterface:fixtureInterface})");
let html=fs.readFileSync('pages/settings.html','utf8');
const css=[...html.matchAll(/href="\.\.\/css\/([^"?]+)(?:\?[^"]*)?"/g)].map(m=>fs.readFileSync('css/'+m[1],'utf8').replace(/@import[^;]+;/g,'')).join('\n');
html=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
const script=`
${require('./student-interface-source.cjs')}
const fixtureInterface=applyStudentInterface;
${session}
const auth={currentUser:{uid:'first'}},db={},doc=(_,collection,uid)=>collection+'/'+uid;
let writes=[],fail=true,release;
const runTransaction=async(_,save)=>{
 if(fail)throw Error('offline');
 await new Promise(resolve=>release=resolve);
 await save({update:(ref,patch)=>writes.push([ref,patch])});
};
{
${inline('student-language-core')}
${inline('student-language')}
${inline('student-language-settings')}
}
const output=document.getElementById('fixtureResult');
const check=(value,label)=>{if(!value)throw Error(label)};
const tick=()=>new Promise(r=>setTimeout(r,60));
const login=(uid,preferredLanguage)=>{
 auth.currentUser={uid};
 setVerifiedStudent({user:auth.currentUser,profile:{role:'student',status:'active',preferredLanguage}});
};
(async()=>{
 document.body.classList.remove('auth-checking');document.body.classList.add('authenticated');
 const form=document.querySelector('#languageForm'),button=form.querySelector('button'),status=document.querySelector('#languageStatus');
 const choose=code=>form.querySelector('input[value="'+code+'"]').click();
 const language=()=>document.documentElement.lang;
 login('first','en');choose('fil');
 check(language()==='en'&&!button.disabled,'Selection took effect before save');
 button.click();await tick();
 check(language()==='en'&&status.dataset.state==='error'&&!button.disabled&&form.elements.language.value==='fil','Failed save lost selection');
 fail=false;button.click();form.requestSubmit();
 check(button.disabled&&form.getAttribute('aria-busy')==='true','Double submit guard');
 release();await tick();
 check(writes.length===1&&writes[0][0]==='users/first'&&writes[0][1].preferredLanguage==='fil','Incorrect profile write');
 check(language()==='fil'&&status.dataset.state==='saved'&&document.title.startsWith('Mga Setting'),'Saved preference not applied');
 check(document.querySelector('#downloadLearningData').textContent.trim()==='I-download ang datos ko','Page did not switch');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Filipino overflow');
 login('first','fil');await tick();
 check(form.elements.language.value==='fil'&&button.disabled,'Reload lost preference');
 choose('en');button.click();release();await tick();
 check(language()==='en'&&button.disabled&&document.title.startsWith('Settings'),'English restore failed');
 choose('fil');button.click();login('second','en');release();await tick();
 check(language()==='en'&&writes.length===2&&form.elements.language.value==='en','Previous account leaked');
 login('second','fil');await tick();
 document.querySelector('#language-settings').scrollIntoView({block:'center'});
 output.textContent='PASS: save, offline retry, duplicate submit, restore and account change at '+innerWidth;
})().catch(error=>output.textContent='FAIL: '+error.message);
`;
html=html.replace('<head>','<head><base href="'+pathToFileURL(path.resolve('pages')).href+'/">').replace('</head>',()=>'<style>'+css+'</style></head>').replace('</body>',()=>'<output id="fixtureResult">RUNNING</output><script type="module">'+script+'</script></body>');
(async()=>{
 console.log(out);
 for(const width of [360,768,1440]){
  const file=path.join(out,width+'.html');fs.writeFileSync(file,html);
  const result=await runFixture(file,width);console.log(result);
  if(!result?.startsWith('PASS:'))process.exitCode=1;
 }
})().catch(e=>{console.error(e);process.exitCode=1});
