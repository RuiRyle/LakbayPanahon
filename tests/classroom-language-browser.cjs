const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {runFixture}=require('./student-missing-features-browser.cjs'),out=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-class-refinement-'));
const source=n=>fs.readFileSync('js/'+n,'utf8').replace(/import[\s\S]*?from\s+['"][^'"]+['"];/g,'').replace(/export /g,'');
const old=fs.readFileSync('tests/student-classroom-hub-design.cjs','utf8');const setup=old.slice(old.indexOf('const auth={'),old.indexOf('const results=[]')).replace(/\$\{source\('([^']+)'\)\}/g,(_,n)=>source(n));
async function main(){for(const width of [1440,768,390]){
 const original=fs.readFileSync('pages/my-class.html','utf8');let html=original.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
 const css=[...original.matchAll(/href=["']\.\.\/css\/([^"'?]+)(?:\?[^"']*)?["']/g)].map(m=>fs.readFileSync('css/'+m[1],'utf8').replace(/@import[^;]+;/g,'').replace(/url\(["']?(\.\.\/[^)'"\s]+)["']?\)/g,(_,p)=>'url("'+pathToFileURL(path.resolve('css',p)).href+'")')).join('\n');
 const script=`const setLanguage=(()=>{
${require("./student-interface-source.cjs")}
return applyStudentInterface;})();
const browserErrors=[];window.addEventListener('error',e=>browserErrors.push(e.message));window.addEventListener('unhandledrejection',e=>browserErrors.push(String(e.reason)));\n`+source('student-status.js')+'\n'+source('classroom-submission-policy.js')+'\n'+source('class-notification-state.js')+'\n'+source('classmate-appearance.js')+'\n'+setup+`
 function onSnapshot(){return ()=>{}}
 (async()=>{
 document.body.classList.add('authenticated');document.body.classList.remove('auth-checking');records.get('classes/class1').teacherName='Dela Cruz';records.get('classAnnouncements/news').title='Bring your curiosity';records.get('classFeedback/class1_student_m2').body='Revisit the trade clue and explain what it tells you.';
 records.get('classFeedback/class1_student_m2').updatedAt={toDate:()=>new Date('2026-11-05T08:00:00Z')};
 seed('classRecognition','class1_student_effort',{classId:'class1',teacherId:'t',userId:'student',badge:'effort',note:'Home',seenAt:null});
 seed('classMembers','student_class1',{userId:'student',classId:'class1',status:'active'});seed('classes','class2',{name:'Grade 5 - Rosal',teacherName:'Teacher Two',status:'active'});seed('classMembers','student_class2',{userId:'student',classId:'class2',status:'active'});seed('classes/class1/classmates','peer1',{displayName:'Ana'});
 await loadClasses();await new Promise(r=>setTimeout(r,700));
 const card=container.querySelector('.student-class-card:not([hidden])'),tabs=[...card.querySelectorAll('[role=tab]')],panels=[...card.querySelectorAll('[role=tabpanel]')],selector=container.querySelector('.student-class-select');
 const check=(ok,message)=>{if(!ok)throw Error(message)};const classTitle=card.querySelector('h2'),savedName=classTitle.textContent;
 classTitle.textContent='Home';
 setLanguage('fil');await new Promise(r=>setTimeout(r,60));
 check(classTitle.textContent==='Home'&&tabs[1].textContent.includes('Mga gawain'),'Class name or Filipino tabs');
 check(card.querySelector('.feedback-response').textContent.includes('Nakatulong ba ito sa iyo?')&&card.querySelector('[data-response="needs-help"]').textContent.includes('Kailangan ko pa ng tulong'),'Filipino feedback choices');
 check(card.querySelector('.recognition-award h4')?.textContent==='Matiyagang Manlalakbay'&&card.querySelector('.recognition-award blockquote').textContent==='Home','Filipino badge title and original note');
 check(document.title==='Aking Klase | LakbayPanahon','Class title');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Filipino classroom overflow');
 setLanguage('en');classTitle.textContent=savedName;
 check(tabs[1].textContent.includes('Activities'),'English tabs');

 setLanguage('fil');
 tabs[2].click();
 check(!panels[2].hidden&&panels[2].textContent.includes('Bring your curiosity'),'Announcement missing');
 const body=panels[2].querySelector('.class-announcement-body');
 body.textContent='Home';
 await new Promise(r=>setTimeout(r,60));
 check(body.textContent==='Home'&&panels[2].textContent.includes('Mga anunsiyo'),'Authored announcement changed');
 check(!browserErrors.length,browserErrors.join(', '));
 document.getElementById('fixtureResult').textContent='PASS: Classroom language, navigation, names, announcements and overflow at '+innerWidth;
 })().catch(e=>document.getElementById('fixtureResult').textContent='FAIL: '+e.message);
 `;
 html=html.replace('<head>','<head><base href="'+pathToFileURL(path.resolve('pages')).href+'/">').replace('</head>','<style>'+css+'</style></head>').replace('</body>','<output id="fixtureResult">RUNNING</output><script type="module">'+script+'</script></body>');
 const file=path.join(out,'class-'+width+'.html');fs.writeFileSync(file,html);const result=await runFixture(file,width);console.log(result);if(!result?.startsWith('PASS:'))process.exitCode=1;
 }console.log('Captures: '+out);}
main().catch(e=>{console.error(e);process.exitCode=1;});
