import {chapterArtworkFor,createChapterBadgeArtwork} from './chapter-artwork.js';
import {studentLoadMessage} from './student-status.js';
﻿import {auth,db} from './firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js';
import {collection,getDocs,query,where} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {journeyProgressDetails,resolveStudentJourney,renderStudentJourney} from './student-journey.js';
import {buildJourneyPath} from './journey-path.js';
import {missionTopicStates} from './mission-review.js';
import {reviewQuestionSnapshot} from './review-question-catalog.js';
import {instructionalSnapshot} from './instructional-snapshot.js';
import {passportEntries,renderPassport} from './lakbay-passport.js';
import {learningCommunityState,renderLearningCommunity} from './learning-community.js';

const page=document.getElementById('journeyPageContent'),status=document.getElementById('journeyPageStatus');
const stats = document.getElementById('journeyStats');
const exploreButton=document.getElementById('journeyExplore');
const startLink=document.getElementById('journeyStart');
const welcome=document.getElementById('journeyWelcome');
const milestone=document.getElementById('journeyMilestone');
const journeyLinks=document.getElementById('journeyLinks');
function positionExplore(){
    const button=exploreButton.getBoundingClientRect();
    if(button.bottom<0||button.top>window.innerHeight){
        closeExplore();
        return;
    }
    const gap=10;
    const width=Math.min(304,document.documentElement.clientWidth-2*gap);
    const below=window.innerHeight-button.bottom-gap*2;
    const above=button.top-gap*2;
    const upwards=below<300&&above>below;
    Object.assign(journeyLinks.style,{
        width:width+'px',
        left:Math.max(gap,Math.min(button.left,document.documentElement.clientWidth-width-gap))+'px',
        maxHeight:Math.max(0,upwards?above:below)+'px',
        top:upwards?'auto':button.bottom+gap+'px',
        bottom:upwards?window.innerHeight-button.top+gap+'px':'auto'
    });
}
if(journeyLinks.showPopover){
    journeyLinks.addEventListener('beforetoggle',event=>{
        const open=event.newState==='open';
        exploreButton.setAttribute('aria-expanded',String(open));
        if(open){
            positionExplore();
            window.addEventListener('resize',positionExplore);
            document.addEventListener('scroll',positionExplore,true);
        }else{
            window.removeEventListener('resize',positionExplore);
            document.removeEventListener('scroll',positionExplore,true);
        }
    });
}else{
    exploreButton.addEventListener('click',()=>{
        exploreButton.setAttribute('aria-expanded',String(exploreButton.getAttribute('aria-expanded')!=='true'));
    });
}
function closeExplore(){
    journeyLinks.hidePopover?.();
    exploreButton.setAttribute('aria-expanded','false');
}
journeyLinks.addEventListener('click',event=>{
    if(event.target.closest('a'))closeExplore();
});
exploreButton.parentElement.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&exploreButton.getAttribute('aria-expanded')==='true'){
        closeExplore();
        exploreButton.focus();
    }
});
let generation=0;
function text(tag,value,className) {const node=document.createElement(tag);node.textContent=value;if(className)node.className=className;return node;}
function pathLink(label,url) {const node=text('a',label,'text-button');node.href=url;return node;}
function renderTopicStatuses(container,topics,chapterByMission,hasQuiz){
    container.replaceChildren();
    if(!topics.length){
        const empty=text('div','','journal-review-empty');
        empty.append(text('strong',hasQuiz?'You’re all caught up!':'Your practice starts after a quiz'),
            text('p',hasQuiz?'Keep exploring. You can revisit any finished mission.':'Finish your first mission quiz to see which topics to try again.'));
        container.append(empty);
        return;
    }
    const labels={'review-needed':'Read again','lesson-revisited':'Ready to practice','practising':'Keep going','practice-goal-reached':'Practice goal reached'};
    const goals=text('details','','journey-goals');
    const finished=topics.filter(topic=>topic.state==='practice-goal-reached').length;
    goals.append(text('summary','Practice goals reached ('+finished+')'));
    for(const topic of topics){
        const chapter=chapterByMission.get(topic.missionId);if(!chapter)continue;
        const card=document.createElement('article');card.className='journey-topic-card';card.dataset.state=topic.state;
        const stage=text('span',labels[topic.state]||'Review the lesson','journey-topic-stage');
        const heading=text('h3',topic.label||topic.topic);
        const message=topic.state==='practice-goal-reached'
            ? 'You met this topic’s practice goal. Return later to check what you remember.'
            : topic.state==='practising'?'Try another question when you’re ready.'
            : topic.state==='lesson-revisited'?'You read the story again. Try a question to see what you remember.'
            : 'Read this part of the story again, then try a practice question.';
        const action=topic.state==='review-needed'||topic.state==='practice-goal-reached'
            ? pathLink('Revisit Story','story.html?'+new URLSearchParams({chapter,mission:topic.missionId,reviewTopic:topic.topic}))
            : pathLink('Practice this topic','practice.html?'+new URLSearchParams({chapter,mission:topic.missionId,topic:topic.topic,review:'1'}));
        const actions=text('div','','journal-topic-actions');
        action.classList.add('journal-topic-primary');
        actions.append(action,pathLink('Practice with Bayani','bayani-ai.html?'+new URLSearchParams({chapter,mission:topic.missionId,topic:topic.topic,label:topic.label||topic.topic})));
        card.append(stage,heading,text('p',message),actions);
        (topic.state==='practice-goal-reached'?goals:container).append(card);
    }
    if(finished)container.append(goals);
}
function renderPath(groups,state) {
    const path=document.getElementById('journeyPath');path.replaceChildren();
    if(!groups.length){path.append(text('p','Your learning path is being prepared. Open the Chapter Map to see available lessons.'));return;}
    for(const era of groups) {
        const section=document.createElement('section');section.className='journey-era';
        const eraHeading=document.createElement('h3');eraHeading.append(text('span',era.title||era.name||'Historical era'));
        if(era.id)eraHeading.append(pathLink('View Era','era.html?'+new URLSearchParams({era:era.id})));
        section.append(eraHeading);
        if(!era.accessible)section.append(text('p',era.unlockMessage||'Complete the required chapters in the previous era to unlock new lessons. Completed lessons remain available for review.','journey-era-requirement'));
        for(const [chapterIndex, chapter] of era.chapters.entries()) {
            const currentChapter=chapter.id===state.chapter?.id;
            const details=document.createElement('details');details.className='journey-chapter';details.dataset.state=!chapter.ready?'preparing':chapter.completed?'complete':!chapter.accessible?'locked':currentChapter?'current':'available';details.open=chapter.id===(state.chapter?.id||state.completion?.latestChapter?.id);
            const summary=document.createElement('summary');
            const heading=text('span',chapter.title||'Historical chapter','journey-chapter-name');
            const label=!chapter.ready?'Preparing':chapter.completed?'Completed':!chapter.accessible?'Locked':chapter.id===state.chapter?.id?'Current chapter':'Available';
            const chapterState=chapter.completed?'is-complete':!chapter.accessible?'is-locked':currentChapter?'is-current':'is-available';
            const progress = chapter.missions.length
                ? `${chapter.completedMissions} of ${chapter.missions.length} ${chapter.missions.length===1?'mission':'missions'} finished` : '';
            const summaryCopy = text('span', '', 'journey-chapter-summary-copy');
            summaryCopy.append(heading);
            if (chapter.ready && !chapter.accessible) {
                const prerequisite = era.accessible && era.chapters.slice(0, chapterIndex)
                    .find(previous => previous.ready && previous.requiredForProgression !== false && !previous.completed);
                const requirement = prerequisite?.title ? `To unlock, finish “${prerequisite.title}”.`
                    : era.accessible ? 'To unlock, finish the required earlier chapters.'
                    : 'To unlock, finish the requirements for this era.';
                summaryCopy.append(text('small', requirement, 'journey-chapter-count journey-chapter-lock-hint'));
            } else if (progress) {
                const meter = document.createElement('progress');
                meter.className = 'journey-chapter-progress-meter';
                meter.max = chapter.missions.length;
                meter.value = chapter.completedMissions;
                meter.setAttribute('aria-hidden', 'true');
                summaryCopy.append(text('small',progress,'journey-chapter-count'), meter);
            }
            const artwork = createChapterBadgeArtwork(chapter.id);
            artwork.querySelector('img').loading = 'lazy';
            const stateBadge = text('span', label, 'journey-state journey-chapter-state ' + chapterState);
            if (label === 'Locked') {
                const lockIcon = text('span', '', 'interface-icon interface-icon--lock');
                lockIcon.setAttribute('aria-hidden', 'true');
                stateBadge.prepend(lockIcon);
            }
            summary.append(artwork, summaryCopy, stateBadge);
            if (details.dataset.state === 'current') {
                summary.setAttribute('aria-current', 'step');
                if (path.childElementCount || chapterIndex > 0) {
                    const jump = text('button', 'Go to my chapter', 'journey-find-chapter');
                    jump.type = 'button';
                    jump.addEventListener('click', () => {
                        details.open = true;
                        summary.focus({preventScroll:true});
                        summary.scrollIntoView({block:'start'});
                    });
                    path.prepend(jump);
                }
            }
            details.append(summary);
            const body=document.createElement('div');body.className='journey-chapter-body';
            if(!chapter.ready)body.append(text('p','This chapter is being prepared.'));
            const list=document.createElement('ol');list.className='journey-missions';
            for(const [index, mission] of chapter.missions.entries()) {
                const item=document.createElement('li');const current=mission.id===state.mission?.id;item.dataset.state=mission.completed?'complete':!mission.accessible?'locked':current?'current':'available';
                const copy=document.createElement('div');copy.append(text('h4',mission.title||'Historical mission'));
                copy.append(text('span',mission.completed?'Finished':!mission.accessible?'Locked':current?(state.draft || state.attempt ? 'In progress' : 'Up next'):'Available','journey-mission-status'));
                if (!mission.accessible && chapter.accessible) {
                    const prerequisite = chapter.missions.slice(0,index).find(previous => !previous.completed);
                    if (prerequisite) copy.append(text('small', `Finish ${prerequisite.title || 'the earlier mission'} first.`, 'journey-chapter-count'));
                }
                item.append(copy);
                if (mission.accessible) {
                    const label = mission.completed ? 'Review Story'
                        : current ? state.storyDraft ? 'Resume Story' : 'Read Mission Story'
                        : 'Open Story';
                    item.append(pathLink(label, 'story.html?' + new URLSearchParams({chapter:chapter.id,mission:mission.id})));
                }
                list.append(item);
            }
            body.append(list);
            if(!chapter.missions.length&&chapter.ready)body.append(text('p','Missions for this chapter are being prepared.'));
            const challenge=document.createElement('div');challenge.className='journey-challenge';
            const challengeHeading = text('strong', '', 'journey-challenge-heading');
            const trophy = text('span', '', 'interface-icon interface-icon--trophy');
            trophy.setAttribute('aria-hidden', 'true');
            challengeHeading.append(trophy, 'Chapter challenge');
            challenge.append(challengeHeading);
            if(chapter.challengeAccessible)challenge.append(pathLink(chapter.completed?'Replay Challenge':'Open Challenge','chapter-challenge.html?'+new URLSearchParams({chapter:chapter.id})));
            else challenge.append(text('span',!chapter.challenge?'Challenge being prepared.':!chapter.accessible?'Unlock this chapter before taking its challenge.':'Complete all missions in this chapter to unlock.'));
            body.append(challenge);details.append(body);section.append(details);
        }
        path.append(section);
    }
}
// Visual enrichment only; all access and next-action routes come from the existing state.
function decorateExplorerJournal(state){
 const host=document.getElementById('journeyNextAction');
 const action=host.querySelector('a.journey-action-button');
 if(action){
  startLink.href=action.getAttribute('href');
  startLink.textContent=action.textContent;
  startLink.hidden=false;
 }
 if(state.kind==='complete')welcome.textContent='You finished your journey! Look back at what you’ve learned.';
 else if(state.kind==='challenge')welcome.textContent='Ready for the chapter challenge? '+state.chapter.title;
 else if(state.mission?.title)welcome.textContent=(state.started||state.draft||state.attempt?'Up next • ':'Your first mission • ')+state.mission.title;
 const alternatives=host.querySelectorAll('.journey-review-link');
 if(alternatives.length){
  const menu=text('details','','journey-alternatives');
  menu.append(text('summary','More ways to learn'),...alternatives);
  host.querySelector('.journey-details').append(menu);
 }

 if (state.chapter) {
  const artwork = text('div', '', 'journal-next-art');
  artwork.setAttribute('aria-hidden', 'true');
  const image = document.createElement('img');
  image.alt = '';
  const fallback = '../assets/atlas/archive.svg';
  image.src = chapterArtworkFor(state.chapter.id)?.src || fallback;
  image.addEventListener('error', () => { image.src = fallback; }, {once: true});
  const compass = text('span', '', 'journal-next-compass');
  compass.append(text('span', '', 'interface-icon interface-icon--compass'));
  artwork.append(image, compass);
  const card = host.querySelector('.journey-checkpoint-card');
  const chapter = card?.querySelector('.journey-chapter-label');
  if (!chapter) {
   host.append(artwork);
   return;
  }

  // Keep the chapter illustration beside the recommendation, independent of progress and extra links.
  const destination = text('div', '', 'journey-destination');
  const guide = text('div', '', 'journey-destination-guide');
  const view = text('div', '', 'journey-destination-view');
  view.append(artwork, chapter);
  for (const child of [...card.children]) {
   if (child.matches('.journey-progress-breakdown,.journey-alternatives,.lp-status-panel,button')) continue;
   guide.append(child);
  }
  if (action && guide.contains(action)) guide.append(action);
  destination.append(guide, view);
  card.prepend(destination);
 }
}
function renderOverallProgress(groups, state, missionHref, village) {
    const published = groups.flatMap(era => era.chapters.filter(chapter => chapter.ready));
    const missions = published.flatMap(chapter => chapter.missions);
    const missionsDone = missions.filter(mission => mission.completed).length;
    document.getElementById('journeyMissionCount').textContent = missions.length
        ? `${missionsDone} of ${missions.length} ${missions.length===1?'mission':'missions'} done` : 'Missions coming soon';
    const nextPlace = village.stations.find(place=>!place.unlocked);
    const remaining = nextPlace?.required - village.count;
    document.getElementById('journeyUnlockGoal').textContent = !village.total ? ''
        : nextPlace ? `${remaining} more ${remaining===1?'mission':'missions'} to unlock ${nextPlace.title}.`
        : 'You unlocked every place in History Village!';
    const overall = document.getElementById('journeyOverallPercent');
    const percent = missions.length ? Math.floor(missionsDone / missions.length * 100) : 0;
    overall.textContent = missions.length ? `${percent}%` : '—';
    overall.parentElement.style.setProperty('--journey-score-fill', `${percent}%`);

    const done = published.filter(chapter => chapter.completed).length;
    const meter = document.getElementById('journeyChapterTotalMeter');
    meter.hidden = !published.length;
    meter.max = published.length || 1;
    meter.value = done;
    document.getElementById('journeyChapterCount').textContent = published.length
        ? `${done} of ${published.length} ${published.length===1?'chapter':'chapters'} done` : 'Chapters coming soon';
    document.getElementById('journeyChapterPercent').textContent = published.length ? Math.floor(done/published.length*100)+'%' : '';
    document.getElementById('journeyChapterGoal').textContent = !published.length ? ''
        : done===published.length ? 'You finished every chapter!'
        : state.kind==='challenge' ? 'Your chapter challenge is ready!'
        : 'Pass a chapter challenge to earn a passport stamp.';

    const details = document.getElementById('journeyProgressDetails');
    details.replaceChildren();
    const era = groups.find(group => group.chapters.some(chapter => chapter.id === state.chapter?.id && chapter.ready));
    const chapter = era?.chapters.find(item => item.id === state.chapter?.id);
    document.getElementById('journeyProgressDetailSection').hidden = !chapter;
    if (!chapter) return;

    function addDetail(label, iconName, title, summary, meter, percentLabel = '', href) {
        const row = text('div', '', 'journey-progress-detail');
        const term = text('dt', '');
        const icon = text('span', '', 'interface-icon interface-icon--' + iconName);
        icon.setAttribute('aria-hidden', 'true');
        term.append(icon, label);
        const value = text('dd', '');
        const heading = text('strong', title);
        if (href) {
            const link = text('a', title, 'journey-current-mission-link');
            link.href = href;
            heading.replaceChildren(link);
        }
        value.append(heading, text('span', summary));
        if (meter?.max) {
            const percent = Math.floor(meter.value / meter.max * 100);
            value.classList.add('journey-detail-with-meter');
            value.append(text('span', `${percent}%${percentLabel ? ' ' + percentLabel : ''}`, 'journey-detail-percent'));
            const bar = document.createElement('progress');
            bar.max = meter.max;
            bar.value = meter.value;
            bar.setAttribute('aria-hidden', 'true');
            value.append(bar);
        }
        row.append(term, value);
        details.append(row);
    }
    const chapters = era.chapters.filter(item => item.ready);
    const finished = chapters.filter(item => item.completed).length;
    addDetail('Current era', 'compass', era.title || era.name || 'Learning chapters',
        `${finished} of ${chapters.length} chapters done`, {value: finished, max: chapters.length});

    const total = chapter.missions.length;
    const completed = chapter.completedMissions;
    const missionCount = total ? `${completed} of ${total} missions done` : 'Missions are coming soon';
    const chapterProgress = total && completed === total && chapter.challengeAccessible
        ? `${missionCount}. Chapter challenge ready.` : missionCount;
    addDetail('Current chapter', 'landmark', chapter.title || 'Historical chapter', chapterProgress, {value: completed, max: total});

    if (state.mission) {
        const progress = journeyProgressDetails(state);
        addDetail('Current mission', 'book-open', state.mission.title || 'Historical mission',
            progress.meter ? [progress.position, progress.pageLabel].filter(Boolean).join(' · ') : progress.position,
            progress.meter, 'of story', missionHref);
    }
}

