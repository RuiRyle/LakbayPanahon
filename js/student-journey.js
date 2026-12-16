const ordered = rows => rows.slice().sort((a,b) => (Number(a.order)||0)-(Number(b.order)||0) || a.id.localeCompare(b.id));
const timestamp = row => row.completedAt?.toMillis?.() || 0;
export function resolveStudentJourney({userId, chapters, eras = [], missions, challenges, chapterProgress, missionProgress, attempts, drafts = [], reviewTopics, practiceSessions = []}) {
    const activeEras = new Set(eras.filter(row=>row.status === "active").map(row=>row.id));
    const ready = chapters.filter(row => row.status === "active" && row.contentReady !== false && (!row.eraId || activeEras.has(row.eraId)));
    if (!ready.length) return {kind:"unavailable"};
    const owned = rows => rows.filter(row => row.userId === userId);
    const completedChapters = new Set(owned(chapterProgress).filter(row=>row.completed===true).map(row=>row.chapterId));
    const chaptersByMission = new Map(missions.map(row=>[row.id,row.chapterId]));
    const completedMissions = new Set(owned(missionProgress).filter(row=>row.completed===true &&
        (row.chapterId==null || row.chapterId===chaptersByMission.get(row.missionId))).map(row=>row.missionId));
    const history = owned(attempts).slice().sort((a,b)=>timestamp(b)-timestamp(a)||String(b.id||"").localeCompare(String(a.id||"")));
    const eraOrder = new Map(ordered(eras).map((era,index)=>[era.id,index]));
    const groups = new Map();
    for (const chapter of ready) { if (!groups.has(chapter.eraId)) groups.set(chapter.eraId,[]); groups.get(chapter.eraId).push(chapter); }
    const candidates = [];
    let lockedEras = 0;
    for (const [eraId,group] of groups) {
        const era = eras.find(row=>row.id===eraId);
        const requirements = era?.requiredChapterIds === undefined ? [] : era.requiredChapterIds;
        if (!Array.isArray(requirements) || !requirements.every(id=>typeof id==='string'&&id&&completedChapters.has(id))) {
            if (group.some(chapter=>!completedChapters.has(chapter.id))) lockedEras++;
            continue;
        }
        const hasProgress=[...owned(attempts),...owned(drafts)].some(p=>group.some(c=>c.requiredForProgression!==false&&c.id===p.chapterId))||owned(missionProgress).some(p=>p.completed===true&&group.some(c=>c.requiredForProgression!==false&&c.id===p.chapterId))||group.some(c=>c.requiredForProgression!==false&&completedChapters.has(c.id));
        const orderedGroup=ordered(group);const chapter=orderedGroup.find(row=>!completedChapters.has(row.id)&&(!hasProgress||row.requiredForProgression!==false))||orderedGroup.find(row=>!completedChapters.has(row.id));
        if (!chapter) continue;
        const chapterMissions = ordered(missions.filter(row=>row.chapterId===chapter.id && row.status==="active"));
        const mission = chapterMissions.find(row=>!completedMissions.has(row.id));
        const completedCount = chapterMissions.filter(row=>completedMissions.has(row.id)).length;
        const challenge = ordered(challenges.filter(row=>row.chapterId===chapter.id&&row.status==="active"))[0];
        const missionAttempts = mission ? history.filter(row=>row.missionId===mission.id&&row.chapterId===chapter.id) : [];
        const attempt = missionAttempts[0] ?? null;
        const savedDrafts = mission ? owned(drafts).filter(row => row.missionId === mission.id && row.chapterId === chapter.id &&
            row.state && ['story','quiz','practice'].includes(row.kind) && row.updatedAt?.toMillis?.() > 0 &&
            (row.kind !== 'practice' || (typeof row.state.sessionId === 'string' && !owned(practiceSessions).some(session=>session.id===row.state.sessionId))) &&
            (row.kind !== 'quiz' || (typeof row.state.attemptId === 'string' && !history.some(attempt=>attempt.attemptId===row.state.attemptId))))
            .sort((a,b)=>b.updatedAt.toMillis()-a.updatedAt.toMillis() ||
                Number(b.kind==='quiz')-Number(a.kind==='quiz') || String(a.id).localeCompare(String(b.id))) : [];
        const draft=savedDrafts.find(row=>row.kind!=='story'||row.state.completed!==true)||savedDrafts[0]||null;
        const otherDraft=savedDrafts.find(row=>row.kind!==draft?.kind&&['quiz','practice'].includes(row.kind))||null;
        const storyDraft = savedDrafts.find(row => row.kind === 'story') ?? null;
        candidates.push({draft,otherDraft,storyDraft,attemptCount:missionAttempts.length,kind:mission?"mission":chapterMissions.length&&challenge?"challenge":"waiting",chapter,mission,attempt,missionNumber:mission ? chapterMissions.indexOf(mission) + 1 : null,eraTitle:era?.title||era?.name||'',eraTheme:era?.theme||'sea',
            totalMissions:chapterMissions.length,completedCount,eraOrder:eraOrder.get(eraId)??Number.MAX_SAFE_INTEGER});
    }
    if (!candidates.length) {
        if (lockedEras) return {kind:'locked'};
        const readyIds = new Set(ready.map(chapter=>chapter.id));
        const savedAt = id => Math.max(0,...owned(chapterProgress).filter(row=>row.chapterId===id&&row.completed===true).map(timestamp));
        const latestChapter = ready.slice().sort((a,b)=>savedAt(b.id)-savedAt(a.id) ||
            (eraOrder.get(b.eraId)??-1)-(eraOrder.get(a.eraId)??-1) || (Number(b.order)||0)-(Number(a.order)||0) || a.id.localeCompare(b.id))[0];
        const review = Array.isArray(reviewTopics) ? reviewTopics.find(topic=>topic && typeof topic.topic==='string' && topic.topic.trim() && topic.missed>0 &&
            missions.some(mission=>mission.id===topic.missionId&&mission.status==='active'&&readyIds.has(mission.chapterId)&&completedChapters.has(mission.chapterId))) : null;
        const reviewMission = review ? missions.find(mission=>mission.id===review.missionId&&mission.status==='active'&&readyIds.has(mission.chapterId)) : null;
        return {kind:'complete',completion:{chapterCount:readyIds.size,
            missionCount:new Set(missions.filter(mission=>mission.status==='active'&&readyIds.has(mission.chapterId)&&completedMissions.has(mission.id)).map(mission=>mission.id)).size,
            latestChapter,review:reviewMission?{...review,chapterId:reviewMission.chapterId}:null}};
    }
    candidates.sort((a,b)=> (a.kind==="waiting")-(b.kind==="waiting") || Math.max(timestamp(b.attempt||{}),b.draft?.updatedAt.toMillis()||0)-Math.max(timestamp(a.attempt||{}),a.draft?.updatedAt.toMillis()||0) ||
        (b.completedCount>0)-(a.completedCount>0) || a.eraOrder-b.eraOrder || (Number(a.chapter.order)||0)-(Number(b.chapter.order)||0) || a.chapter.id.localeCompare(b.chapter.id));
    const selected = candidates[0];
    if(selected.kind === "challenge") selected.draft = owned(drafts).filter(row=>row.kind === "chapter" && row.chapterId===selected.chapter.id && row.state?.version && row.updatedAt?.toMillis?.()>0).sort((a,b)=>b.updatedAt.toMillis()-a.updatedAt.toMillis())[0] || null;
    selected.started = completedMissions.size>0 || completedChapters.size>0 || history.length>0 || !!selected.draft;
    if (Array.isArray(reviewTopics)) selected.reviewTopics = reviewTopics.filter(topic=>topic.missionId===selected.mission?.id);
    return selected;
}
export function missionRecoveryAction(state) {
    const topics = state.reviewTopics ?? state.attempt?.topicsForReview ?? [];
    const pending = topics.find(topic => typeof topic === 'string' || topic.lessonRevisited !== true) ?? topics[0];
    const topic = typeof pending === 'string' ? pending : pending?.topic;
    const reviewed = pending && typeof pending === 'object' && pending.lessonRevisited === true;
    const params = {chapter: state.chapter.id, mission: state.mission.id};
    return reviewed
        ? {label: 'Practise This Topic', page: 'practice.html', params: {...params, ...(topic ? {topic} : {}), review: '1'},
            message: 'You revisited the lesson. Try practice to check your understanding, then retry the mission quiz.'}
        : {label: 'Review Missed Topic', page: 'story.html', params: {...params, ...(topic ? {reviewTopic: topic} : {})},
            message: 'First revisit the lesson for a missed topic. Then try practice and return to the mission quiz.'};
}
export function journeyProgressDetails(state) {
    const draft = state.draft;
    const draftState = draft?.state;
    const story = state.storyDraft?.state ?? (draft?.kind === 'story' ? draftState : null);
    const checkpoint = story?.checkpoint;
    const total = checkpoint?.total;
    const sceneLabel = scene => Number.isInteger(total) && Number.isInteger(scene?.number) &&
        scene.number >= 1 && scene.number <= total ? `Scene ${scene.number} of ${total}` : '';
    const scene = sceneLabel(checkpoint?.current);
    const furthest = sceneLabel(checkpoint?.furthest);
    let position = state.kind === 'challenge' ? 'Ready for the chapter challenge'
        : state.kind === 'waiting' ? 'More lessons are being prepared'
        : state.storyProgressUnavailable ? 'Saved place unavailable' : 'Ready to start the story';
    let meter = null;
    if (draft?.kind === 'story') {
        position = story.completed ? 'Story finished' : scene || 'Story in progress';
        if (scene && !story.completed) meter = { value: checkpoint.current.number, max: total };
    } else if (draft?.kind === 'quiz' || draft?.kind === 'practice' || draft?.kind === 'chapter') {
        const name = {quiz:'Mission quiz', practice:'Practice', chapter:'Chapter challenge'}[draft.kind];
        position = `${name} in progress`;
        const index = draftState.index;
        const count = draftState.questionIds?.length;
        const hasPosition = draft.kind !== 'chapter' || draftState.partialQuestionId;
        if (hasPosition && Number.isInteger(index) && index >= 0 && !draftState.adaptiveFollowupStarted) {
            position = `${name} · Question ${index + 1}`;
            if (draft.kind === 'quiz' && index < count) position += ` of ${count}`;
        }
    } else if (state.kind === 'mission' && state.attempt?.passed === false) {
        position = state.reviewTopics?.length || state.reviewTopics === undefined && state.attempt.topicsForReview?.length
            ? 'Review before retrying the quiz' : 'Ready to retry the quiz';
    }

    const partLabel = storyPageLabel(story);
    const sceneTitle = typeof checkpoint?.current?.title === 'string' ? checkpoint.current.title : '';
    const currentStory = scene ? [scene, sceneTitle, partLabel].filter(Boolean).join(' · ') : null;
    const metrics = [];
    if (state.totalMissions > 0) metrics.push(['Missions in this chapter', `${state.completedCount} of ${state.totalMissions} completed`]);
    if (furthest) metrics.push(['Furthest scene reached', furthest]);
    if (state.kind === 'mission') {
        const score = state.attempt?.score;
        const attemptCount = state.attemptCount ?? (state.attempt ? 1 : 0);
        const quizInProgress = draft?.kind === 'quiz' || state.otherDraft?.kind === 'quiz';
        const quizStatus = attemptCount > 1 ? `Submitted ${attemptCount} times`
            : attemptCount === 1 ? 'Submitted once'
            : quizInProgress ? 'Started. No submission yet.' : 'Not taken yet';
        metrics.push(['Quiz for this mission', quizStatus]);
        if (Number.isFinite(score) && score >= 0 && score <= 100) metrics.push(['Latest score on this quiz', `${score}%`]);
    }
    return { position, meter, currentStory, sceneTitle, pageLabel: partLabel, sceneDetail: [sceneTitle, partLabel].filter(Boolean).join(' · '), metrics };
}

