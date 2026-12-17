const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-chapter-'));
const {fixtureSource}=require('./fixtures/assessment-api-browser.cjs');
const rawSource=name=>fs.readFileSync(path.join(root,'js',name),'utf8').replace(/import[\s\S]*?from\s+['"][^'"]+['"];/g,'').replace(/export /g,'');
const source=name=>fixtureSource(name,rawSource(name),'records');
let html=fs.readFileSync(path.join(root,'pages/chapter-challenge.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
html=html.replace('</head>','<style>'+fs.readFileSync(path.join(root,'css/learning-view.css'),'utf8')+'</style></head>');
const width=Number(process.argv.find(arg=>arg.startsWith('--width='))?.split('=')[1]);
if(width){
 const links=fs.readFileSync(path.join(root,'pages/chapter-challenge.html'),'utf8').match(/<link\b[^>]*>/gi);
 const css=links.map(link=>link.match(/href="\.\.\/(css\/[a-z-]+\.css)/)?.[1]).filter(Boolean)
    .map(file=>fs.readFileSync(path.join(root,file),'utf8')).join('\n');
 html=html.replace('</head>',()=>'<style>'+css+'</style></head>');
}
const adaptiveText=require('../functions/chapter-reading').chapterReading("The legend says blue means water. Blue separates Manila's island and Cebu City's island. What can you conclude?");
const script=`
const setLanguage=(()=>{
${require('./student-interface-source.cjs')}
return applyStudentInterface;})();
${require('./fixtures/learning-header.cjs')}

globalThis.fixtureSecureChapter=${process.argv.includes('--secured')};
const appConfirm=async message=>window.confirm(message),appAlert=async message=>window.alert(message);
const auth={currentUser:{uid:'test'}},db={},records=new Map();
records.set('users/test',{role:'student',status:'active',xp:50,level:1});records.set('learningSettings/progression',{xpPerLevel:100,version:1});
records.set('chapters/c1',{id:'c1',status:'active',title:'Test Chapter'});records.set('missions/m1',{id:'m1',chapterId:'c1',status:'active'});records.set('studentProgress/test_m1',{userId:'test',missionId:'m1',chapterId:'c1',completed:true});
records.set('chapterChallenges/final',{id:'final',chapterId:'c1',status:'active',title:'Test Challenge',passingScore:75});records.set('badges/b1',{id:'b1',chapterId:'c1',status:'active',name:'Test Badge',description:'Chapter completed',icon:'X'});
const fixtureQuestions=[
 {id:'q1',gameType:'multipleChoice',question:'Choose an answer',optionA:'Correct',optionB:'Other',optionC:'Other',optionD:'Other',correctAnswer:'A'},
 {id:'q2',gameType:'historicalDecision',question:'Choose a decision',optionA:'Other',optionB:'Correct',optionC:'Other',optionD:'Other',correctAnswer:'B'},
 {id:'q3',gameType:'matching',question:'Match both items',matchingPairs:[{left:'First',right:'One'},{left:'Second',right:'Two'}]},
 {id:'q4',gameType:'tradeSimulation',question:'Offer three goods',startingQuantity:8,requiredQuantity:3,rewardQuantity:1,tradeGood:'crops',rewardGood:'pot'}
];
fixtureQuestions.forEach((q,index)=>records.set('chapterChallengeQuestions/'+q.id,{...q,challengeId:'final',status:'active',order:index+1,explanation:'Review this concept'}));
const collection=(_,name)=>({name}),doc=(_,name,id)=>name+'/'+id,where=(field,op,value)=>({field,value}),query=(ref,...filters)=>({...ref,filters});
let fixtureLoadGate=null,fixtureSaveGate=null,fixtureAuthListener,fixtureSaveFailure=false,fixtureWrites=0,fixtureLoadFailure=false;
const getDoc=async key=>{if(fixtureLoadFailure)throw Error("Offline");if(key=== "chapters/c1" && fixtureLoadGate)await fixtureLoadGate;return ({id:key.split('/')[1],exists:()=>records.has(key),data:()=>records.get(key)});};
const getDocs=async ref=>{if(globalThis.fixtureSecureChapter&&ref.name==='chapterChallengeQuestions')throw Error('Browser attempted a private answer-bank read');const docs=[...records].filter(([key,row])=>key.startsWith(ref.name+'/')&&(!ref.filters||ref.filters.every(f=>row[f.field]===f.value))).map(([key,row])=>({id:key.split('/')[1],data:()=>row}));return{docs,forEach:fn=>docs.forEach(fn)};};
const serverTimestamp=()=>({toMillis:()=>100});
const runTransaction=async(_,fn)=>{fixtureWrites++;if(fixtureSaveFailure)throw Error("Offline");const writes=[];const result=await fn({get:getDoc,set:(key,row)=>writes.push(()=>records.set(key,row)),update:(key,row)=>writes.push(()=>records.set(key,{...records.get(key),...row}))});writes.forEach(fn=>fn());if(fixtureSaveGate)await fixtureSaveGate;return result;};
const requireLearningAccess=async()=>records.get('chapters/c1');class LearningAccessError extends Error{}
const onAuthStateChanged=(_,fn)=>{fixtureAuthListener=fn;queueMicrotask(()=>fn(auth.currentUser));};
${source('quiz-draft-policy.js')}
${source('daily-policy.js')}
${source('progression-policy.js')}
${source('activity-policy.js')}
${source('student-rewards-client.js').replace('const beginAssessment=', 'const issueAttempt=')}
let battleState=null,lockCalls=0;
const retryKeys=[];
const beginAssessment=async (identity,options={})=>{
   if(options.retry && !battleState){
        retryKeys.push(options.requestId);
        if(retryKeys.length===1)throw Error('Lost connection');
    }
    return {...await issueAttempt(identity),...battleState};
};
async function assessmentAction(identity,input){
   lockCalls++;
   if(lockCalls===1)throw Error('Connection interrupted');
   const correct=input.questionId==='q1';
   if(correct) battleState.questions=challengeQuestions.map((q,i)=>i===1?{...q,question:${JSON.stringify(adaptiveText)}}:q);
   battleState.answers[input.questionId]=input.answer;
   battleState.chapterHearts={remaining:correct?5:4,lastCorrect:correct,exhausted:false};
   return battleState;
}
let fixtureNavigation='';
const reloadPage=()=>{fixtureNavigation='reload';};
const navigatePage=destination=>{fixtureNavigation=destination;};

const restartControl=(()=>{${source('learning-draft.js')};return restartControl;})();
window.confirm=()=>true;
const fixtureDrafts=new Map(),fixtureDraftWrites=[];
const draftStatus=container=>{const p=document.createElement('p');container.prepend(p);return p;};
const learningDraft=(kind,chapter,mission)=>{const key=kind+chapter;let closed=false;return{read:async()=>fixtureDrafts.get(key)||null,save:state=>{if(!closed){fixtureDraftWrites.push(JSON.parse(JSON.stringify(state)));fixtureDrafts.set(key,JSON.parse(JSON.stringify(state)));}},clear:async()=>{closed=true;fixtureDrafts.delete(key);},close:()=>{closed=true;}};};
${source('chapter-continuation.js')}
${source('explorer-art.js')}
${source('chapter-keepsake.js')}
${source('chapter-artwork.js')}
${source('assessment-motion.js')}
${source('challenge-reading.js')}
${source('chapter-challenge.js').replace(/window\.location\.href\s*=/g, 'fixtureNavigation =')}
const tick=()=>new Promise(resolve=>setTimeout(resolve,40)),check=(value,message)=>{if(!value)throw Error(message);};
async function answerAll(correct){
 for(const q of fixtureQuestions){
   check(challengeQuestions[currentQuestionIndex].id===q.id,'Question order mismatch');
   const arena=document.querySelector('#chapterChallengeQuiz .guardian-arena');
   check(arena && arena.querySelector('.arena-name').textContent===challengeChapterTitle.textContent,'Missing guardian identity');
   check(arena.classList.contains('final-question')===(currentQuestionIndex===challengeQuestions.length-1),'Final question marker out of sync');
   check(arena.querySelector('.chapter-heart-strip').hidden===!chapterHearts,'Hearts displayed for the wrong mode');
   check(parseFloat(document.getElementById('challengeProgressFill').style.width)===(currentQuestionIndex+1)/challengeQuestions.length*100,'Question progress out of sync');
   let submit=document.getElementById('submitChallengeAnswer');check(submit.disabled,'Unanswered question can be submitted');
   if(q.gameType==='matching'){
      const selects=[...document.querySelectorAll('.matching-select')];
      selects[0].value='One';selects[0].dispatchEvent(new Event('change'));selects[1].value='One';selects[1].dispatchEvent(new Event('change'));
      check(selects[0].value===''&&submit.disabled,'Duplicate matching answer was accepted');
      selects.forEach((select,index)=>{select.value=q.matchingPairs[correct?index:1-index].right;select.dispatchEvent(new Event('change'));});
   }else if(q.gameType==='tradeSimulation'){
      const buttons=document.querySelectorAll('.trade-quantity-button');
      check(buttons[0].disabled,'Trade can go negative');for(let i=0;i<(correct?3:4);i++)buttons[1].click();
   }else{
      const answer=correct?q.correctAnswer:q.correctAnswer==='A'?'B':'A';document.querySelector('.challenge-option[data-answer="'+answer+'"]').click();
   }
   await tick();
   const priorIndex=currentQuestionIndex,priorScore=correctAnswers,priorAnswers=JSON.stringify(studentAnswers);
   const writesBeforeResume=fixtureDraftWrites.length;
   await loadChapterChallenge();await tick();
   check(fixtureDraftWrites.slice(writesBeforeResume).every(state=>state.index===priorIndex&&JSON.stringify(state.answers)===priorAnswers),'Chapter resume transiently overwrote submitted evidence');
   check(currentQuestionIndex===priorIndex&&correctAnswers===priorScore&&JSON.stringify(studentAnswers)===priorAnswers,'Chapter resume changed submitted evidence');
   if(q.gameType==='matching')check(Object.keys(selectedMatches).length===2,'Matching selections not restored');
   else if(q.gameType==='tradeSimulation')check(selectedTradeQuantity===(correct?3:4),'Trade quantity not restored');
   else check(selectedAnswer===(correct?q.correctAnswer:q.correctAnswer==='A'?'B':'A'),'Choice not restored');
   submit=document.getElementById('submitChallengeAnswer');
   check(!submit.disabled,'Completed interaction cannot be submitted');submit.click();await tick();
   if(currentQuestionIndex<challengeQuestions.length){const saved=fixtureDrafts.get('chapterc1');check(saved.partialQuestionId===challengeQuestions[currentQuestionIndex].id&&saved.choice===null&&Object.keys(saved.matches).length===0&&saved.quantity===0,'Next question saved previous partial inputs');}
 }
}
(async()=>{
 await checkLearningHeader(check);
 await tick();check(!beginChallengeButton.disabled,'Challenge did not unlock');if(globalThis.fixtureSecureChapter)check(challengeQuestions.every(q=>!('correctAnswer' in q)&&!('matchingPairs' in q)&&!('requiredQuantity' in q)),'Issued chapter questions leaked grading keys');
 const marks=new Set(),names=new Set();
 setLanguage('fil');
 for(const id of ['era1-prologue',...Array.from({length:15},(_,i)=>'chapter-'+(i+1))]){
   showGuardian(id,{title:'Chapter topic'},{description:'Read each clue.'});
   await Promise.resolve();
   check(challengeChapterTitle.textContent!==chapterGuardians.get(id)[0]&&document.getElementById('guardianPrompt').textContent!==chapterGuardians.get(id)[1],'Untranslated guardian '+id);
   check(document.getElementById('guardianChapter').textContent.includes('Huling hamon'),'Guardian stage');
   if(${Boolean(width)}) check(challengeChapterTitle.scrollWidth<=challengeChapterTitle.clientWidth+2,'Guardian title overflow '+id);
   const mark=document.getElementById('guardianMark');
   check(mark.getTotalLength()>0 && chapterArtworkFor(id),'Missing guardian artwork for '+id);
   marks.add(mark.getAttribute('d'));names.add(challengeChapterTitle.textContent);
   check(!challengeDescription.closest('details').hidden && challengeDescription.textContent==='Read each clue.','Challenge rules missing');
 }
 check(marks.size===16 && names.size===16,'Guardian titles or symbols repeated');
 setLanguage('en');
 check(challengeChapterTitle.textContent===chapterGuardians.get('chapter-15')[0],'English guardian restore');
 showGuardian('unknown',currentChapter,activeChallenge);
 check(challengeChapterTitle.textContent===activeChallenge.title,'Unknown chapter lost its original title');
 fixtureLoadFailure=true;await loadChapterChallenge();
 check(beginChallengeButton.disabled&&!retryChapterLoadButton.hidden&&!chapterLoadPending,'Load failure lacks recovery');
 fixtureLoadFailure=false;retryChapterLoadButton.click();await tick();
 check(!beginChallengeButton.disabled&&retryChapterLoadButton.hidden,'Chapter load retry failed');
 check(!/[\u00f0]\u0178/.test(challengeStatus.textContent),'Challenge icon is corrupted');
 battleState={secured:true,answers:{},chapterHearts:{remaining:5,lastCorrect:null,exhausted:false}};
 fixtureDrafts.set('chapterc1',{version:chapterDraftVersion,index:1,answers:{q1:'A'}});
 await loadChapterChallenge();
 check(!challengeStarted && chapterHearts?.remaining===5 && restartChapterButton.hidden,'An old draft affected a fresh server attempt');
 startChallenge();
 const broken=()=>document.querySelectorAll('.guardian-ring .broken').length;
 setLanguage('fil');await tick();
 check(document.getElementById('chapterHeartCount').textContent==='5 sa 5 puso','Initial hearts');
 check(document.querySelector('.arena-goal').textContent.includes('0 sa 3'),'Filipino shield count');
 check(document.querySelectorAll('.guardian-ring circle').length===3,'Incorrect shield target');
 document.querySelector('.challenge-option[data-answer=A]').click();
 await submitCurrentAnswer();
 check(!broken() && currentQuestionIndex===0 && !document.getElementById('submitChallengeAnswer').disabled,'Failed request changed shield or blocked retry');
 await Promise.all([submitCurrentAnswer(),submitCurrentAnswer()]);
 check(document.getElementById('chapterChallengeQuiz').textContent.includes(${JSON.stringify(adaptiveText)}),'Adapted question was not displayed');
 if(${Boolean(width)}){
   const prompt=document.getElementById('challengeQuestionText');
   const box=prompt.getBoundingClientRect();
   check(box.width>0 && box.left>=0 && box.right<=innerWidth+1 && prompt.scrollWidth<=prompt.clientWidth+1 && prompt.scrollHeight<=prompt.clientHeight+1,'Question clipped at '+innerWidth);
   check(document.querySelectorAll('.challenge-option').length===4,'Missing choices');
 }
 check(lockCalls===2 && broken()===1 && chapterHearts.remaining===5,'Correct response did not remove exactly one segment');
 await tick();
 check(document.querySelector('.arena-goal').textContent.includes('1 sa 3'),'Updated Filipino shield');
 document.querySelector('.challenge-option[data-answer=A]').click();
 await submitCurrentAnswer();
 check(broken()===1 && document.querySelectorAll('.chapter-heart-tokens .spent').length===1,'Wrong response changed the shield or wrong number of hearts');
 await loadChapterChallenge();
 check(broken()===1 && currentQuestionIndex===2 && chapterHearts.remaining===4,'Reload lost confirmed shield or heart state');
 await tick();
 check(document.getElementById('chapterHeartCount').textContent==='4 sa 5 puso','Hearts after resume');
 setLanguage('en');
 battleState.answers={q1:'A',q2:'B',q3:{}};battleState.chapterHearts={remaining:5,lastCorrect:true,exhausted:false};
 await loadChapterChallenge();
 check(broken()===3 && currentQuestionIndex===3 && !document.getElementById('chapterChallengeResult'),'Breaking the shield ended the attempt early');
 const earlyQuestions=Array.from({length:8},(_,i)=>({...fixtureQuestions[0],id:'early'+i,order:i+1}));
 battleState={
   secured:true,questions:earlyQuestions,
   answers:{early0:'A',early1:'B',early2:'B',early3:'B',early4:'B',early5:'B'},
   chapterHearts:{remaining:0,exhausted:true,lastCorrect:false},
   result:{passed:false,totalQuestions:8,correctAnswers:1,reviewQuestions:earlyQuestions.slice(0,6)}
 };
 await loadChapterChallenge();
 check(document.querySelector('.stand-title').textContent.includes('2 questions left'),'Unanswered questions were counted as misses');
 setLanguage('fil');
 check(document.querySelector('.stand-title').textContent.includes('May 2 tanong pa'),'Filipino unplayed questions');
 setLanguage('en');
 check(document.querySelectorAll('.retry-meter span').length===6 && document.querySelectorAll('.retry-meter .reached').length===1,'Goal did not use full round length');
 check(document.querySelectorAll('.challenge-review-item').length===6 && document.querySelector('.challenge-review-item').classList.contains('incorrect'),'Review includes unseen questions or does not prioritize missed answers');
 battleState={secured:true,answers:{},chapterHearts:{remaining:5,exhausted:false,lastCorrect:null}};
 document.getElementById('challengeResultPrimaryButton').click();await tick();
 check(currentQuestionIndex===0 && chapterHearts.remaining===5 && !broken() && document.querySelectorAll('.guardian-ring circle').length===3,'Retry failed to restore the first question, hearts or shield');
 battleState=null;fixtureDrafts.clear();await loadChapterChallenge();
 const introDialog=document.getElementById('chapterCountdown');
 const skipIntro=document.getElementById('skipChapterIntro');
 let starts=0;
 document.addEventListener('lakbay:chapter-challenge-started',()=>starts++);
 showGuardian('chapter-14',currentChapter,activeChallenge);
 setLanguage('fil');
 beginChallengeButton.click();
 await Promise.resolve();
 check(document.getElementById('encounterName').textContent==='Tagapag-ingat ng Ating mga Kuwento'&&skipIntro.textContent.includes('Laktawan ang panimula'),'Filipino countdown');
 setLanguage('en');
 check(document.getElementById('encounterName').textContent===chapterGuardians.get('chapter-14')[0],'Countdown language restore');
 showGuardian('unknown',currentChapter,activeChallenge);
 check(introDialog.open && !challengeStarted && introDialog.querySelector('strong').textContent==='3','Countdown did not start at three');
 document.getElementById('cancelChapterIntro').click();
 check(!introDialog.open && !beginChallengeButton.disabled && !starts,'Back started an attempt');
 beginChallengeButton.click();
 introDialog.dispatchEvent(new Event('cancel',{cancelable:true}));
 check(!introDialog.open && !beginChallengeButton.disabled && !starts,'Escape started an attempt');
 beginChallengeButton.click();
 auth.currentUser=null;fixtureAuthListener(null);
 check(!introDialog.open && !starts,'Countdown survived sign-out');
 auth.currentUser={uid:'test'};fixtureAuthListener(auth.currentUser);await tick();
 beginChallengeButton.click();
 skipIntro.click();skipIntro.click();
 check(!introDialog.open && challengeStarted && starts===1,'Skipping did not start exactly once');
 await new Promise(resolve=>setTimeout(resolve,3100));
 check(starts===1,'A cancelled timer started a second attempt');
 const activeBefore=activeChallenge;fixtureAuthListener(auth.currentUser);await tick();
 check(challengeStarted&&activeChallenge===activeBefore,'Auth refresh restarted challenge');
 fixtureDrafts.set('chapterc1',{...fixtureDrafts.get('chapterc1'),partialQuestionId:'old-question',choice:'A',matches:{First:'One'},quantity:3});
 await loadChapterChallenge();await tick();
 check(selectedAnswer===null&&Object.keys(selectedMatches).length===0&&selectedTradeQuantity===0,'Stale partial input restored into a different question');
 restartChapterButton.click();await tick();
 check(!challengeStarted&&!beginChallengeButton.hidden,'Chapter restart did not return to fresh entry');
 document.body.classList.add('lakbay-reduce-motion');
 beginChallengeButton.click();
 check(!introDialog.open && challengeStarted,'Reduced motion did not bypass the intro');
 document.body.classList.remove('lakbay-reduce-motion');
 setLanguage('fil');
 await answerAll(false);
 await tick();
 check(document.querySelector('.challenge-review-disclosure summary').textContent.includes('Balikan ang mga sagot'),'Filipino review');
 setLanguage('en');
 check(!!document.getElementById('chapterChallengeResult')&&!records.has('studentChapterProgress/test_c1'),'Failure incorrectly completed chapter');
 check(restartChapterButton.hidden,'Duplicate restart control on result');
 check(document.querySelector('.challenge-review-disclosure summary').textContent.includes('to revisit'),'Missed answers have no review cue');
 check(challengeGoal(10,75,null)===8 && challengeGoal(20,50,true)===16,'Passing goal ignores rounding or heart limit');
 let victories=0;
 document.addEventListener('lakbay:chapter-completed',()=>victories++);
 fixtureSaveFailure=true;
 const retryAttempt=document.getElementById('challengeResultPrimaryButton');
 if(globalThis.fixtureSecureChapter){
   const review=document.querySelector('.challenge-review-disclosure');
   review.open=true;
   retryAttempt.click();await tick();
   check(!retryAttempt.disabled && review.isConnected && review.open && document.querySelector('.retry-problem').textContent,'Retry failure removed the review or blocked another try');
 }
 retryAttempt.click();
 check(retryAttempt.disabled,'Repeat clicks can start two attempts');
 retryAttempt.click();await tick();
 if(globalThis.fixtureSecureChapter)check(retryKeys.length===2 && retryKeys[0] && retryKeys[0]===retryKeys[1],'Lost retry response caused another issuance');
 check(currentQuestionIndex===0 && !Object.keys(studentAnswers).length && !document.querySelector('.challenge-game-over'),'New round retained previous answers or result');
 await answerAll(true);
 check(!records.has('studentChapterProgress/test_c1'),'Failed save completed chapter');
 check(!victories && !document.querySelector('.victory-scene,[data-badge-reveal]'),'Unconfirmed save celebrated a reward');
 check(document.getElementById('challengeResultPrimaryButton').textContent.includes('Retry Saving'),'Save failure requires retake');
 const savedAnswers=JSON.stringify(studentAnswers),writesBefore=fixtureWrites;
 fixtureSaveFailure=false;
 document.getElementById('challengeResultPrimaryButton').click();
 document.getElementById('challengeResultPrimaryButton').click();await tick();
 check(JSON.stringify(studentAnswers)===savedAnswers,'Save retry reset answers');
 check(fixtureWrites===writesBefore+1,'Save retry overlapped');
 check(records.get('studentChapterProgress/test_c1')?.completed,'Chapter was not saved');
 check(records.has('studentBadges/test_b1')&&validatedChapterReward.newlyEarned,'Badge was not saved/displayed');
 check(victories===1 && document.querySelector('[data-victory=earned] .victory-prize .chapter-badge-medallion'),'First confirmed victory did not reveal the earned badge');
 setLanguage('fil');
 check(document.querySelector('.victory-scene').textContent.includes('Natapos mo ang kabanata!'),'Filipino victory title');
 check(document.querySelector('.chapter-badge-museum-link').textContent.includes('Tingnan ang tsapa'),'Filipino badge action');
 setLanguage('en');
 check(document.querySelectorAll('.victory-fragment').length===2 && document.querySelector('.chapter-badge-museum-link'),'Missing guardian transition or Museum action');
 check(records.get('users/test').xp===50,'Chapter unexpectedly changed mission XP');
 check(document.getElementById('chapterChallengeResult').textContent.includes('Chapter Complete'),'Success result missing');
 check(!document.getElementById('chapterChallengeResult').textContent.includes('Next Chapter Unlocked'),'Result promises unavailable content');
 document.getElementById('challengeResultPrimaryButton').click();check(fixtureNavigation==='chapters.html','Continue did not open chapter map');
 document.getElementById('challengeResultBackButton').click();check(fixtureNavigation==='mission.html?chapter=c1&finaleCleared=1','Back did not preserve the cleared chapter');
 records.set('chapters/c2',{id:'c2',status:'active',title:'Next chapter <img src=x>',order:2});
 records.set('missions/m2',{id:'m2',chapterId:'c2',status:'active'});
 await showChallengeResult();
 check(victories===1 && !document.querySelector('[data-victory=earned],[data-badge-reveal]'),'Replaying a saved result repeated the celebration');
 check(document.getElementById('challengeResultPrimaryButton').textContent==='Continue to Next Chapter','Eligible next chapter missing');
 document.getElementById('challengeResultPrimaryButton').click();check(fixtureNavigation==='mission.html?chapter=c2','Wrong next chapter route');
 check(!document.querySelector('#chapterChallengeResult img[src=x]'),'Chapter title rendered as HTML');
 const savedRenderer=renderChapterKeepsake;renderChapterKeepsake=()=>{throw Error('Optional decoration failed');};const beforeDecorationFailure=JSON.stringify({xp:records.get('users/test').xp,badge:records.get('studentBadges/test_b1')});await showChallengeResult();check(!document.getElementById('challengeResultPrimaryButton').disabled,'Optional keepsake failure blocked Continue');document.getElementById('challengeResultPrimaryButton').click();check(fixtureNavigation==='mission.html?chapter=c2','Optional keepsake failure lost the next chapter route');check(JSON.stringify({xp:records.get('users/test').xp,badge:records.get('studentBadges/test_b1')})===beforeDecorationFailure,'Optional keepsake retry changed saved rewards');renderChapterKeepsake=savedRenderer;
 const replay=await completeChapter();if(globalThis.fixtureSecureChapter)check([...records.keys()].filter(k=>k.startsWith('studentBadges/')).length===1,'Receipt replay created a second badge');else check(!replay.firstCompletion&&!validatedChapterReward.newlyEarned,'Replay duplicated badge');
 globalThis.__lakbayExplorationPreview=true;const beforePreviewWrites=fixtureWrites;await showChallengeResult();
 check(document.getElementById('chapterChallengeResult').textContent.includes('Preview: passing score')&&document.getElementById('chapterChallengeResult').textContent.includes('no chapter completion'),'Preview challenge claims saved completion');
 check(fixtureWrites===beforePreviewWrites,'Preview challenge saved completion');globalThis.__lakbayExplorationPreview=false;
 let releaseSave;fixtureSaveGate=new Promise(resolve=>{releaseSave=resolve;});
 const saving=showChallengeResult();await tick();
 auth.currentUser=null;fixtureAuthListener(null);releaseSave();await saving;fixtureSaveGate=null;
 check(!document.getElementById('chapterChallengeResult')&&validatedChapterReward===null,'Late save revealed signed-out result');
 let releaseLoad;fixtureLoadGate=new Promise(resolve=>{releaseLoad=resolve;});
 auth.currentUser={uid:'test'};fixtureAuthListener(auth.currentUser);await tick();
 auth.currentUser=null;fixtureAuthListener(null);releaseLoad();await tick();fixtureLoadGate=null;
 check(beginChallengeButton.disabled&&activeChallenge===null,'Late load unlocked signed-out challenge');
 auth.currentUser={uid:'test'};fixtureAuthListener(auth.currentUser);await tick();
 check(confirmedChapterReceipt ? document.getElementById('chapterChallengeResult') && beginChallengeButton.disabled : !beginChallengeButton.disabled,'Fresh sign-in did not restore the saved result or unlock a new attempt');
 document.getElementById('result').textContent='PASS: chapter load retry, interactions, save retry without retake, duplicate prevention, badge/replay and session recovery';
})().catch(error=>{document.getElementById('result').textContent='FAIL: '+error.stack;});
`;
html=html.replace('</body>','<output id="result">RUNNING</output><script type="module">'+script+'</script></body>');
const file=path.join(temp,'chapter.html');fs.writeFileSync(file,html);
const result=spawnSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless',...(width?['--window-size='+width+',900']:[]),'--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+path.join(temp,'browser'),'--dump-dom','--virtual-time-budget=15000','file:///'+file.replaceAll('\\','/')+'?chapter=c1'],{encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024,windowsHide:true});
if(result.error)throw result.error;const match=result.stdout.match(/<output id="result">([^<]+)<\/output>/);console.log(match?.[1]||'FAIL: browser returned no result');process.exitCode=match?.[1].startsWith('PASS:')?0:1;