function showCollectionProgress(uid,stamps,village){
    const places=village.stations.filter(place=>place.unlocked);
    const stamp=document.querySelector('#passportStamps .passport-stamp-copy');
    if(stamp&&stamps[0]?.date)stamp.prepend(text('span','Latest stamp','journey-stamp-label'));
    if(!village.total)return;
    // The first visit establishes a baseline. A reload should never replay an award.
    const key='lakbay:journey-milestones:'+uid;
    try{
        const seen=JSON.parse(localStorage.getItem(key)||'null');
        const stampCount=stamps.length,placeCount=places.length;
        localStorage.setItem(key,JSON.stringify({
            stamps:Math.max(seen?.stamps||0,stampCount),places:Math.max(seen?.places||0,placeCount)
        }));
        if(!seen||!Number.isInteger(seen.places)||!Number.isInteger(seen.stamps))return;
        const news=[];
        if(stampCount>seen.stamps)news.push(stampCount-seen.stamps===1?'You earned a new stamp!':'You earned '+(stampCount-seen.stamps)+' new stamps!');
        if(placeCount>seen.places)news.push('You unlocked '+places.at(-1).title+'!');
        if(news.length){
            milestone.href=stampCount>seen.stamps?'#journeyCollections':'#learningCommunityPanel';
            milestone.textContent=news.join(' ')+' See my collection →';
            milestone.hidden=false;
        }
    }catch{ /* Progress still works when browser storage is unavailable. */ }
}

