const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {runFixture}=require('./student-missing-features-browser.cjs'),out=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-class-refinement-'));
const source=n=>fs.readFileSync('js/'+n,'utf8').replace(/import[\s\S]*?from\s+['"][^'"]+['"];/g,'').replace(/export /g,'');
const old=fs.readFileSync('tests/student-classroom-hub-design.cjs','utf8');const setup=old.slice(old.indexOf('const auth={'),old.indexOf('const results=[]')).replace(/\$\{source\('([^']+)'\)\}/g,(_,n)=>source(n)).replace('ref.filters.every(f=>','ref.filters.filter(f=>f.op).every(f=>');
async function main(){for(const width of [1440,768,390]){
 const original=fs.readFileSync('pages/my-class.html','utf8');let html=original.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
 const css=[...original.matchAll(/href=["']\.\.\/css\/([^"'?]+)(?:\?[^"']*)?["']/g)].map(m=>fs.readFileSync('css/'+m[1],'utf8').replace(/@import[^;]+;/g,'').replace(/url\(["']?(\.\.\/[^)'"\s]+)["']?\)/g,(_,p)=>'url("'+pathToFileURL(path.resolve('css',p)).href+'")')).join('\n');
 const script=`const setLanguage=(()=>{
${require("./student-interface-source.cjs")}
return applyStudentInterface;})();
const browserErrors=[];window.addEventListener('error',e=>browserErrors.push(e.message));window.addEventListener('unhandledrejection',e=>browserErrors.push(String(e.reason)));\n`+source('student-status.js')+'\n'+source('classroom-submission-policy.js')+'\n'+source('class-notification-state.js')+'\n'+source('classmate-appearance.js')+'\n'+source('student-profile.js').match(/function renderAvatarPortrait[\s\S]*?\n}/)[0]+'\n'+setup+`
 const startAt=value=>({start:value}),endAt=value=>({end:value});
 const appConfirm=async()=>true;
 function onSnapshot(){return ()=>{}}
 (async()=>{
 document.body.classList.add('authenticated');document.body.classList.remove('auth-checking');records.get('classes/class1').teacherName='Dela Cruz';records.get('classAnnouncements/news').title='Bring your curiosity';records.get('classFeedback/class1_student_m2').body='Revisit the trade clue and explain what it tells you.';
 records.get('classFeedback/class1_student_m2').updatedAt={toDate:()=>new Date('2026-11-05T08:00:00Z')};
 await loadClasses();await tick();
 if(joinDrawer.hidden||!joinDrawer.open||!joinButton.textContent.includes('Check class')||!document.getElementById('classCodeHelp').textContent.includes('approves'))throw Error('Missing join instructions');
 if(document.documentElement.scrollWidth>innerWidth+1)throw Error('Join screen overflow');
 seed('classRecognition','class1_student_effort',{classId:'class1',teacherId:'t',userId:'student',badge:'effort',note:'Good thinking!',seenAt:null});
 seed('classMembers','student_class1',{userId:'student',classId:'class1',status:'active'});seed('classes','class2',{name:'Grade 5 - Rosal',teacherName:'Teacher Two',status:'active'});seed('classMembers','student_class2',{userId:'student',classId:'class2',status:'active'});
 records.get('classMembers/student_class1').joinedAt={toMillis:()=>1000};
 for(const id of ['a1','a2','a3'])records.get('classAssignments/'+id).publishedAt={toMillis:()=>2000};
 seed('studentQuizAttempts','retry',{userId:'student',chapterId:'c1',missionId:'m2',score:40,passed:false,completedAt:{toMillis:()=>4000},classroom:{classId:'class1',assignmentId:'a2',version:1,joinedAtKey:'ms:1000',assignedAt:2000,issuedAt:3000}});
 records.get('classAssignments/a2').dueAt={toDate:()=>new Date(5000),toMillis:()=>5000};
 const weekKey=leaderboardWeek().key;
 seed('classes/class1/classmates','ana',{displayName:'Ana',verifiedRankingKey:weekKey+20});
 seed('classes/class1/classmates','student',{displayName:'Home',verifiedRankingKey:weekKey+20});
 seed('studentLeaderboardScores','student',{week:weekKey,total:20});
 for(let i=0;i<12;i++)seed('classes/class1/classmates','peer'+i,{displayName:'Classmate '+i,verifiedRankingKey:weekKey+12-i});
 await loadClasses();await new Promise(r=>setTimeout(r,700));
 const card=container.querySelector('.student-class-card:not([hidden])'),tabs=[...card.querySelectorAll('[role=tab]')],panels=[...card.querySelectorAll('[role=tabpanel]')],selector=container.querySelector('.student-class-select');
 check(tabs.length===4,'Tabs changed');check(selector.options.length===2,'Selector lost classes');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Overview overflow');
 check(document.querySelector('.class-page-heading').getBoundingClientRect().height<285,'Header oversized');
 const shortcut=card.querySelector('.class-next-step button');
 check(shortcut&&card.querySelector('.class-next-step').textContent.includes('Discover early trade'),'No ready activity: '+card.querySelector('.class-next-step').textContent);
 check(card.querySelector('.class-latest-note').textContent.includes('Bring your curiosity'),'Latest notice missing');
 shortcut.click();check(document.activeElement?.dataset.assignmentId==='a2','Shortcut did not focus the recommended assignment');
 const retryRow=document.activeElement;
 check(retryRow.querySelector('.assignment-state').textContent==='Try again'&&retryRow.querySelector('.assignment-overdue')&&retryRow.querySelector('.assignment-best-score').textContent.includes('40%'),'Failed attempt and deadline not shown together');
 check(retryRow.querySelector('.assignment-primary-action').href.includes('activity=a2'),'Retry loses class context');
 check(card.querySelector('[data-assignment-id="a1"] .assignment-state').textContent==='Class quiz needed','Independent mission mistaken for a class submission');
 check(card.querySelector('[data-assignment-id="a3"] .assignment-state').textContent==='Earlier lessons needed','Locked assignment not explained');
 const choose=card.querySelector('.class-activity-filter select');
 retryRow.dataset.waiting='true';
 for(const filter of ['todo','waiting','all']){
  choose.value=filter;choose.dispatchEvent(new Event('change'));
  check(!retryRow.hidden,'Help request hid an outstanding assignment');
 }
 tabs[0].click();card.querySelector('.class-latest-note button').click();check(!panels[2].hidden,'Notice shortcut failed');
 tabs[1].click();check(!panels[1].hidden&&card.querySelectorAll('.class-assignment').length===3,'Activities failed');
 tabs[2].click();check(!panels[2].hidden&&card.querySelectorAll('.class-announcement').length===1,'Announcements failed');
 tabs[3].click();await tick();check(!panels[3].hidden&&panels[3].textContent.includes('Ana'),'Classmates failed');
 const board=panels[3],row=board.querySelector('.is-current-student');
 check(row?.dataset.rank==='1'&&row.querySelector('.leaderboard-tie'),'Shared rank not shown');
 check(board.scrollWidth<=board.clientWidth+1,'Leaderboard overflow');
 const scoreRight=row.querySelector('.classmate-mission-total').getBoundingClientRect().right;
 check(Math.abs(board.querySelector('.leaderboard-labels span:last-child').getBoundingClientRect().right-scoreRight)<2,'Mission column misaligned');
 board.querySelector('.classmates-pager button:last-child').click();
 check(document.activeElement===board.querySelector('.leaderboard-standings li')&&!board.querySelector('.is-current-student'),'Next page focus');
 board.querySelector('.leaderboard-summary button').click();
 check(document.activeElement===board.querySelector('.is-current-student'),'Find my row did not return to the right page');
 setLanguage('fil');await tick();
 check(board.querySelector('.leaderboard-description').textContent.includes('Isang beses'),'Filipino scoring guidance');
 check(board.querySelector('.is-current-student .leaderboard-name strong').textContent==='Home','Classmate name changed');
 check(board.scrollWidth<=board.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,'Filipino leaderboard overflow');
 setLanguage('en');await tick();
 selector.value='class2';selector.dispatchEvent(new Event('change'));check(card.hidden,'Switch failed');check(container.querySelector('.student-class-card:not([hidden]) .class-next-step').textContent.includes('No assignments yet'),'Empty class contains another class activity');selector.value='class1';selector.dispatchEvent(new Event('change'));tabs[0].click();
 const guidance=card.querySelector('.class-guidance-drawer');guidance.open=true;await tick();
 const award=card.querySelector('.recognition-award');
 check(award&&award.textContent.includes('Steady Explorer')&&award.textContent.includes('Good thinking!'),'recognition appears');
 let foundAward=false;
 card.dispatchEvent(new CustomEvent('class-open-update',{detail:{kind:'recognition',id:'class1_student_effort',onResolved:found=>foundAward=found}}));
 check(foundAward&&document.activeElement===award,'badge deep link');
 award.querySelector('button').click();await tick();
 check(records.get('classRecognition/class1_student_effort').seenAt&&!award.querySelector('button'),'seen badge retained');
 const message=card.querySelector('.class-feedback-message'),read=message.querySelector('button'),before=getComputedStyle(message).backgroundColor;
 check(message.textContent.includes('New feedback')&&message.textContent.includes('Updated'),'Feedback metadata missing');
 check(message.querySelector('a').href.includes('mission=m2'),'Revisit lesson route changed');read.click();await tick();
 check(records.get('classFeedback/class1_student_m2').readAt&&message.textContent.includes('Marked as read'),'Read acknowledgement failed');check(getComputedStyle(message).backgroundColor!==before,'Read feedback not visually distinct');
 const feedbackRecord=()=>records.get('classFeedback/class1_student_m2');
 const helpChoice=message.querySelector('[data-response="needs-help"]'),gotIt=message.querySelector('[data-response="understood"]');
 const readStamp=feedbackRecord().readAt;
 helpChoice.click();helpChoice.click();await tick();
 check(feedbackRecord().understanding==='needs-help'&&feedbackRecord().responseRevision===feedbackRecord().revision&&helpChoice.getAttribute('aria-pressed')==='true','Help response missing');
 gotIt.click();await tick();
 check(feedbackRecord().understanding==='understood'&&feedbackRecord().readAt===readStamp,'Response change lost read receipt');
 feedbackRecord().revision++;
 helpChoice.click();await tick();
 check(message.textContent.includes('Reload feedback')&&feedbackRecord().understanding==='understood','Stale response accepted');
 joinDrawer.open=true;code.value='BAD';joinForm.requestSubmit();await tick();check(joinStatus.textContent,'Validation missing');
 seed('classes','class3',{name:'History Research Group',status:'active',teacherName:'Teacher Three'});seed('classJoinCodes','JOIN1234ABCD',{classId:'class3',status:'active'});code.value='JOIN1234ABCD';joinForm.requestSubmit();await new Promise(r=>setTimeout(r,300));
 check(!records.has('classMembers/student_class3')&&joinStatus.textContent.includes('only one class'),'Membership guard: '+joinStatus.textContent);
 const finalSelect=container.querySelector('.student-class-select');finalSelect.value='class1';finalSelect.dispatchEvent(new Event('change'));
 const current=container.querySelector('.student-class-card:not([hidden])');current.querySelectorAll('[role=tab]')[0].click();current.querySelector('.class-guidance-drawer').open=true;joinDrawer.open=true;
 await new Promise(r=>setTimeout(r,300));check(!browserErrors.length,'Runtime errors: '+browserErrors.join('; '));check(document.documentElement.scrollWidth<=innerWidth+1,'Expanded page overflow');scrollTo(0,0);
 document.getElementById('fixtureResult').textContent='PASS: My Class '+innerWidth+'px, four tabs, switching, metadata, read styling, revisit, join validation, one-class guard, overflow, runtime errors';
 })().catch(e=>document.getElementById('fixtureResult').textContent='FAIL: '+e.message);
 `;
 html=html.replace('<head>','<head><base href="'+pathToFileURL(path.resolve('pages')).href+'/">').replace('</head>','<style>'+css+'</style></head>').replace('</body>','<output id="fixtureResult">RUNNING</output><script type="module">'+script+'</script></body>');
 for(const detail of [false,true]){const file=path.join(out,'class-'+width+(detail?'-feedback':'')+'.html');fs.writeFileSync(file,detail?html.replace('scrollTo(0,0);',"scrollTo(0,document.querySelector('.student-class-card:not([hidden]) .class-guidance-drawer').getBoundingClientRect().top+scrollY-90);"):html);const result=await runFixture(file,width);console.log(result);if(!result?.startsWith('PASS:'))process.exitCode=1;}
 }console.log('Captures: '+out);}
main().catch(e=>{console.error(e);process.exitCode=1;});