function storyPageLabel(story) {
    const page = story?.scenePage;
    if (Number.isInteger(page?.number) && Number.isInteger(page.total) && page.number >= 1 && page.number <= page.total) {
        return `Page ${page.number} of ${page.total}`;
    }
    const { part, parts } = story?.checkpoint ?? {};
    return Number.isInteger(part) && Number.isInteger(parts) && part >= 1 && part <= parts && parts > 1
        ? `Reading part ${part} of ${parts}` : '';
}

function renderChapterMissionTrail(completed, total) {
    if (total > 8) {
        const meter = document.createElement('progress');
        meter.className = 'journey-mission-meter';
        meter.max = total;
        meter.value = completed;
        meter.setAttribute('aria-hidden', 'true');
        return meter;
    }

    const trail = document.createElement('span');
    trail.className = 'journey-mission-trail';
    trail.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < total; index++) {
        const stop = document.createElement('span');
        stop.className = 'journey-mission-stop';
        if (index < completed) {
            stop.classList.add('is-complete');
            stop.textContent = '✓';
        } else if (index === completed) {
            stop.classList.add('is-next');
            stop.textContent = '◆';
        }
        trail.append(stop);
    }
    return trail;
}

function renderJourneyProgress(details, state) {
    const progress = journeyProgressDetails(state);
    const summary = document.createElement('section');
    summary.className = 'journey-position';
    const label = document.createElement('h4');
    label.textContent = progress.position;
    summary.append(label);
    const noteText = progress.meter ? progress.sceneTitle : progress.currentStory && `Saved story spot: ${progress.currentStory}`;
    if (noteText) {
        const note = document.createElement('p');
        note.textContent = noteText;
        summary.append(note);
    }
    if (progress.meter && progress.pageLabel) {
        const page = document.createElement('span');
        page.className = 'journey-saved-page';
        page.textContent = progress.pageLabel;
        summary.append(page);
    }
    if (progress.meter) {
        const meter = document.createElement('progress');
        meter.className = 'journey-scene-progress';
        meter.max = progress.meter.max;
        meter.value = progress.meter.value;
        meter.setAttribute('aria-label', 'Saved story position');
        summary.append(meter);
    }
    const stats = document.createElement('dl');
    stats.className = 'journey-position-stats';
    for (const [label, value] of progress.metrics) {
        const item = document.createElement('div');
        const term = document.createElement('dt');
        const measurement = document.createElement('dd');
        term.textContent = label;
        measurement.textContent = value;
        if (label === 'Missions in this chapter') {
            item.className = 'journey-chapter-missions';
            measurement.append(renderChapterMissionTrail(state.completedCount, state.totalMissions));
        }
        item.append(term, measurement);
        stats.append(item);
    }
    details.append(summary);
    return stats.childElementCount ? stats : null;
}