async function loadJourneyPage() {
    const user=auth.currentUser,request=++generation;const current=()=>request===generation&&auth.currentUser?.uid===user?.uid;
    page.hidden=true;stats.hidden=true;status.textContent=user?'Loading your saved journey...':'Sign in to view your journey.';
    startLink.hidden=true;startLink.href='#nextStepTitle';startLink.textContent='Next step';
    welcome.textContent='See what you’ve finished and what to do next.';
    milestone.hidden=true;milestone.textContent='';
    const nextAction=document.getElementById('journeyNextAction');
    nextAction.replaceChildren(text('p',user?'Finding your next activity from your saved progress...':'Sign in to see your next activity.'));
    nextAction.setAttribute('aria-busy',String(Boolean(user)));
    if(!user)return;
    try {
        const names=['chapters','eras','missions','chapterChallenges','studentChapterProgress','studentProgress','studentQuizAttempts','studentLearningDrafts','studentPracticeProgress','practiceQuestions','studentReviewEvents'];
        const results=await Promise.allSettled(names.map(name=>name==='practiceQuestions'?Promise.resolve({docs:[]}):name.startsWith('student')
            ? getDocs(query(collection(db,name),where('userId','==',user.uid)))
            : instructionalSnapshot(name,()=>getDocs(collection(db,name)))));
        if(!current())return;
        const failure=results.slice(0,7).find(r=>r.status==='rejected');if(failure)throw failure.reason;
        if(results[8].status==='fulfilled'){
            try{results[9]={status:'fulfilled',value:await reviewQuestionSnapshot(user.uid,
                results[6].value.docs.map(d=>({...d.data(),id:d.id})),results[8].value.docs.map(d=>({...d.data(),id:d.id})),missionId=>
                    getDocs(query(collection(db,'practiceQuestions'),where('missionId','==',missionId))))};}
            catch(reason){results[9]={status:'rejected',reason};}
        }else results[9]={status:'rejected',reason:results[8].reason};
        if(!current())return;
        const rows=index=>results[index].status==='fulfilled'?results[index].value.docs.map(d=>({...d.data(),id:d.id})):[];
        const [chapters,eras,missions,challenges,chapterProgress,missionProgress,attempts,drafts,practiceSessions,questions,reviewEvents]=results.map((_,i)=>rows(i));
        const data={userId:user.uid,chapters,eras,missions,challenges,chapterProgress,missionProgress,attempts,drafts,practiceSessions};
        const reviewAvailable=results[8].status==='fulfilled'&&results[9].status==='fulfilled'&&results[10].status==='fulfilled';
        const groups=buildJourneyPath(data),chapterRows=groups.flatMap(g=>g.chapters),missionRows=chapterRows.flatMap(c=>c.missions);
        const accessible=new Map(missionRows.filter(m=>m.accessible).map(m=>[m.id,m.chapterId]));
        const topicStates=reviewAvailable?missionTopicStates(attempts.filter(a=>a.userId===user.uid),practiceSessions.filter(p=>p.userId===user.uid),questions,reviewEvents).filter(topic=>accessible.has(topic.missionId)):undefined;
        const review=topicStates?.filter(topic=>topic.state!=='practice-goal-reached');
        const state=resolveStudentJourney({...data,reviewTopics:review});state.optionalGuidanceUnavailable=results.slice(7).some(r=>r.status==='rejected');
        state.storyProgressUnavailable = results[7].status === 'rejected';
        renderStudentJourney(nextAction,state,loadJourneyPage,{showProgress:true});
        renderPath(groups,state);
        const stamps=passportEntries(groups,chapterProgress,user.uid);
        const village=learningCommunityState(groups,missionProgress,user.uid);
        renderPassport(document.getElementById('passportStamps'),stamps,createChapterBadgeArtwork);
        renderLearningCommunity(
            document.getElementById('learningCommunity'),
            village,
            state,
            nextAction.querySelector('a.journey-action-button')
        );
        decorateExplorerJournal(state);
        renderOverallProgress(groups, state, nextAction.querySelector('a.journey-action-button')?.getAttribute('href'),village);
        const reviewPanel=document.getElementById('journeyReviewTopics');
        if(reviewAvailable)renderTopicStatuses(reviewPanel,topicStates,accessible,attempts.length>0);
        else {reviewPanel.replaceChildren(text('p','We could not load your review topics. You can still continue your mission.'));}
        status.textContent=state.optionalGuidanceUnavailable?'You can still open your chapters. Some progress or review details could not load.':'';
        showCollectionProgress(user.uid,stamps,village);
        stats.hidden=false;page.hidden=false;
    } catch(error) {
        if(!current())return;
        startLink.hidden=true;startLink.href='#nextStepTitle';
        console.warn('Journey page unavailable:',error);status.textContent=studentLoadMessage(error,'We could not load your journey. Choose Retry Loading Journey to try again.');
        renderStudentJourney(nextAction,{kind:'error'},loadJourneyPage);
    } finally {if(current()){nextAction.setAttribute('aria-busy','false');}}
}
onAuthStateChanged(auth,()=>{
    generation++;page.hidden=true;
    for(const id of ['journeyNextAction','journeyPath','journeyReviewTopics','passportStamps','learningCommunity'])document.getElementById(id)?.replaceChildren();
    loadJourneyPage();
});
window.addEventListener('pageshow',event=>{if(event.persisted)loadJourneyPage();});
