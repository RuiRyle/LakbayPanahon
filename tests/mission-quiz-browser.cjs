const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-mission-flow-'));
const {fixtureSource}=require('./fixtures/assessment-api-browser.cjs');
const rawSource=name=>fs.readFileSync(path.join(root,'js',name),'utf8').replace(/import[\s\S]*?from\s+["'][^"']+["'];/g,'').replace(/export /g,'');
const source=name=>fixtureSource(name,rawSource(name),'fixtureRecords').replace('assessmentState=()=>null','assessmentState=()=>hintReply');
const fixture=require('./fixtures/mission-quiz-catalog.json'),plan=require('../data/mission-quiz-flow-migration.json');
const catalogs={quizzes:fixture.quizzes,questions:fixture.questions};
for(const write of plan.writes){const[name,id]=write.path.split('/');if(!catalogs[name])continue;const old=catalogs[name].find(q=>q.id===id);if(old)Object.assign(old,write.fields);else catalogs[name].push({id,...write.fields});}
// Exercise the existing authored feedback/option revisions, not an older quiz snapshot alone.
for(const write of require('../data/chapter1-mission1-learning-polish-migration.json').writes){const[name,id]=write.path.split('/');if(name!=='questions')continue;const question=catalogs.questions.find(row=>row.id===id);if(!question)throw Error('Authored quiz fixture missing '+id);Object.assign(question,write.fields);}
const adaptiveDraft=require('../data/mission1-adaptive-quiz-question-drafts.json');
for(const write of adaptiveDraft.writes){catalogs.questions.push({...write.fields,id:write.path.split('/')[1],status:'active'});}
let page=fs.readFileSync(path.join(root,'pages/quiz.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
const styles=[...fs.readFileSync(path.join(root,'pages/quiz.html'),'utf8').matchAll(/href="\.\.\/css\/([\w-]+\.css)"/g)].map(match=>match[1]).map(name=>fs.readFileSync(path.join(root,"css",name),"utf8")).join("\n");
page=page.replace('<head>','<head><base href="'+require('node:url').pathToFileURL(path.join(root,'pages')).href+'/">');
page=page.replace("</head>","<style>"+styles+"</style></head>");
const script=`
const setLanguage=(()=>{
${require('./student-interface-source.cjs')}
return applyStudentInterface;})();
${require("./fixtures/learning-header.cjs")}
${rawSource("assessment-motion.js")}
let lastQuizError='';console.error=(...errors)=>{lastQuizError=errors.join(' ')};
const {artifactDisplayName,artifactExhibitHref,createArtifactArtwork}=(()=>{
${rawSource('artifact-lesson-art.js')}
${rawSource('museum-exhibits.js')}
return {artifactDisplayName,artifactExhibitHref,createArtifactArtwork}})();
let hintReply;

const assessmentAction=async()=>hintReply;
const navigatePage=href=>{window.fixtureDestination=href};
const appConfirm=async message=>window.confirm(message),appAlert=async message=>window.alert(message);

if(${process.argv.includes('--storage-blocked')})Object.defineProperty(window,'sessionStorage',{get(){throw Error('Storage blocked');}});

${rawSource('learning-navigation.js')}
const db={},auth={currentUser:{uid:'test'}};
const fixtureCatalogs=${JSON.stringify(catalogs)};
const fixtureRecords=new Map();
for(const q of fixtureCatalogs.questions){q.answerExplanations={A:'Specific feedback <img src=x>',B:'Specific feedback <img src=x>',C:'Specific feedback <img src=x>',D:'Specific feedback <img src=x>'};q.answerExplanations[q.correctAnswer]='Correct choice feedback';q.learningPoint='Database learning point';}
for(const[name,docs]of Object.entries(fixtureCatalogs))for(const row of docs)fixtureRecords.set(name+'/'+row.id,row);
fixtureRecords.set('learningSettings/progression',{xpPerLevel:100,version:1});
fixtureRecords.set('users/test',{role:'student',status:'active',firstName:'Test',xp:0,level:1});
fixtureRecords.set('chapterChallenges/c1-final',{chapterId:'c1',status:'active'});
fixtureRecords.set('missions/mission-1',{id:'mission-1',chapterId:'c1',status:'active',xpReward:25,title:'Barangay'});
fixtureRecords.set('artifacts/a1',{id:'a1',missionId:'mission-1',status:'active',name:'Test artifact'});
const collection=(_,name)=>({name}),doc=(_,name,id)=>name+'/'+id;
const where=(field,op,value)=>({field,value}),query=(ref,...filters)=>({...ref,filters});
const getDoc=async key=>({id:key.split('/')[1],exists:()=>fixtureRecords.has(key),data:()=>fixtureRecords.get(key)});
let fixtureLoadGate=null,fixtureSaveGate=null,fixtureLoadFailure=false,fixtureSubmitFailure=false;
const getDocs=async ref=>{if(ref.name==='quizzes'&&!(ref.filters||[]).some(filter=>filter.field==='missionId'&&filter.value==='mission-1'))throw Error('Unscoped quiz read');if(fixtureLoadFailure)throw Error("Content unavailable");if(ref.name=== "questions" && fixtureLoadGate) await fixtureLoadGate;const docs=[...fixtureRecords].filter(([key,row])=>key.startsWith(ref.name+'/')&&(!ref.filters||ref.filters.every(f=>row[f.field]===f.value))).map(([key,row])=>({id:key.split('/')[1],data:()=>row}));return{docs,forEach:fn=>docs.forEach(fn)};};
const runTransaction=async(_,fn)=>{if(fixtureSubmitFailure){fixtureSubmitFailure=false;throw Object.assign(Error('Simulated network unavailable'),{code:'unavailable'});}const writes=[];const value=await fn({get:getDoc,set:(key,row)=>writes.push(()=>fixtureRecords.set(key,row)),update:(key,row)=>writes.push(()=>fixtureRecords.set(key,{...fixtureRecords.get(key),...row}))});writes.forEach(fn=>fn());if(fixtureSaveGate) await fixtureSaveGate;return value;};
const serverTimestamp=()=>({toMillis:()=>Date.now()});
class LearningAccessError extends Error{}
const requireLearningAccess=async()=>fixtureRecords.get('missions/mission-1');
const renderStudentIdentity=()=>{};
let fixtureAuthListener;
const onAuthStateChanged=(_,fn)=>{fixtureAuthListener=fn;queueMicrotask(()=>fn(auth.currentUser));};
window.alert=message=>{throw new Error(message);};
const loadProgressionPolicy=async()=>fixtureRecords.get('learningSettings/progression');
${source('student-session-storage.js')}
${source('daily-policy.js')}
${source('progression-policy.js')}
${source('activity-policy.js')}
${source('mission-assessment.js')}
${source('practice-review.js')}
${source('mission-review.js')}
${source('student-rewards-client.js')}
const startMissionQuiz=(()=>{${source('mission-assessment-client.js')};return startMissionQuiz;})();

function restartControl${rawSource('learning-draft.js').split('function restartControl')[1]}
window.confirm=()=>true;
const fixtureDrafts=new Map();
const draftStatus=container=>{const p=document.createElement('p');container.prepend(p);return p;};
const learningDraft=(kind,chapter,mission)=>{const key=kind+mission;let closed=false;return{read:async()=>fixtureDrafts.get(key)||null,save:state=>{if(!closed)fixtureDrafts.set(key,JSON.parse(JSON.stringify(state)));},clear:async()=>{closed=true;fixtureDrafts.delete(key);},close:()=>{closed=true;}};};
${source('quiz-draft-policy.js')}
${source('quiz.js').replace(/window\.location\.href\s*=\s*"login\.html";/g, 'window.fixtureLoginRedirect = true;')}
const tick=()=>new Promise(resolve=>setTimeout(resolve,40));
const check=(condition,message)=>{if(!condition)throw Error(message);};
async function beginIfNeeded(){
 const begin=document.querySelector('#quizMissionBriefing button');
 if(!begin)return;
 begin.click();
 for(let i=0;i<90&&!quizStarted;i++)await tick();
}
async function answerSet(correct){
 await beginIfNeeded();
 for(let index=0;index<5;index++){
   const question=questions[index];
   const answer=index<correct?question.correctAnswer:question.correctAnswer==='A'?'B':'A';
   document.querySelector('.quiz-option[data-option="'+answer+'"]').click();
   check(document.activeElement.dataset.option===answer,'Option rendering lost keyboard focus');
   document.getElementById('nextQuestionButton').click();
   if(index===4)document.querySelector('#flagReviewPanel button:last-child')?.click();
   await tick();
   if(index<4)check(document.activeElement===questionText,'New question did not receive focus');
 }
}
(async()=>{
 document.body.classList.remove("auth-checking");
 document.body.classList.add("authenticated");
 if(${process.argv.includes("--mobile")}) document.body.style.maxWidth="390px";
 const fits=id=>{const node=document.getElementById(id);check(node.scrollWidth<=node.clientWidth+2,'Overflow in '+id+' '+node.scrollWidth+'/'+node.clientWidth+' '+[...node.querySelectorAll('*')].filter(el=>el.getBoundingClientRect().right>node.getBoundingClientRect().right+3).slice(0,5).map(el=>el.className||el.id));};
 await tick();check(!quizContent.hidden,'Quiz did not load: '+quizError.textContent);
 await checkLearningHeader(check);
 check(questions.length===5,'Quiz did not select five questions');
 check(document.getElementById('quizMissionBriefing')&&questionCard.hidden,'New attempt skips briefing');
 missionRewards={base:25,firstTry:3,perfect:3};
 renderMissionBriefing();
 check(document.querySelectorAll('#quizMissionBriefing .mission-xp-parts dd').length===3 && document.getElementById('quizMissionBriefing').textContent.includes('31 XP'),'Briefing bonus breakdown missing');
 function checkRewards(parent){
  const strip=parent.querySelector('.mission-xp-parts');
  const medals=strip.querySelectorAll('.xp-medal');
  check(medals.length===3,'Missing XP medals');
  const rects=[...medals].map(el=>el.getBoundingClientRect());
  check(rects.every((r,i)=>r.width && (!i || (strip.clientWidth<=670 ? r.top>=rects[i-1].bottom : r.left>=rects[i-1].right))),'XP medals overlap or wrap incorrectly');
  check(strip.scrollWidth<=strip.clientWidth+2,'XP strip overflow');
 }
 checkRewards(document.getElementById('quizMissionBriefing'));
 const originalCarry=learningNavigation.carry;
 learningNavigation.carry=href=>carryClassroomContext(href,'?classroom=room&activity=goal&chapter=c1&mission=mission-1',location.href);
 const backToStory=new URL(lessonReviewUrl(),location.href);
 check(backToStory.searchParams.get('activity')==='goal'&&backToStory.searchParams.get('classroom')==='room','Lesson review lost classroom context');
 learningNavigation.carry=originalCarry;
 check(document.querySelector('#quizMissionBriefing button').textContent==='Start Mission Quiz','Wrong quiz start label');
 check(document.querySelector('#quizMissionBriefing .quiz-briefing-guide').textContent.includes('use a hint'),'Missing first try rule');
 check(!quizRestartMessage().includes('first try bonus'),'Restart warns before the attempt starts');
 setLanguage('fil');await tick();
 check(document.querySelector('#quizMissionBriefing button').textContent==='Simulan ang pagsusulit','Filipino briefing');
 fits('quizMissionBriefing'); await beginIfNeeded();await tick();
 check(questionProgress.textContent==='Tanong 1 sa 5'&&questionText.textContent===questions[0].question,'Filipino progress and original question');
 check(missionCheckpoints.querySelector('[aria-label]').getAttribute('aria-label').startsWith('Tanong 1'),'Checkpoint language');
 setLanguage('en'); fits('questionCard'); fits('quizOptions');
 check(!questionCard.hidden&&quizStarted&&!document.getElementById('quizMissionBriefing'),'Begin expedition failed');
 const firstId=questions[0].id;
 for(const chosen of ['A','B']){
    quizExpedition={hearts:3};
    studentAnswers[firstId]=chosen;
    displayQuestion();
    check(!missionCheckpoints.querySelector('[data-outcome]')&&answeredProgress.textContent.startsWith('0 of '),'Unconfirmed choice counted as graded');
    check(getComputedStyle(missionCheckpoints.querySelector('.mission-checkpoint-dot'),'::after').content==='none','Unconfirmed choice has a result symbol');
    fits('quizExpedition');
    check(previousQuestionButton.hidden && document.getElementById('flagQuestionButton').hidden,'Expedition exposes a change-answer action');
    hintReply={answers:{},expedition:{hearts:3,lifeline:{questionId:firstId,option:'B'}}};
    lifelineButton.click();
    check(quizOptions.inert && nextQuestionButton.disabled,'Answer controls active during hint');
    await tick();
    check(!quizOptions.inert && lifelineButton.disabled,'Hint did not finish');
    check(quizRestartMessage().includes('first try bonus'),'Restart after a hint must explain first try eligibility');
    let prompt='';
    window.confirm=message=>{prompt=message;return false};
    const beforeCancel=currentAttemptId;
    restartQuizButton.click();await tick();
    check(prompt.includes('first try bonus')&&beforeCancel===currentAttemptId&&!quizContent.inert,'Cancelled restart lost attempt or omitted warning');
    window.confirm=()=>true;
    check(quizOptions.querySelector('[data-option="B"]').disabled,'Eliminated answer still available');
    check(studentAnswers[firstId]===(chosen==='A'?'A':undefined),'Hint changed the wrong selection');
    check(nextQuestionButton.disabled===(chosen==='B'),'Confirmation state after hint');
 }
 const secondId=questions[1].id;
 hintReply={answers:{[firstId]:'B'},questions,expedition:{hearts:2,lastCorrect:false}};
 quizExpedition=expeditionView(hintReply);
 studentAnswers={...hintReply.answers};
 displayQuestion();
 check(missionCheckpoints.querySelector('.current')?.dataset.outcome==='incorrect','Wrong answer must show immediately after heart loss');
 currentQuestionIndex=1;
 displayQuestion();
 check(missionCheckpoints.firstChild.dataset.outcome==='incorrect'&&!missionCheckpoints.querySelector('.current').dataset.outcome,'Wrong answer lost when advancing');
 studentAnswers={[firstId]:'B',[secondId]:'A'};
 hintReply={answers:{...studentAnswers},expedition:{hearts:2,outcomes:{[firstId]:false,[secondId]:true}}};
 quizExpedition=expeditionView(hintReply);
 currentQuestionIndex=2;
 displayQuestion();
 const markers=[...missionCheckpoints.querySelectorAll('.mission-checkpoint-dot')];
 const symbol=i=>getComputedStyle(markers[i],'::after').content;
 check(symbol(0).includes('×')&&symbol(1).includes('✓')&&symbol(2)==='none','Mixed answer markers are incorrect');
 check(markers[0].getAttribute('aria-label').includes('Incorrect')&&markers[1].getAttribute('aria-label').includes('Correct'),'Missing accessible results');
 check(getComputedStyle(markers[0]).backgroundColor!==getComputedStyle(markers[1]).backgroundColor,'Incorrect marker looks correct');
 check(answeredProgress.textContent.startsWith('2 of '),'Incorrect answer missing from progress');
 setLanguage('fil');await tick();
 check(markers[0].getAttribute('aria-label')==='Tanong 1, Mali'&&markers[1].getAttribute('aria-label')==='Tanong 2, Tama','Filipino checkpoint outcomes');
 check(document.getElementById('quizHearts').textContent==='2 sa 3 puso'&&quizExpedition.hearts===2,'Filipino hearts remaining');
 check(answeredProgress.textContent==='Nasagutan ang 2 sa 5','Filipino confirmed count');
 fits('questionCard');fits('quizOptions');
 setLanguage('en');
 currentQuestionIndex=0;
 quizExpedition=null;
 studentAnswers={};
 hintReply=undefined;
 displayQuestion();
 check(questions.every(question=>question.difficulty==='medium'),'First-time learner did not start at blueprint difficulty');
 const openingQuestion=questions[0];
 const wrongOpeningAnswer=['A','B','C','D'].find(letter=>letter!==openingQuestion.correctAnswer);
 document.querySelector('.quiz-option[data-option="'+wrongOpeningAnswer+'"]').click();
 document.getElementById('nextQuestionButton').click();await tick();
 check(questions[1].difficulty==='easy','Incorrect answer did not lower the next question difficulty');
 check(new Set(questions.map(question=>question.topic)).size===5,'Adaptive routing changed required topic coverage');
 const laterId=questions[1].id;studentAnswers[laterId]='A';currentQuestionIndex=0;displayQuestion();
 let resetPrompt='';window.confirm=message=>{resetPrompt=message;return false;};document.querySelector('.quiz-option[data-option="'+openingQuestion.correctAnswer+'"]').click();
 check(studentAnswers[openingQuestion.id]===wrongOpeningAnswer&&studentAnswers[laterId]==='A'&&resetPrompt.includes('1 later question'),'Cancel did not preserve answers or explain reset');
 window.confirm=()=>true;document.querySelector('.quiz-option[data-option="'+openingQuestion.correctAnswer+'"]').click();await tick();check(studentAnswers[openingQuestion.id]===openingQuestion.correctAnswer&&!studentAnswers[laterId],'Confirmed answer change did not reset adaptive answers');
 restartQuizButton.click();await tick();
 check(currentQuestionIndex===0&&questions.length===5&&Object.keys(studentAnswers).length===0,'Adaptive probe did not reset before browser flow checks');
 await beginIfNeeded();
 check(!questionCard.hidden,'Adaptive probe restart did not begin a clean attempt');
 studentAnswers[questions[0].id]='A';lockedAnswers[questions[0].id]=true;displayQuestion();document.querySelector('.quiz-option[data-option="B"]').click();check(studentAnswers[questions[0].id]==='B','Previously locked answer cannot be revised');delete studentAnswers[questions[0].id];delete lockedAnswers[questions[0].id];displayQuestion();
 quizStarted=false;await loadQuiz();check(!questionCard.hidden&&!document.getElementById('quizMissionBriefing'),'Started attempt does not resume after a cold start '+JSON.stringify({error:quizError.textContent,quizStarted,securedQuiz,hidden:questionCard.hidden,notice:document.getElementById('quizSetNotice').textContent}));
 check(document.querySelector('#quizResumePanel .begin-mission-button').textContent==='Resume Quiz','Missing resume action');
 fits('quizResumePanel');check(document.querySelector('#quizResumePanel progress').max===questions.length,'Wrong resume progress');check(getComputedStyle(quizResult).display==='none','Result visible before submission');
 check(getComputedStyle(document.getElementById('reinforcePassedTopicsLink')).display==='none','Hidden practice link displayed by CSS');
 check(document.getElementById('quizPassingTarget').textContent==='3 of 5 correct','Quiz intro requirements missing');
 fixtureRecords.get('quizzes/'+currentQuiz.id).passingScore=80;await loadQuiz();
 check(document.getElementById('quizPassingTarget').textContent==='4 of 5 correct','Quiz intro uses fixed pass threshold');
 fixtureRecords.get('quizzes/'+currentQuiz.id).passingScore=60;await loadQuiz();
 fixtureLoadFailure=true;await loadQuiz();
 check(!quizError.hidden&&!retryQuizLoadButton.hidden&&!quizLoadPending,'Load failure lacks recovery');
 fixtureLoadFailure=false;retryQuizLoadButton.click();await tick();
 check(!quizContent.hidden&&retryQuizLoadButton.hidden,'Quiz load retry failed');
 let first=questions.map(q=>q.id);
 studentAnswers[questions[0].id]='A';
 let initialAttempt=currentAttemptId;
 document.getElementById('flagQuestionButton').click();
 check(flaggedQuestions.has(questions[0].id)&&document.getElementById('flagQuestionButton').getAttribute('aria-pressed')==='true','Flag not recorded');

 lockedAnswers[questions[0].id]=true;currentQuestionIndex=1;displayQuestion();
 await loadQuiz();
 check(currentQuestionIndex===1&&studentAnswers[questions[0].id]==='A'&&lockedAnswers[questions[0].id],'Quiz draft did not restore');
 check(flaggedQuestions.has(questions[0].id),'Saved draft lost review flag');
 await submitQuiz();check(!quizSubmitted&&!document.getElementById('flagReviewPanel').hidden,'Flags skipped submission review');check(document.querySelectorAll('.quiz-journal-question').length===questions.length,'Journal omits questions');check(document.querySelector('.quiz-journal-question').textContent.includes(questions[0].optionA),'Journal omits selected answer text');check(document.querySelector('.quiz-journal-summary').textContent.includes('1 of 5 answered'),'Journal count incorrect');check(document.querySelector('.quiz-journal-question').dataset.flagged==='true','Review flag not visible');
 fits('flagReviewPanel');document.querySelector('#flagReviewPanel button').click();check(currentQuestionIndex===0,'Flag review did not return to checkpoint');check(document.activeElement===questionText,'Review return did not focus question');
 document.getElementById('flagQuestionButton').click();check(!flaggedQuestions.size,'Flag cannot be removed');currentQuestionIndex=1;displayQuestion();
 const unchangedExplanation=questions[0].explanation;
 fixtureRecords.get('questions/'+questions[0].id).explanation='Updated feedback only';
 await loadQuiz();check(currentQuestionIndex===1&&Object.keys(studentAnswers).length===1,'Feedback edit reset valid draft');
 fixtureRecords.get('questions/'+questions[0].id).question+=' Revised wording';
 await loadQuiz();check(currentQuestionIndex===0&&Object.keys(studentAnswers).length===0,'Changed question reused stale answers');
 check(document.getElementById('quizSetNotice').textContent.includes('content changed'),'Changed content reset not explained');
 const beforeRestart=currentAttemptId;restartQuizButton.click();await tick();
 check(currentAttemptId!==beforeRestart&&currentQuestionIndex===0&&Object.keys(studentAnswers).length===0,'Quiz restart did not reset attempt');
 currentQuestionIndex=0;displayQuestion();
 await fixtureAuthListener(auth.currentUser);
 first=questions.map(q=>q.id);studentAnswers[questions[0].id]='A';initialAttempt=currentAttemptId;await fixtureAuthListener(auth.currentUser);
 check(currentAttemptId===initialAttempt&&studentAnswers[questions[0].id]==='A','Auth refresh reset an unfinished quiz');
 await answerSet(2);
 check(!quizResult.hidden&&quizResultTitle.textContent==='Keep practicing!','Failed result not shown '+lastQuizError+quizResultTitle.textContent+' '+document.getElementById('quizSaveStatus').textContent);
 check(document.getElementById('reinforcePassedTopicsLink').hidden,'Failure offered duplicate passing-only practice link');
 check(getComputedStyle(document.getElementById('reinforcePassedTopicsLink')).display==='none','Failed result displays hidden reinforcement link');
 check(document.querySelectorAll('#quizWeakTopics .result-topic-route').length===3,'Weak topics missing');
 check(fixtureRecords.get('users/test').xp===0,'Failure awarded XP');
 check(quizResult.dataset.outcome==='retry'&&document.getElementById('quizResultPassingGoal').textContent.includes(Math.ceil(questions.length*requirePassingScore(currentQuiz)/100)+' correct'),'Recovery summary omits the required correct-answer count');
 const topicSceneLink=document.querySelector('.result-topic-route a');check(topicSceneLink&&new URL(topicSceneLink.href).searchParams.get('reviewTopic'),'Result does not route to teaching scenes');

 check(topicSceneLink.textContent==='1. Review the lesson'&&topicSceneLink.getAttribute('aria-label').includes('Review the lesson:'),'Recovery lesson step is unclear');
 const practiceStep=document.querySelector('.result-topic-route a:nth-of-type(2)');check(practiceStep.textContent==='2. Try practice'&&new URL(practiceStep.href).searchParams.get('topic')===new URL(topicSceneLink.href).searchParams.get('reviewTopic'),'Recovery practice step lost its topic');
 check(!retryQuizButton.hidden&&retryQuizButton.textContent.trim()==='Try Again','Explicit retry shortcut unavailable');
 const extraTopics=document.querySelector('.quiz-other-review-topics');check(extraTopics&&!extraTopics.open&&extraTopics.querySelectorAll('.result-topic-route').length===2,'Recovery does not show one recommended topic first');check(document.querySelector('#quizWeakTopics > .result-topic-route').textContent.includes('Start here'),'Primary recovery recommendation missing');check(document.getElementById('reviewLessonLink').hidden,'Failure still displays duplicate general lesson action');
 check(Boolean(continueResultButton.closest('.quiz-result-actions').compareDocumentPosition(document.getElementById('quizAnswerReview'))&Node.DOCUMENT_POSITION_FOLLOWING),'Recovery actions are buried below answer explanations');
 const missedReview=document.querySelector('.quiz-review-item.incorrect');
 check(missedReview.textContent.includes('Specific feedback <img src=x>')&&missedReview.textContent.includes('Database learning point'),'Authored feedback not shown');
 quizAnswerReview.open=true;fits('quizAnswerReview');fits('quizAnswerReviewList');quizAnswerReview.open=false;
 check(!missedReview.querySelector('img'),'Feedback rendered as HTML');
 const recoveryLinks=[...missedReview.querySelectorAll('a')];
 check(new URL(recoveryLinks[0].href).searchParams.get('mission')==='mission-1','Lesson link lost mission');
 check(new URL(practiceStep.href).searchParams.get('topic'),'Practice link lost topic');
 first=questions.map(q=>q.id);
 retryQuizButton.click();await tick();
 check(questions.every(q=>!first.includes(q.id)),'Retry reused question set');
 fixtureSubmitFailure=true;await answerSet(3);
 const uncertainAttempt=currentAttemptId,uncertainAnswers=JSON.stringify(studentAnswers);
 check(!quizSubmitted&&!nextQuestionButton.disabled&&quizResult.hidden,'Failed save must leave quiz open and retry enabled');
 check(document.body.textContent.includes('could not confirm')&&document.body.textContent.includes('Keep this page open'),'Failed save needs clear uncertainty and recovery guidance');
 check(fixtureDrafts.has('quizmission-1'),'Failed save must retain the quiz draft');
 nextQuestionButton.click();document.querySelector('#flagReviewPanel button:last-child')?.click();await tick();
 check(currentAttemptId===uncertainAttempt&&JSON.stringify(studentAnswers)===uncertainAnswers,'Retry must preserve attempt and answers');
 fits('quizResult');check(quizScore.style.getPropertyValue('--score-fill')==='60%','Score ring incorrect');
 check(quizResultTitle.textContent.includes('Passed'),'Passing result not shown');
 await tick();const fieldNotes=document.getElementById('missionLearningSummary');check(fieldNotes&&fieldNotes.textContent.includes('What your quiz shows')&&fieldNotes.textContent.includes('What you can revisit'),'Mission learning summary missing');check(fieldNotes.querySelector('a[href*="reviewTopic="]'),'Learning summary omits topic-review action');check(!fieldNotes.querySelector('img'),'Summary interprets catalog text as HTML');check(resultNextHref?.includes('chapter-challenge.html')&&continueResultButton.textContent==='Open Chapter Challenge','All completed missions do not offer chapter challenge');

 check(quizResult.dataset.outcome==='passed'&&!missionRewardCard.hidden&&missionRewardCard.classList.contains('new-expedition-reward'),'New reward reveal missing');
 check(document.getElementById('quizFullscreen').offsetWidth>=44&&quizFocusExit.offsetWidth>0,'Missing results header controls');
 const originalReceipt=lastCompletionResult,originalReward=lastMissionReward;
 lastCompletionResult={...originalReceipt,xpBreakdown:{base:25,firstTry:3,perfect:3}};
 lastMissionReward=31;
 displayMissionRewards(); displayMissionRewards();
 check(missionRewardCard.querySelectorAll('.mission-xp-parts dd').length===3 && missionXpReward.textContent.includes('31 XP'),'XP breakdown missing or duplicated');
 setLanguage('fil');await tick();
 check(missionRewardCard.textContent.includes('Bonus sa unang subok')&&missionXpReward.textContent.includes('31 XP'),'Filipino reward breakdown');
 fits('missionRewardCard');setLanguage('en');
 checkRewards(missionRewardCard); fits('missionRewardCard');
 quizResult.removeAttribute('data-fresh-result');
 displayMissionRewards();
 check(!missionRewardCard.classList.contains('new-expedition-reward')&&!missionRewardCard.hidden,'Saved receipt should be visible without a new celebration');
 quizResult.setAttribute('data-fresh-result','');
 lastCompletionResult=originalReceipt;lastMissionReward=originalReward;
 const savedReward=lastMissionReward,savedArtifact=lastArtifactResult;lastMissionReward=0;lastArtifactResult=null;displayMissionRewards();check(missionRewardCard.hidden&&!missionRewardCard.classList.contains('new-expedition-reward'),'Replay shows a new reward reveal');lastMissionReward=savedReward;lastArtifactResult=savedArtifact;displayMissionRewards();

 check(getComputedStyle(document.getElementById('reinforcePassedTopicsLink')).display!=='none','Passed reinforcement link remained hidden');
 check(document.getElementById('quizReinforcementSummary').textContent.includes('Topics to revisit')&&!document.getElementById('reinforcePassedTopicsLink').hidden,'Passing result hides reinforcement');
 check(new URL(document.getElementById('reinforcePassedTopicsLink').href).searchParams.get('mission')==='mission-1','Optional practice lost mission context');
 check(fixtureRecords.get('users/test').xp===25,'XP not awarded');
 check(lastArtifactResult.newlyEarned===true,'Artifact result lost');
 check(!fixtureDrafts.has('quizmission-1'),'Submitted quiz draft was not removed');
 check(fixtureRecords.has('studentProgress/test_mission-1'),'Mission not completed');
 globalThis.__lakbayExplorationPreview=true;showResult(100,5,true);
 check(quizResultTitle.textContent==='Preview: passing score'&&quizResultMessage.textContent.includes('does not complete')&&missionRewardCard.hidden,'Preview quiz incorrectly claims completion or rewards');
 globalThis.__lakbayExplorationPreview=false;showResult(60,3,true);
 let releaseLoad;
 fixtureLoadGate=new Promise(resolve=>{releaseLoad=resolve;});
 retryQuizButton.click();await tick();
 auth.currentUser=null;await fixtureAuthListener(null);
 releaseLoad();await tick();fixtureLoadGate=null;
 check(quizContent.hidden&&quizResult.hidden&&!questions.length,'Late load revealed signed-out quiz');
 auth.currentUser={uid:'test'};await fixtureAuthListener(auth.currentUser);await tick();
 check(!quizContent.hidden&&questions.length===5,'Fresh sign-in did not load quiz');
 let releaseSave;
 fixtureSaveGate=new Promise(resolve=>{releaseSave=resolve;});
 await answerSet(3);
 check(quizSubmitted&&quizResult.hidden,'Submission was not held pending');
 auth.currentUser=null;await fixtureAuthListener(null);
 releaseSave();await tick();fixtureSaveGate=null;
 check(quizContent.hidden&&quizResult.hidden&&!questions.length,'Late submission revealed signed-out result');
 check(fixtureRecords.get('users/test').xp===25,'Replay duplicated XP');
 const navigation=document.querySelector('nav[aria-label="Learning path"]');
 check(navigation&&navigation.querySelector('[aria-current="page"]'),'Current learning activity not labeled');
 check(new URL(navigation.querySelectorAll('a')[1].href).searchParams.get('chapter')==='c1','Learning navigation lost chapter context');

 quizSubmitted=true;studentAnswers={};lockedAnswers={};
 questions=${JSON.stringify(require('../data/content-quality-fixes-migration.json').writes.filter(w=>w.fields.question).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<questions.length;i++){currentQuestionIndex=i;displayQuestion();check(questionText.textContent===questions[i].question,'Revised question text did not render');check(quizOptions.querySelectorAll('button').length===4,'Revised choices did not render');check([...quizOptions.querySelectorAll('button')].some(b=>b.textContent.includes(questions[i]['option'+questions[i].correctAnswer])),'Revised scoring answer lost');}
 document.getElementById('result').textContent='PASS: fail/retry/pass, rewards, failed-save recovery, load recovery, auth refresh and delayed load/save after sign-out';
})().catch(error=>{document.getElementById('result').textContent='FAIL: '+error.message+' '+error.stack?.split('\\n')[1];});
`;
page=page.replace('</body>','<output id="result">RUNNING</output><script type="module">'+script+'</script></body>');
const file=path.join(temp,'quiz.html');fs.writeFileSync(file,page);
const result=spawnSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless',process.argv.includes('--mobile')?'--window-size=390,844':'--window-size=1366,900','--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+path.join(temp,'browser'),'--dump-dom','--virtual-time-budget=30000','file:///'+file.replaceAll('\\','/')+'?chapter=c1&mission=mission-1'],{encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024,windowsHide:true});
if(result.error)throw result.error;
const match=result.stdout.match(/<output id="result">([^<]+)<\/output>/);console.log(match?.[1]||'FAIL: browser returned no result');process.exitCode=match?.[1].startsWith('PASS:')?0:1;
