const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {runFixture}=require('./student-missing-features-browser.cjs');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-fil-'));
const original=fs.readFileSync('pages/student-dashboard.html','utf8');
const source=require('./student-interface-source.cjs');
const guard=fs.readFileSync('js/auth-guard.js','utf8');
const session=guard.slice(guard.indexOf('let verifiedStudent ='),guard.indexOf('function lockProtectedPage()'))
    .replace('export function','function')
    .replace("import('./student-interface.js')","Promise.resolve({applyStudentInterface:window.applyTestLanguage})");
const css=[...original.matchAll(/href=["']\.\.\/css\/([^"'?]+)(?:\?[^"']+)?["']/g)].map(m=>fs.readFileSync('css/'+m[1],'utf8').replace(/@import[^;]+;/g,'')).join('\n');
let html=original.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
const script=`
${source}
window.applyTestLanguage=applyStudentInterface;
${session}
const result=document.getElementById('fixtureResult');
const check=(v,m)=>{if(!v)throw Error(m)};
const wait=()=>new Promise(resolve=>setTimeout(resolve,75));
(async()=>{
 document.body.classList.remove('auth-checking');
 document.body.classList.add('authenticated');
 const name=document.querySelector('#studentFirstName');
 name.textContent='Home';
 const lesson=document.querySelector('.journey-details');
 lesson.innerHTML='<span class="journey-status">Mission 1 of 4</span><h3>The Philippines as an Archipelago</h3><a class="journey-action-button" href="story.html">Start My First Mission</a>';
 const button=lesson.querySelector('a');
 const login=uid=>setVerifiedStudent({user:{uid},profile:{preferredLanguage:'fil'}});
 const save=(uid,language)=>document.dispatchEvent(new CustomEvent('lakbay:language-saved',{detail:{uid,language}}));
 login('first');
 setVerifiedStudent(null);
 await wait();
 check(button.textContent==='Start My First Mission','A stale sign-in changed the interface');
 login('second');
 await wait();
 save('first','en');
 await wait();
 check(button.textContent==='Simulan ang Unang Misyon','Other account changed language');
 const box=document.createElement('div');
 box.className='student-notifications';
 box.hidden=true;
 box.innerHTML='<button aria-label="Notifications, 3 new">Notifications</button><ul class="student-notification-list"><li><strong>New activity assigned</strong><span class="student-notification-detail">Home</span></li></ul>';
 document.body.append(box);
 const reader=document.createElement('dialog');
 reader.className='notice-reader';
 reader.innerHTML='<div class="reader-content"><h2>Settings</h2><p>Home</p></div><footer><button>Got it</button></footer>';
 document.body.append(reader);
 const xp=document.getElementById('nextLevelText');
 xp.textContent='75 XP until Level 2';
 await wait();
 check(xp.textContent==='75 XP pa bago ang Antas 2','Dynamic XP');
 check(name.textContent==='Home','Student name');
 check(button.textContent==='Simulan ang Unang Misyon'&&button.getAttribute('href')==='story.html','Mission action');
 check(box.querySelector('strong').textContent==='May bagong gawain'&&box.querySelector('span').textContent==='Home','Activity notification');
 check(box.querySelector('button').getAttribute('aria-label')==='Mga abiso, 3 bago','Accessible notification count');
 check(reader.querySelector('h2').textContent==='Settings'&&reader.querySelector('p').textContent==='Home'&&reader.querySelector('button').textContent==='Naintindihan ko','Announcement');
 check(document.querySelector('.sidebar').textContent.includes('Aking Klase'),'Navigation');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Page overflow');
 save('second','en');
 await wait();
 check(button.textContent==='Start My First Mission'&&xp.textContent==='75 XP until Level 2','Restore English');
 document.body.dataset.role='teacher';applyStudentInterface('fil');
 check(button.textContent==='Start My First Mission','Teacher affected');
 document.body.dataset.role='student';save('second','fil');
 await wait();
 result.textContent='PASS: Filipino home, navigation, notifications, English restore at '+innerWidth;
})().catch(e=>result.textContent='FAIL: '+e.message);
`;
html=html.replace('<head>','<head><base href="'+pathToFileURL(path.resolve('pages')).href+'/">').replace('</head>',()=>'<style>'+css+'</style></head>').replace('</body>',()=>'<output id="fixtureResult">RUNNING</output><script type="module">'+script+'</script></body>');
(async()=>{console.log(out);for(const width of [390,768,1440]){
 const file=path.join(out,'home-'+width+'.html');fs.writeFileSync(file,html);
 const result=await runFixture(file,width);console.log(result);if(!result?.startsWith('PASS:'))process.exitCode=1;
}})().catch(e=>{console.error(e);process.exitCode=1});