export function renderStudentJourney(container, state, retry, {showProgress = false} = {}) {
    container.replaceChildren();
    container.dataset.journeyState = state.kind;
    const details = document.createElement("div"); details.className="journey-details";
    if (showProgress) details.classList.add('journey-checkpoint-card');
    if (state.kind === 'mission' && !state.started && !state.draft && !state.attempt) {
        details.dataset.firstJourneyStep = '';
    }
    const text = (tag,value,className) => {const element=document.createElement(tag);element.textContent=value;if(className)element.className=className;details.append(element);return element;};
    const link = (label,page,params,secondary=false) => {const element=document.createElement("a");element.className=secondary?"text-button journey-review-link":"primary-button journey-action-button";element.textContent=label;element.href=page+(params?'?'+new URLSearchParams(params):'');details.append(element);return element;};
    if (state.kind === "error") {
        const message = text("p","We could not load your journey. Check your connection and try again.","lp-status-panel");
        message.dataset.state = "error";
        message.setAttribute("role", "status");
        const button=text("button","Retry Loading Journey","primary-button journey-action-button");
        button.type="button";
        button.addEventListener("click", async () => {
            if (button.disabled) return;
            const restoreFocus = document.activeElement === button;
            button.disabled = true;
            message.dataset.state = "loading";
            message.textContent = "Loading your journey…";
            try { await retry(); }
            catch {
                message.dataset.state = "error";
                message.textContent = "We could not load your journey. Check your connection and try again.";
            }
            finally {
                button.disabled = false;
                if (restoreFocus && document.activeElement === document.body) container.querySelector('button, a')?.focus();
            }
        });
    } else if (state.kind === "unavailable") {
        text("span","Lessons unavailable","journey-status");
        text("h3","Your learning journey is being prepared.");text("p","No lessons are currently available. Check back soon.");
    } else if (state.kind === "locked") {
        text("span","Earlier chapters required","journey-status");
        text("h3","Complete the earlier chapters to continue.");
        text("p","Open your learning path to see the requirements. You can still revisit completed lessons.");
        link("View Learning Path","my-journey.html");
    } else if (state.kind === "complete") {
        details.classList.add('journey-completion');
        text('span','YOUR LEARNING CONTINUES','journey-status');
        text('h3','You completed all available chapters!');
        text('p','Your progress stays with you. Revisit a lesson, explore your collection, and keep your discoveries fresh.');
        link('Celebrate My Journey','journey-finale.html');
        const summary=state.completion;
        if(summary){
            const stats=document.createElement('dl');stats.className='journey-completion-stats';
            for(const [label,count] of [['Chapters completed',summary.chapterCount],['Missions completed',summary.missionCount]]){
                const item=document.createElement('div'),name=document.createElement('dt'),value=document.createElement('dd');
                name.textContent=label;value.textContent=String(count);item.append(name,value);stats.append(item);
            }
            details.append(stats);
        }
        if(summary?.review){
            const topic=summary.review;
            text('p','A topic to revisit: '+(topic.label||topic.topic)+'. Start with the lesson, then use practice to check your understanding.','journey-completion-review');
            link('Revisit This Topic','story.html',{chapter:topic.chapterId,mission:topic.missionId,reviewTopic:topic.topic});
        }else if(summary?.latestChapter?.eraId){
            link('Revisit Your Latest Era','era.html',{era:summary.latestChapter.eraId});
        }else link('Review Chapters','chapters.html');
        if(summary?.latestChapter){
            text('p','A chapter you can revisit: '+(summary.latestChapter.title||'Historical Chapter'),'journey-completion-chapter');
            link('Review This Chapter','mission.html',{chapter:summary.latestChapter.id},true);
        }
        link('Explore Your Collection','achievements.html',null,true);
        if(summary?.review||summary?.latestChapter?.eraId)link('Choose an Era','chapters.html',null,true);
    } else {
        const journeyStatus = state.kind === 'challenge' ? (showProgress && state.draft ? 'CHALLENGE IN PROGRESS' : 'FINAL CHALLENGE READY')
            : state.kind === 'waiting' ? 'CONTENT PREPARING'
            : state.draft?.kind === 'quiz' ? 'QUIZ IN PROGRESS'
            : state.draft?.kind === 'practice' ? 'PRACTICE IN PROGRESS'
            : showProgress && state.draft?.kind === 'story' ? 'YOUR CURRENT MISSION'
            : state.started ? 'YOUR NEXT MISSION' : 'YOUR FIRST MISSION';
        if (showProgress) {
            const chapterLabel = text('p', '', 'journey-chapter-label');
            const caption = document.createElement('span');
            caption.textContent = 'Chapter';
            chapterLabel.append(caption, ' ' + (state.chapter.title || 'Historical Chapter'));
            const activityLabel = state.kind === 'mission'
                ? state.missionNumber ? `Mission ${state.missionNumber} of ${state.totalMissions}` : 'Mission'
                : state.kind === 'challenge' ? 'Chapter challenge' : 'Chapter update';
            text('span', activityLabel, 'journey-status');
        } else {
            text('span',journeyStatus,'journey-status');
            text("span",state.chapter.title || "Historical Chapter","journey-chapter-label");
        }
        text("h3",state.mission?.title || (state.kind==="challenge"?"Chapter Challenge":"More lessons are being prepared."));
        if(!showProgress && state.eraTitle)text('p',state.eraTitle,'journey-meta');
        const duration=Number(state.mission?.estimatedMinutes);
        if(!showProgress&&Number.isFinite(duration)&&duration>0&&duration<=180)text('p','About '+Math.ceil(duration)+' minutes','journey-meta');
        if (!showProgress && state.mission?.introduction) text("p",state.mission.introduction);
        let progressStats;
        if (showProgress) progressStats = renderJourneyProgress(details, state);
        else {
            text("p",state.completedCount+" / "+state.totalMissions+" missions completed","journey-progress-header");
            const track=document.createElement("div"),fill=document.createElement("div");
            const percent=state.totalMissions?Math.round(state.completedCount/state.totalMissions*100):0;
            track.className="journey-progress-track";track.setAttribute("role","progressbar");
            track.setAttribute("aria-label","Chapter mission completion");track.setAttribute("aria-valuemin","0");
            track.setAttribute("aria-valuemax","100");track.setAttribute("aria-valuenow",String(percent));
            fill.className="journey-progress-fill";fill.style.width=percent+"%";track.append(fill);details.append(track);
        }
        if (state.kind === "mission") {
            const params={chapter:state.chapter.id,mission:state.mission.id};
            const remainingTopics = state.reviewTopics ?? state.attempt?.topicsForReview;
            const needsPractice = state.attempt?.passed === false && Array.isArray(remainingTopics) && remainingTopics.length > 0;
            const readyToRetry = state.attempt?.passed === false && Array.isArray(state.reviewTopics) && !state.reviewTopics.length;
            const practiceParams=draft=>({...params,...(draft?.state.topic?{topic:draft.state.topic}:{})});
            if (state.draft?.kind === "practice") {
                link("Resume Practice","practice.html",practiceParams(state.draft));
                text("p","Continue your saved questions and adaptive practice progress.");
                link("Review Lesson","story.html",params,true);
                link(state.otherDraft?.kind==='quiz'?'Resume Quiz':'Retry Mission Quiz',"quiz.html",params,true);
            } else if (needsPractice && state.draft?.kind !== "quiz") {
                const action = missionRecoveryAction(state);
                link(action.label, action.page, action.params);
                text("p", action.message);
                if (action.page === 'story.html') link('Targeted Practice', 'practice.html', {...params, ...(action.params.reviewTopic ? {topic: action.params.reviewTopic} : {}), review: '1'}, true);
                else link('Review Lesson', 'story.html', {...params, ...(action.params.topic ? {reviewTopic: action.params.topic} : {})}, true);
                link("Retry Mission Quiz", "quiz.html", params, true);
            } else if (readyToRetry && state.draft?.kind !== "quiz") {
                link("Retry Mission Quiz", "quiz.html", params);
                text("p", "Your saved review evidence currently shows no topics needing extra practice. Retry the main quiz when ready; practice alone does not complete the mission.");
                link(state.draft?.kind === "story" ? "Resume Lesson" : "Review Lesson", "story.html", params, true);
            } else {
                const resumeLabel = state.draft?.kind === 'quiz' ? 'Resume Quiz'
                    : showProgress && state.draft?.state.completed ? 'Open Story Recap'
                    : showProgress ? 'Resume Story' : 'Resume Lesson';
                link(state.draft ? resumeLabel : state.started?"Continue Mission":"Start your first mission", state.draft?.kind === "quiz" ? "quiz.html" : "story.html",params);
                if (!showProgress && state.draft?.kind === 'quiz') {
                    const {index, questionIds, adaptiveFollowupStarted} = state.draft.state ?? {};
                    const count = Array.isArray(questionIds) ? questionIds.length : 0;
                    const position = !adaptiveFollowupStarted && Number.isInteger(index) && index >= 0 && index < count;
                    text('p', position ? `Saved at question ${index + 1} of ${count}.` : 'Open the quiz to pick up where you left off.');
                } else if (!showProgress && state.draft?.kind === 'story') {
                    const checkpoint = state.draft.state?.checkpoint;
                    text('p', state.draft.state?.completed
                        ? 'Your lesson is complete. Open it to start the mission quiz.'
                        : checkpoint?.current
                            ? `Saved at Scene ${checkpoint.current.number} of ${checkpoint.total} · ${checkpoint.current.title}${storyPageLabel(state.draft.state) ? ` · ${storyPageLabel(state.draft.state)}` : ''}.`
                            : 'Open the lesson to return to your saved scene.');
                }
                if (state.attempt?.passed === false) {
                    if (needsPractice&&state.otherDraft?.kind!=='practice') link("Review Missed Topics", "practice.html", params, true);
                    if (state.draft?.kind !== "quiz"&&state.otherDraft?.kind!=='quiz') link("Retry Mission Quiz", "quiz.html", params, true);
                }
                if(state.otherDraft?.kind==='practice')link('Resume Practice','practice.html',practiceParams(state.otherDraft),true);
                if(state.otherDraft?.kind==='quiz')link('Resume Quiz','quiz.html',params,true);
            }
        } else if (state.kind === "challenge") link(state.draft ? "Resume Chapter Challenge" : "Take Chapter Challenge","chapter-challenge.html",{chapter:state.chapter.id});
        else link("Explore Other Chapters","chapters.html");
        if (progressStats) {
            const breakdown = document.createElement('section');
            breakdown.className = 'journey-progress-breakdown';
            const heading = document.createElement('h4');
            heading.textContent = state.kind === 'mission' ? 'Your progress' : 'Chapter progress';
            breakdown.append(heading, progressStats);
            details.append(breakdown);
        }
    }
    if (state.optionalGuidanceUnavailable) {
        const guidance = text("p", "Some saved resume or practice details are temporarily unavailable. Open your mission to check your saved work.", "lp-status-panel");
        guidance.dataset.state = "unconfirmed";
        const button = text("button", "Refresh Saved Guidance", "text-button");
        button.type = "button";button.addEventListener("click",retry);
    }
    container.append(details);
}
