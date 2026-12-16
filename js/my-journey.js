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
let generation=0;
function text(tag,value,className) {const node=document.createElement(tag);node.textContent=value;if(className)node.className=className;return node;}
function pathLink(label,url) {const node=text('a',label,'text-button');node.href=url;return node;}
function renderTopicStatuses(container,topics,chapterByMission){
    container.replaceChildren();
    if(!topics.length){
        const empty=text('div','','journal-review-empty');
        empty.append(text('strong','No topics to revisit right now'),
            text('p','Keep exploring. New suggestions will appear as you complete quizzes and practice.'));
        container.append(empty);
        return;
    }
    const labels={'review-needed':'Review the lesson','lesson-revisited':'Lesson revisited','practising':'Building understanding','practice-goal-reached':'Practice goal reached'};
    for(const topic of topics){
        const chapter=chapterByMission.get(topic.missionId);if(!chapter)continue;
        const card=document.createElement('article');card.className='journey-topic-card';card.dataset.state=topic.state;
        const stage=text('span',labels[topic.state]||'Review the lesson','journey-topic-stage');
        const heading=text('h3',topic.label||topic.topic);
        const message=topic.state==='practice-goal-reached'
            ? 'You met this topic’s practice goal. Return later to check what you remember.'
            : topic.state==='practising'?'You have started practising this topic. Keep going at your own pace.'
            : topic.state==='lesson-revisited'?'You revisited the story. Try practice to check your understanding.'
            : 'Your saved quiz or practice suggests another look at this topic.';
        const action=topic.state==='review-needed'||topic.state==='practice-goal-reached'
            ? pathLink('Revisit Story','story.html?'+new URLSearchParams({chapter,mission:topic.missionId,reviewTopic:topic.topic}))
            : pathLink('Practise This Topic','practice.html?'+new URLSearchParams({chapter,mission:topic.missionId,topic:topic.topic,review:'1'}));
        const actions=text('div','','journal-topic-actions');
        action.classList.add('journal-topic-primary');
        actions.append(action,pathLink('Practise with Bayani','bayani-ai.html?'+new URLSearchParams({chapter,mission:topic.missionId,topic:topic.topic,label:topic.label||topic.topic})));
        card.append(stage,heading,text('p',message),actions);
        container.append(card);
    }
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
                ? `${chapter.completedMissions} of ${chapter.missions.length} missions finished` : '';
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
function decorateExplorerJournal(state,user){
 const message=document.querySelector('.journey-page-heading .adventure-tagline');
 if(message)message.textContent=user.displayName?user.displayName.split(' ')[0]+', continue your discoveries.':'Your next adventure awaits.';
 const host=document.getElementById('journeyNextAction');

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
  host.append(artwork);
 }
}
function renderProgressStop(countId, meterId, percentId, label, finished, total) {
    const count = document.getElementById(countId);
    const meter = document.getElementById(meterId);
    count.textContent = total ? `${finished} of ${total} ${label} done` : 'Coming soon';
    meter.hidden = total === 0;
    meter.max = total || 1;
    meter.value = finished;
    document.getElementById(percentId).textContent = total ? `${Math.floor(finished / total * 100)}%` : '';
}

function renderOverallProgress(groups, state, missionHref) {
    const published = groups.flatMap(era => era.chapters.filter(chapter => chapter.ready));
    const missions = published.flatMap(chapter => chapter.missions);
    const missionsDone = missions.filter(mission => mission.completed).length;
    renderProgressStop('journeyMissionCount', 'journeyOverallMeter', 'journeyMissionPercent', 'missions',
        missionsDone, missions.length);
    const overall = document.getElementById('journeyOverallPercent');
    const percent = missions.length ? Math.floor(missionsDone / missions.length * 100) : 0;
    overall.textContent = missions.length ? `${percent}%` : '—';
    overall.parentElement.style.setProperty('--journey-score-fill', `${percent}%`);

    const done = published.filter(chapter => chapter.completed).length;
    renderProgressStop('journeyChapterCount', 'journeyChapterTotalMeter', 'journeyChapterPercent', 'chapters', done, published.length);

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

async function loadJourneyPage() {
    const user=auth.currentUser,request=++generation;const current=()=>request===generation&&auth.currentUser?.uid===user?.uid;
    page.hidden=true;stats.hidden=true;status.textContent=user?'Loading your saved journey...':'Sign in to view your journey.';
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
        renderPassport(document.getElementById('passportStamps'),passportEntries(groups,chapterProgress,user.uid),createChapterBadgeArtwork);
        renderLearningCommunity(
            document.getElementById('learningCommunity'),
            learningCommunityState(groups,missionProgress,user.uid),
            state,
            nextAction.querySelector('a.journey-action-button')
        );
        decorateExplorerJournal(state,user);
        renderOverallProgress(groups, state, nextAction.querySelector('a.journey-action-button')?.getAttribute('href'));
        const reviewPanel=document.getElementById('journeyReviewTopics');
        reviewPanel.closest('.journey-review').hidden = reviewAvailable && !topicStates.length;
        if(reviewAvailable)renderTopicStatuses(reviewPanel,topicStates,accessible);
        else {reviewPanel.replaceChildren(text('p','We could not load your review topics. You can still continue your mission.'));}
        status.textContent=state.optionalGuidanceUnavailable?'You can still open your chapters. Some progress or review details could not load.':'';
        stats.hidden=false;page.hidden=false;
    } catch(error) {
        if(!current())return;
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
