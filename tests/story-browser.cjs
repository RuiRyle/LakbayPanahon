const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-story-'));
let html=fs.readFileSync(path.join(root,'pages/story.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
html=html.replace('<head>','<head><base href="'+require('node:url').pathToFileURL(path.join(root,'pages')).href+'/">');
const style=[...fs.readFileSync(path.join(root,'pages/story.html'),'utf8').matchAll(/href="\.\.\/css\/([\w-]+\.css)"/g)].map(match=>match[1]).map(name=>fs.readFileSync(path.join(root,'css',name),'utf8')).join('\n');
const source=fs.readFileSync(path.join(root,'js/story.js'),'utf8').replace(/import[\s\S]*?from\s+["'][^"']+["'];/g,'').replace('const reviewTopic =','let reviewTopic =');
const tradeSource=fs.readFileSync(path.join(root,'js/story-trade.js'),'utf8').replace(/export /g,'');
const journalSource=fs.readFileSync(path.join(root,'js/evidence-journal.js'),'utf8').replace(/import[\s\S]*?from\s+["'][^"']+["'];/g,'').replace(/export /g,'');
const routeSource=fs.readFileSync(path.join(root,'js/story-route.js'),'utf8').replace(/export /g,'');
const script=`
const setLanguage=(()=>{
${require('./student-interface-source.cjs')}
return applyStudentInterface;})();
${require("./fixtures/learning-header.cjs")}
let loadFailure;console.error=(...args)=>{loadFailure=args.join(" ")};
${fs.readFileSync(path.join(root,'js/lesson-narration-text.js'),'utf8')}
${journalSource}
${routeSource}
let fixtureReviewSaveFails=false;const recordLessonReview=async()=>{if(fixtureReviewSaveFails)throw Error("Review save unavailable");return true;};
${tradeSource}
${fs.readFileSync(path.join(root,'js/learning-navigation.js'),'utf8').replace(/export /g,'')}


const auth={currentUser:{uid:'student'}},db={},aiAssistanceAvailable=false,requestAiAssistance=async()=>'';
class LearningAccessError extends Error{};const requireLearningAccess=async()=>{};
const fixtureScenes=[{id:'s1',status:'active',order:1,title:'First scene',content:'A long explanation '.repeat(50),exploreItems:[{title:'First clue',discovery:'Learn one idea'},{title:'Second clue',discovery:'Learn another idea'}],decisionSituation:'A community needs help',decisionQuestion:'What should you do?',decisionChoices:['Help','Ignore'],decisionCorrectAnswer:'Help',decisionExplanation:'Support the community',checkQuestion:'What did you learn?',checkChoices:['Correct','Other'],checkCorrectAnswer:'Correct',checkExplanation:'Review the concept'},{id:'s2',status:'active',order:2,title:'Second scene',content:'The story continues.'}];
let receivedStoryGuide;document.addEventListener('lakbay:mission-guide',event=>receivedStoryGuide=event.detail);
let authListener, fixtureFailure=false, fixtureEmpty=false, fixtureGate=null;
const onVerifiedStudentChange=fn=>{authListener=user=>fn(user?{user}:null);queueMicrotask(()=>authListener(auth.currentUser));};
const animateAssessmentArrival=()=>{};
const collection=(_,name)=>({name}),where=(field,op,value)=>({field,value}),query=(ref,...filters)=>({...ref,filters}),doc=(_,name,id)=>({name,id});
const getDoc=async ref=>({exists:()=>true,data:()=>ref.name==='missions'?{title:'Test mission',chapterId:'c1',learningObjective:'Explain community cooperation',lessonRecap:'Recall the roles you explored.',xpReward:35}:{title:'Test chapter'}});
${fs.readFileSync(path.join(root,'js/mission-assessment.js'),'utf8').replace(/export /g,'')}
const getDocs=async ref=>{if(ref.name==='quizzes'){if(fixtureFailure)throw Error('Offline');return{docs:[{data:()=>({status:'active',questionCount:5,passingScore:60,questionBlueprint:[{topic:'community',difficulty:'easy',count:5}]})}]};}const rows=fixtureEmpty?[]:[...fixtureScenes];if(fixtureGate)await fixtureGate;if(fixtureFailure)throw Error("Offline");return{forEach:fn=>rows.forEach(row=>fn({id:row.id,data:()=>row}))};};

const {draftStatus,restartControl}=(()=>{${fs.readFileSync(path.join(root,'js/learning-draft.js'),'utf8').replace(/import[\s\S]*?from\s+["'][^"']+["'];/g,'').replace(/export /g,'')};return {draftStatus,restartControl};})();
window.confirm=()=>true;
const fixtureDrafts=new Map(),fixtureDraftWrites=[];
const learningDraft=(kind,chapter,mission)=>{const key=kind+mission;let closed=false;return{read:async()=>fixtureDrafts.get(key)||null,save:state=>{if(!closed){fixtureDraftWrites.push(JSON.parse(JSON.stringify(state)));fixtureDrafts.set(key,JSON.parse(JSON.stringify(state)));}},clear:async()=>{closed=true;fixtureDrafts.delete(key);},close:()=>{closed=true;}};};
${fs.readFileSync(path.join(root,'js/quiz-draft-policy.js'),'utf8').replace(/export /g,'')}
${fs.readFileSync(path.join(root,'js/lesson-narration-text.js'),'utf8')}
${fs.readFileSync(path.join(root,'js/bayani-voice-clips.js'),'utf8')}
${fs.readFileSync(path.join(root,'js/bayani-generated-clips.js'),'utf8')}
${fs.readFileSync(path.join(root,'js/lesson-game-audio.js'),'utf8')}
${fs.readFileSync(path.join(root,'js/adventure-voice.js'),'utf8')}
${fs.readFileSync(path.join(root,'js/bayani-narration-button.js'),'utf8')}
${fs.readFileSync(path.join(root,'js/story-reading-steps.js'),'utf8')}
${fs.readFileSync(path.join(root,'js/lesson-image-viewer.js'),'utf8')}
${fs.readFileSync(path.join(root,'js/mission-quest.js'),'utf8')}
${source}
(()=>{${fs.readFileSync(path.join(root,'js/page-transition.js'),'utf8')};initializeStudentMenu();})();
const tick=()=>new Promise(resolve=>setTimeout(resolve,50)),check=(value,message)=>{if(!value)throw Error(message);};
(async()=>{
 document.body.classList.add('authenticated');await tick();await checkLearningHeader(check);
 check(!storyContent.hidden,'Story did not load: '+(loadFailure||storyError.textContent));
 check(continueStoryButton.disabled&&previousStoryButton.disabled,'Scene requirements bypassed');
 check(document.querySelector('.lesson-goal').textContent.includes('Explain community cooperation'),'Authored mission goal missing before reading');
 check(document.getElementById('missionQuestSteps').hidden,'Competing activity navigation visible');
 check(!storyText.classList.contains('lesson-shelved')&&storyExplore.classList.contains('lesson-shelved'),'Lesson does not start with only the reading activity');
 const flowNext=document.querySelector('.lesson-flow .begin-mission-button'),flowBack=document.querySelector('.lesson-flow .text-button');
 const originalPassage=storyText.querySelector('p').textContent;
 setLanguage('fil');await tick();
 check(flowNext.textContent==='Susunod na pahina'&&sceneProgressText.textContent==='Tagpo 1 sa 2','Filipino reading controls: '+flowNext.textContent+' '+sceneProgressText.textContent);
 check(document.documentElement.lang==='fil'&&storyText.lang==='en','Story and controls need separate language hints');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Filipino story controls overflow');
 check(storyText.querySelector('p').textContent===originalPassage,'Narrated passage changed');
 for(let i=0;i<10&&storyExplore.classList.contains('lesson-shelved');i++){flowNext.click();await tick();}
 check(!storyExplore.classList.contains('lesson-shelved')&&storyText.classList.contains('lesson-shelved'),'Continue did not reveal only the clue activity');
 check(flowNext.disabled,'Clue activity can be skipped before exploration');
 check(document.getElementById('missionBayaniTip').textContent.includes('Buksan ang bawat pahiwatig'),'Bayani did not use real mission requirements');
 check(!document.getElementById('missionMotionToggle')&&document.querySelector('.mission-bayani img')?.src.includes('bayani-explorer-still.svg'),'Bayani remains visible without a pause option');
 const clues=[...storyExploreChoices.querySelectorAll('button')];
 setLanguage('en');
 check(document.getElementById('missionBayaniTip').textContent.includes('Open each clue'),'English tip restore');
 clues[0].click();const countAfterFirst=document.getElementById('storyClueProgress').textContent;
 clues[0].click();check(clues[0].getAttribute('aria-expanded')==='false','Clue did not fold');
 clues[0].click();check(document.getElementById('storyClueProgress').textContent===countAfterFirst,'Reopening changed progress');
 clues.slice(1).forEach(button=>button.click());
 check(storyExploreChoices.querySelectorAll('.story-explore-result:not([hidden])').length===1,'Expanded clues piled up');
 await tick();check(!flowNext.disabled,'Clue completion did not enable Continue');
 flowBack.click();await tick();check(!storyText.classList.contains('lesson-shelved'),'Back did not restore reading');
 for(let i=0;i<12&&storyDecision.classList.contains('lesson-shelved');i++){flowNext.click();await tick();}
 check(!storyDecision.classList.contains('lesson-shelved')&&flowNext.disabled,'Decision activity missing or not gated');
 setLanguage('fil');await tick();
 const decision=[...storyDecisionChoices.querySelectorAll('button')];decision.find(b=>b.textContent.trim()==='Ignore').click();check(continueStoryButton.disabled,'Wrong decision unlocked scene');decision.find(b=>b.textContent.trim()==='Help').click();
 const checks=[...quickCheckChoices.querySelectorAll('button')];checks.find(b=>b.dataset.answer==='Other').click();check(continueStoryButton.disabled,'Wrong quick check unlocked scene');checks.find(b=>b.dataset.answer==='Correct').click();
 check(!continueStoryButton.disabled,'Completed activities did not unlock scene');continueStoryButton.click();check(currentSceneIndex===1&&!previousStoryButton.disabled,'Next scene failed');check(document.activeElement===sceneTitle,'New scene did not receive focus');
 check(document.querySelectorAll('#sceneStops .passed').length===1&&document.querySelectorAll('#sceneStops .here').length===1,'Scene checkpoints lost current position');
 check(!document.getElementById('sceneCelebration').hidden,'First scene completion feedback missing');
 fixtureScenes.forEach((scene,index)=>{fixtureScenes[index]=Object.fromEntries(Object.entries(scene).reverse());});
 await loadStory();check(currentSceneIndex===1,'Firestore field order reset the saved lesson scene');
 previousStoryButton.click();check(currentSceneIndex===0&&!continueStoryButton.disabled,'Previous scene lost completed activities');
 continueStoryButton.click();check(document.getElementById('sceneCelebration').hidden,'Replayed a completed scene celebration');continueStoryButton.click();check(!storyCompleteSection.hidden&&storyReadingCard.hidden,'Story did not finish');
 await tick();
 check(document.documentElement.scrollWidth<=innerWidth+1,'Filipino recap overflows');
 check(quizButton.textContent==='Pumunta sa pagsusulit'&&document.getElementById('lessonQuizBriefing').textContent.includes('3 sa 5 ang tama'),'Filipino completion and passing goal');
 setLanguage('en');
 await tick();check(quizButton.textContent==='Continue to Quiz'&&document.getElementById('lessonQuizBriefing').textContent.includes('3 of 5 correct')&&!quizButton.disabled,'Configured quiz requirements missing');check(!document.getElementById('lessonQuizBriefing').hidden&&document.getElementById('lessonQuizBriefing').textContent.includes('35 XP')&&document.getElementById('lessonQuizBriefing').textContent.includes('3 of 5'),'Briefing lost configured reward or pass target');
 check(document.getElementById('lessonRecap').textContent.includes('Explain community cooperation'),'Firestore objective missing');
 fixtureFailure=true;await loadLessonQuizInfo();check(quizButton.disabled&&!document.getElementById('retryLessonQuizInfo').hidden,'Unavailable quiz not gated');
 fixtureFailure=false;document.getElementById('retryLessonQuizInfo').click();await tick();check(!quizButton.disabled,'Quiz details retry failed');
 const writesBeforeRecap=fixtureDraftWrites.length;
 await loadStory();await tick();
 check(fixtureDraftWrites.slice(writesBeforeRecap).every(state=>state.completed===true),'Recap refresh transiently saved unfinished state');
 check(!storyCompleteSection.hidden&&storyReadingCard.hidden&&!quizButton.disabled,'Completed lesson did not resume recap');
 document.getElementById('reviewCompletedLesson').click();
 check(currentSceneIndex===0&&!storyReadingCard.hidden&&storyCompleteSection.hidden&&!continueStoryButton.disabled,'Review did not preserve valid checks');
 check(quizButton.disabled,'Review left stale quiz entry enabled');
 check(document.documentElement.scrollWidth<=window.innerWidth+1,'Story overflows narrow viewport');
 document.getElementById('mobileMenuButton').click();check(document.querySelector('.sidebar').classList.contains('open'),'Mobile menu did not open');
 auth.currentUser=null;authListener(null);check(storyContent.hidden&&!scenes.length,'Sign-out retained story');
 check(retryStoryLoadButton.hidden,'Signed-out retry visible');
 auth.currentUser={uid:'student'};authListener(auth.currentUser);await tick();
 receivedStoryGuide=null;document.dispatchEvent(new Event('lakbay:request-mission-guide'));check(receivedStoryGuide?.mission.id===missionId&&receivedStoryGuide.user===auth.currentUser,'Story did not share loaded mission with late companion');fixtureFailure=true;await loadStory();check(receivedStoryGuide===null,'Failed story load retained companion');check(!storyError.hidden&&!retryStoryLoadButton.hidden,'Missing load retry');
 fixtureFailure=false;retryStoryLoadButton.click();await tick();check(!storyContent.hidden&&retryStoryLoadButton.hidden,'Retry failed');
 fixtureEmpty=true;await loadStory();check(!storyError.hidden&&!storyLoadPending,'Empty scenes blocked retry');
 fixtureEmpty=false;retryStoryLoadButton.click();await tick();check(!storyContent.hidden,'Empty scenes did not recover');
 let release;fixtureGate=new Promise(resolve=>{release=resolve;});const pending=loadStory();await tick();
 auth.currentUser=null;authListener(null);fixtureGate=null;
 fixtureScenes[0].title='Fresh session scene';
 auth.currentUser={uid:'student'};authListener(auth.currentUser);await tick();
 check(scenes[0].title==='Fresh session scene','Fresh session failed');
 scenes[0].title='Current session marker';release();await pending;
 check(scenes[0].title==='Current session marker','Old same-account response replaced fresh session');
 check(!storyContent.hidden && !storyLoadPending,'A delayed load left the current lesson blocked');
 const navigation=document.querySelector('nav[aria-label="Learning path"]');
 check(navigation&&navigation.querySelector('[aria-current="page"]'),'Current learning activity not labeled');
 check(new URL(navigation.querySelectorAll('a')[1].href).searchParams.get('chapter')==='c1','Learning navigation lost chapter context');
 reviewTopic='trade';fixtureScenes[0].reviewTopics=['trade'];
 await loadStory();check(topicReviewMapped&&scenes.length===1,'Mapped topic did not isolate its teaching scene');
 check(document.getElementById('topicReviewNotice')&&!storyDraftReady,'Topic review missing or overwrites normal draft');
 check(!completedQuickChecks.size,'Reading review cleared understanding checks');
 storyCompleteSection.hidden=false;await loadLessonQuizInfo();check(quizButton.textContent==='Start Topic Practice'&&!quizButton.disabled,'Review completion routes to quiz rather than practice');
 check(new URL(topicPracticeUrl(),'https://example.com').searchParams.get('topic')==='trade','Practice lost reviewed topic');
 fixtureReviewSaveFails=true;reviewSavePending=null;await loadLessonQuizInfo();
 check(!quizButton.disabled&&document.getElementById('lessonQuizRequirements').textContent.includes('could not save'),'Review save failure blocked practice or claimed a saved review');
 const handoff=new URL(topicPracticeUrl(),'https://example.test/');
 check(handoff.searchParams.get('topic')==='trade'&&handoff.searchParams.get('review')==='1','Lesson handoff lost targeted review context');
 fixtureReviewSaveFails=false;
 reviewTopic='not-configured';await loadStory();check(!topicReviewMapped&&scenes.length===fixtureScenes.length&&document.getElementById('topicReviewNotice').textContent.includes('Review the full lesson'),'Unmapped topic pretended to have a scene');
 getCurrentScene().learningHelp={explanation:'Simple explanation <img src=x>',vocabulary:[{term:'Evidence',definition:'Information supporting an idea.'}],example:'A helpful example.',guidingQuestion:'What do the clues show?'};
 resetStoryAiExplanation();check(!storyAiExplainButton.hidden&&!storyAiExplainButton.disabled,'Authored help not available');storyAiExplainButton.click();check(!storyAiExplainResponse.hidden&&storyAiExplainResponse.textContent.includes('What do the clues show?')&&!storyAiExplainResponse.querySelector('img'),'Help unsafe or incomplete');storyAiExplainButton.click();check(storyAiExplainResponse.hidden,'Help does not toggle');delete getCurrentScene().learningHelp;resetStoryAiExplanation();check(storyAiExplainButton.hidden,'Missing help leaves broken button');
 reviewTopic='';
 ${require('./prologue-story-browser.cjs')}
 scenes=${JSON.stringify(require('../data/archaeology-pilot-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')&&w.fields.missionId).map(w=>({id:w.path.split('/')[1],...w.fields})))};
 for(let i=0;i<scenes.length;i++){
  currentSceneIndex=i;displayScene();await tick();
  check(sceneTitle.textContent===scenes[i].title,'Archaeology scene title missing');
  check(!storyText.classList.contains('lesson-shelved')&&storyExplore.classList.contains('lesson-shelved'),'Archaeology scene did not reset to reading');
  check(storyExploreChoices.querySelectorAll('button').length===3,'Archaeology scene missing authored clues');
  check(document.getElementById('lessonUnderstanding').textContent.includes(scenes[i].learningHelp.example),'Authored worked example missing');
  if(i===0){
   document.querySelector('.lesson-image-open').click();check(document.querySelector('.lesson-image-dialog').open,'Scene image cannot be enlarged');
   const imageRect=document.querySelector('.lesson-image-dialog').getBoundingClientRect();
   check(Math.abs(imageRect.left+imageRect.width/2-innerWidth/2)<2&&Math.abs(imageRect.top+imageRect.height/2-innerHeight/2)<2,'Enlarged scene image is not centered in the viewport '+JSON.stringify({rect:imageRect.toJSON(),width:innerWidth,height:innerHeight}));
   check(document.querySelector('.lesson-image-dialog img').src===storySceneImage.src,'Enlarged view shows a different image');
   document.querySelector('.lesson-image-dialog button').click();check(!document.querySelector('.lesson-image-dialog').open,'Scene image cannot be closed');
   await tick();check(document.activeElement===document.querySelector('.lesson-image-open'),'Image viewer did not return focus');
   storySceneImage.click();check(document.querySelector('.lesson-image-dialog').open,'Clicking the image does not open its larger view');
   document.querySelector('.lesson-image-dialog').dispatchEvent(new Event('cancel',{cancelable:true}));await tick();check(!document.querySelector('.lesson-image-dialog').open,'Image viewer cannot be dismissed with Escape/cancel');
  }
  check(['storyDiscovery','storyKeyTerm','historicalInsight'].every(id=>document.getElementById(id)),'Supporting lesson notes lost after a scene change');
  [...storyExploreChoices.querySelectorAll('button')].forEach(button=>button.click());await tick();
  check(/^Page 1 of [1-9]/.test(document.querySelector('.lesson-step-count').textContent),'Archaeology activity label missing');
 }
 const hostile='<img data-attack src=x onerror="window.storyAttack=1"><svg data-attack onload="window.storyAttack=1"></svg>',hostileId='chapter"&mission=forged#'+hostile;
 const longText=Array.from({length:20},(_,i)=>'Sentence '+i+' keeps every original word for this history lesson.').join(' ');
 displayStoryText({content:longText});
 check(storyText.children.length>1&&[...storyText.children].map(p=>p.textContent).join(' ')===longText,'Short reading chunks lost or changed authored sentences');
 const navHost=document.createElement('section');document.body.append(navHost);mountLearningNavigation(navHost,hostile,'?'+new URLSearchParams({chapter:hostileId}));
 const navTarget=new URL(navHost.querySelectorAll('a')[1].href);
 check(navTarget.pathname.endsWith('/mission.html')&&navTarget.searchParams.get('chapter')===hostileId&&[...navTarget.searchParams].length===1&&!navTarget.hash,'Hostile chapter parameter changed learning navigation');
 displayStoryText({content:hostile});check(storyText.textContent===hostile,'Story text lost literal markup');
 for(const imageUrl of ['javascript:window.storyAttack=1','java\\tscript:window.storyAttack=1','data:image/svg+xml,<svg onload=alert(1)>','blob:https://example.test/unsafe','http://external.example/image.png']){
  check(!isSafeImageUrl(imageUrl),'Unsafe image URL accepted: '+imageUrl);
  displaySceneVisual({imageUrl});check(!storySceneImage.hasAttribute('src')&&!storyVisualFallback.hidden,'Unsafe scene image reached the DOM');
  displayStoryExplore({id:'hostile',exploreItems:[{title:hostile,discovery:hostile,icon:hostile,imageUrl}]});check(!storyExploreChoices.querySelector('img'),'Unsafe explore image reached the DOM');
 }
 for(const draft of ${JSON.stringify(require('../data/chapter2-scene-help-migration.json').writes)}){
  const help=draft.fields.learningHelp;getCurrentScene().learningHelp=help;resetStoryAiExplanation();
  check(!storyAiExplainButton.hidden,'Prepared help button missing: '+draft.path);storyAiExplainButton.click();
  check(!storyAiExplainResponse.hidden&&storyAiExplainResponse.textContent.includes(help.explanation)&&storyAiExplainResponse.textContent.includes(help.example)&&storyAiExplainResponse.textContent.includes(help.guidingQuestion),'Prepared worked help did not render: '+draft.path);
  check(help.vocabulary.every(word=>storyAiExplainResponse.textContent.includes(word.definition)),'Prepared vocabulary missing: '+draft.path);
  storyAiExplainButton.click();check(storyAiExplainResponse.hidden,'Prepared help did not close');
 }
 reviewTopic='';scenes=${JSON.stringify(require('../data/balangay-clarity-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<scenes.length;i++){
  currentSceneIndex=i;displayScene();await tick();const scene=scenes[i];
  check(sceneTitle.textContent===scene.title&&storyText.textContent.includes(scene.content.slice(0,20)),'Revised Balangay reading is missing');
  check(storyExploreChoices.querySelectorAll('button').length===3,'Revised Balangay clue count changed');
  check(document.getElementById('lessonUnderstanding').textContent.includes(scene.learningHelp.example),'Revised Balangay worked example missing');
  check([...storyDecisionChoices.querySelectorAll('button')].some(button=>button.textContent.trim()===scene.decisionCorrectAnswer),'Revised Balangay decision answer lost');
  check(scene.learningHelp.vocabulary.every(word=>document.getElementById('lessonUnderstanding').textContent.includes(word.definition)),'Revised Balangay vocabulary missing');
 }
 check(document.documentElement.scrollWidth<=innerWidth+1,'Revised Balangay content overflows viewport');
 scenes=${JSON.stringify(require('../data/chapter3-learning-clarity-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<scenes.length;i++){currentSceneIndex=i;displayScene();await Promise.resolve();const scene=scenes[i];check(sceneTitle.textContent===scene.title&&storyText.textContent.includes(scene.content.slice(0,20)),'Chapter 3 revised reading missing');check(storyExploreChoices.querySelectorAll('button').length===3,'Chapter 3 clues missing');check(document.getElementById('lessonUnderstanding').textContent.includes(scene.learningHelp.example),'Chapter 3 worked example missing');check([...storyDecisionChoices.querySelectorAll('button')].some(b=>b.textContent.trim()===scene.decisionCorrectAnswer),'Chapter 3 decision key lost');}
 check(isSafeImageUrl('https://example.test/image.png')&&isSafeImageUrl('../assets/story/safe.svg'),'Valid authored image URL rejected');
 scenes=${JSON.stringify(require('../data/chapter4-learning-clarity-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<scenes.length;i++){currentSceneIndex=i;displayScene();await Promise.resolve();const scene=scenes[i];check(sceneTitle.textContent===scene.title&&storyText.textContent.includes(scene.content.slice(0,20)),'Chapter 4 revised reading missing');check(storyExploreChoices.querySelectorAll('button').length===3,'Chapter 4 clue count changed');check(document.getElementById('lessonUnderstanding').textContent.includes(scene.learningHelp.example),'Chapter 4 worked example missing');check([...storyDecisionChoices.querySelectorAll('button')].some(b=>b.textContent.trim()===scene.decisionCorrectAnswer),'Chapter 4 decision answer lost');}
 scenes=${JSON.stringify(require('../data/chapter6-learning-clarity-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<scenes.length;i++){currentSceneIndex=i;displayScene();await Promise.resolve();const scene=scenes[i];check(sceneTitle.textContent===scene.title&&storyText.textContent.includes(scene.content.slice(0,20)),'Chapter 6 revised reading missing');check(storyExploreChoices.querySelectorAll('button').length===3,'Chapter 6 clue count changed');check(document.getElementById('lessonUnderstanding').textContent.includes(scene.learningHelp.example),'Chapter 6 worked example missing');check([...storyDecisionChoices.querySelectorAll('button')].some(b=>b.textContent.trim()===scene.decisionCorrectAnswer),'Chapter 6 decision answer lost');}
 scenes=${JSON.stringify(require('../data/chapter7-learning-clarity-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<scenes.length;i++){currentSceneIndex=i;displayScene();await Promise.resolve();const scene=scenes[i];check(sceneTitle.textContent===scene.title&&storyText.textContent.includes(scene.content.slice(0,20)),'Chapter 7 revised reading missing');check(storyExploreChoices.querySelectorAll('button').length===3,'Chapter 7 clue count changed');check(document.getElementById('lessonUnderstanding').textContent.includes(scene.learningHelp.example),'Chapter 7 worked example missing');check([...storyDecisionChoices.querySelectorAll('button')].some(b=>b.textContent.trim()===scene.decisionCorrectAnswer),'Chapter 7 decision answer lost');}
 scenes=${JSON.stringify(require('../data/chapter5-mission1-learning-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<scenes.length;i++){currentSceneIndex=i;displayScene();await Promise.resolve();const scene=scenes[i];check(sceneTitle.textContent===scene.title&&storyText.textContent.includes(scene.content.slice(0,20)),'Chapter 5 Mission 1 revised reading missing');check(storyExploreChoices.querySelectorAll('button').length===3,'Chapter 5 Mission 1 clue count changed');check(document.getElementById('lessonUnderstanding').textContent.includes(scene.learningHelp.example),'Chapter 5 Mission 1 worked example missing');check([...storyDecisionChoices.querySelectorAll('button')].some(b=>b.textContent.trim()===scene.decisionCorrectAnswer),'Chapter 5 Mission 1 decision answer lost');}
 scenes=${JSON.stringify(require('../data/chapter5-mission4-learning-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<scenes.length;i++){currentSceneIndex=i;displayScene();await Promise.resolve();const scene=scenes[i];check(sceneTitle.textContent===scene.title&&storyText.textContent.includes(scene.content.slice(0,20)),'Chapter 5 Mission 4 revised reading missing');check(storyExploreChoices.querySelectorAll('button').length===3,'Chapter 5 Mission 4 clue count changed');check(document.getElementById('lessonUnderstanding').textContent.includes(scene.learningHelp.example),'Chapter 5 Mission 4 worked example missing');check([...storyDecisionChoices.querySelectorAll('button')].some(b=>b.textContent.trim()===scene.decisionCorrectAnswer),'Chapter 5 Mission 4 decision answer lost');}
 scenes=${JSON.stringify(require('../data/chapter5-mission3-learning-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<scenes.length;i++){currentSceneIndex=i;displayScene();await Promise.resolve();const scene=scenes[i];check(sceneTitle.textContent===scene.title&&storyText.textContent.includes(scene.content.slice(0,20)),'Chapter 5 Mission 3 revised reading missing');check(storyExploreChoices.querySelectorAll('button').length===3,'Chapter 5 Mission 3 clue count changed');check(document.getElementById('lessonUnderstanding').textContent.includes(scene.learningHelp.example),'Chapter 5 Mission 3 worked example missing');check([...storyDecisionChoices.querySelectorAll('button')].some(b=>b.textContent.trim()===scene.decisionCorrectAnswer),'Chapter 5 Mission 3 decision answer lost');}
 scenes=${JSON.stringify(require('../data/chapter5-mission2-learning-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<scenes.length;i++){currentSceneIndex=i;displayScene();await Promise.resolve();const scene=scenes[i];check(sceneTitle.textContent===scene.title&&storyText.textContent.includes(scene.content.slice(0,20)),'Chapter 5 Mission 2 revised reading missing');check(storyExploreChoices.querySelectorAll('button').length===3,'Chapter 5 Mission 2 clue count changed');check(document.getElementById('lessonUnderstanding').textContent.includes(scene.learningHelp.example),'Chapter 5 Mission 2 worked example missing');check([...storyDecisionChoices.querySelectorAll('button')].some(b=>b.textContent.trim()===scene.decisionCorrectAnswer),'Chapter 5 Mission 2 decision answer lost');}

 scenes=${JSON.stringify(require('../data/content-quality-fixes-migration.json').writes.filter(w=>w.path.startsWith('storyScenes/')).filter((w,i)=>w.path.endsWith('-scene6')||i<8).map(w=>({id:w.path.split('/')[1],...w.expected,...w.fields})))};
 for(let i=0;i<scenes.length;i++){currentSceneIndex=i;displayScene();await Promise.resolve();check(sceneTitle.textContent===scenes[i].title&&storyText.textContent.includes(scenes[i].content.slice(0,20)),'Quality-fix reading did not render');}
 await tick();check(!document.querySelector('[data-attack]')&&window.storyAttack===undefined,'Story or learning navigation interpreted hostile markup');
 document.getElementById('result').textContent='PASS: interactive lesson, previous/next, completion, layout, load/empty-scene retry, session recovery, hostile navigation/text and unsafe image URLs';
})().catch(error=>{document.getElementById('result').textContent='FAIL: '+error.message;});
`;
html=html.replace('</head>','<style>'+style+'</style></head>').replace('</body>','<output id="result">RUNNING</output><script type="module">'+script+'</script></body>');
const file=path.join(temp,'story.html');fs.writeFileSync(file,html);
const result=spawnSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless','--disable-gpu','--no-first-run','--no-default-browser-check',process.argv.includes('--mobile')?'--window-size=390,844':'--window-size=1366,900','--user-data-dir='+path.join(temp,'browser'),'--dump-dom','--virtual-time-budget=4000','file:///'+file.replaceAll('\\','/')+'?chapter=c1&mission=m1'],{encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024,windowsHide:true});
if(result.error)throw result.error;const match=result.stdout.match(/<output id="result">([^<]+)<\/output>/);console.log(match?.[1]||'FAIL: no browser result');process.exitCode=match?.[1].startsWith('PASS:')?0:1;
