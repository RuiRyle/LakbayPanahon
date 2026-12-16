import { instructionalSnapshot } from "./instructional-snapshot.js";
import { navigatePage } from "./route-navigation.js";
import { nextChapterAfterCompletion, nextChapterCandidate, nextEraAfterCompletion } from "./chapter-continuation.js";
import { requireLearningAccess, LearningAccessError } from "./learning-access.js";
import {
    auth,
    db
} from "./firebase-config.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js";

import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    where} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js";


/* ==========================================
   ELEMENTS
========================================== */

const missionLoading =
    document.getElementById("missionLoading");

const missionError =
    document.getElementById("missionError");

const missionContent =
    document.getElementById("missionContent");

const chapterTitle =
    document.getElementById("chapterTitle");

const chapterDescription =
    document.getElementById("chapterDescription");

const missionTitle =
    document.getElementById("missionTitle");

const missionIntroduction =
    document.getElementById("missionIntroduction");

const missionLearningGoal =
    document.getElementById("missionLearningGoal");

const missionLearningObjective =
    document.getElementById("missionLearningObjective");

const missionXp =
    document.getElementById("missionXp");

const beginMissionButton =
    document.getElementById("beginMissionButton");

const missionPath =
    document.getElementById("missionPath");


/* ==========================================
   URL PARAMETERS
========================================== */

const params =
    new URLSearchParams(
        window.location.search
    );

const chapterId =
    params.get("chapter");
let recentlyCompletedMission = params.get('completedMission');
let finaleCleared = params.get('finaleCleared') === '1';


/* ==========================================
   PAGE STATE
========================================== */

let loadedMissionStates = [];
let missionLoadGeneration = 0;
let missionUserId = null;
let missionGuideUser = null;
function emitMissionGuide() {
    const mission = !missionContent.hidden && missionGuideUser === auth.currentUser
        ? loadedMissionStates.find(item => item.id === selectedMissionId && item.isUnlocked) : null;
    document.dispatchEvent(new CustomEvent('lakbay:mission-guide', {
        detail: mission ? {mission, user: missionGuideUser} : null
    }));
}
document.addEventListener('lakbay:request-mission-guide', emitMissionGuide);
const retryMissionLoadButton = document.getElementById("retryMissionLoadButton");

let selectedMissionId = null;

let loadedChapterName = "";

let isChapterChallengeUnlocked = false;

let isChapterChallengeCompleted = false;
let missionFeatureRequest = 0;
let draftCheck = null;

function renderChapterNextAction(chapter, user, isCurrent) {
    const completion = document.getElementById('chapterCompletionAction');
    const introduction = beginMissionButton.closest('.mission-introduction-card');
    completion.removeAttribute('data-resume');
    completion.hidden = !isChapterChallengeUnlocked;
    introduction.hidden = isChapterChallengeUnlocked;
    if (completion.hidden) return;

    const title = document.getElementById('chapterCompletionTitle');
    const note = document.getElementById('chapterCompletionNote');
    const link = document.getElementById('chapterCompletionLink');
    title.textContent = isChapterChallengeCompleted ? 'Chapter finished!' : 'Ready for your challenge?';
    note.hidden = true;
    if (!isChapterChallengeCompleted) {
        link.textContent = 'Start Challenge';
        link.href = 'chapter-challenge.html?' + new URLSearchParams({chapter:chapterId});
        if (globalThis.__lakbayExplorationPreview !== true) {
            void getDoc(doc(db,'studentLearningDrafts',user.uid+'_chapter_'+chapterId)).then(snapshot => {
                if (!isCurrent() || !snapshot.exists() || snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites) return;
                const draft = snapshot.data();
                const saved = draft.state;
                if (draft.userId !== user.uid || draft.kind !== 'chapter' || draft.chapterId !== chapterId ||
                    !saved?.version || !Number.isInteger(saved.index) || saved.index < 0 || !saved.answers || typeof saved.answers !== 'object') return;
                completion.setAttribute('data-resume', '');
                title.textContent = 'Continue your Chapter Challenge';
                link.textContent = 'Continue Challenge';
                const trailAction = missionPath.querySelector('.chapter-challenge.unlocked small');
                if (trailAction) trailAction.textContent = 'Continue challenge';
                note.textContent = saved.partialQuestionId
                    ? 'Saved place: Question ' + (saved.index + 1)
                    : 'Open the challenge to see where you left off.';
                note.hidden = false;
            }).catch(() => { /* Keep the challenge link available if its checkpoint cannot load. */ });
        }
        return;
    }
    link.textContent = chapter.eraId ? 'Back to Era' : 'Back to Chapter Map';
    link.href = chapter.eraId ? 'era.html?' + new URLSearchParams({era:chapter.eraId}) : 'chapters.html';
    async function findContinuation() {
        try {
            const scope = chapter.eraId ? query(collection(db,'chapters'),where('eraId','==',chapter.eraId)) : collection(db,'chapters');
            const [chapters,progress] = await Promise.all([
                getDocs(scope), getDocs(query(collection(db,'studentChapterProgress'),where('userId','==',user.uid)))
            ]);
            if (!isCurrent()) return;
            const rows = snapshot => snapshot.docs.map(record => ({...record.data(),id:record.id}));
            const chapterRows = rows(chapters);
            const progressRows = rows(progress);
            const candidate = nextChapterCandidate(chapterId,chapterRows,progressRows,user.uid);
            if (!candidate) {
                if (!chapter.eraId || globalThis.__lakbayExplorationPreview === true) return;
                const eras = await getDocs(collection(db,'eras'));
                if (!isCurrent()) return;
                const era = nextEraAfterCompletion(chapterId,chapterRows,progressRows,rows(eras),user.uid);
                if (era) {
                    link.href = 'era.html?' + new URLSearchParams({era:era.id});
                    link.textContent = 'Explore Next Era';
                    note.textContent = era.title || 'Next era';
                    note.hidden = false;
                } else {
                    const finale = await getDoc(doc(db,'learningSettings','journeyFinale'));
                    if (!isCurrent() || !finale.exists() || finale.data().enabled !== true || finale.data().finalChapterId !== chapterId) return;
                    link.href = 'journey-finale.html';
                    link.textContent = 'Open Journey Finale';
                }
                return;
            }
            const missions = await getDocs(query(collection(db,'missions'),where('chapterId','==',candidate.id),where('status','==','active')));
            if (!isCurrent()) return;
            const next = nextChapterAfterCompletion(chapterId,chapterRows,progressRows,rows(missions),user.uid);
            if (!next) return;
            link.href = 'mission.html?' + new URLSearchParams({chapter:next.id});
            link.textContent = 'Continue to Next Chapter';
            note.textContent = next.title || 'Next chapter';
            note.hidden = false;
        } catch { /* The return link stays usable while continuation data is unavailable. */ }
    }
    void findContinuation();
}

function enhanceSelectedMission(mission) {
    draftCheck = null;
    const request = ++missionFeatureRequest;
    const uid = auth.currentUser?.uid;
    const current = () => request === missionFeatureRequest && auth.currentUser?.uid === uid &&
        selectedMissionId === mission.id;
    const card = beginMissionButton.closest('.mission-introduction-card');
    if (card) card.dataset.missionState = mission.isCompleted ? 'review' : 'next';
    if (mission.isCompleted || !mission.isUnlocked || !uid || globalThis.__lakbayExplorationPreview === true) return;
    const checkDraft = async () => {
        const [storyResult, quizResult] = await Promise.allSettled(['story','quiz'].map(kind =>
            getDoc(doc(db,'studentLearningDrafts',uid+'_'+kind+'_'+mission.id))));
        if (!current()) return;
        const savedDraft = (result, kind) => {
            if (result.status !== 'fulfilled') return null;
            const snapshot = result.value;
            if (!snapshot.exists() || snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites) return null;
            const draft = snapshot.data();
            return draft.userId === uid && draft.kind === kind && draft.chapterId === chapterId && draft.missionId === mission.id
                ? draft.state : null;
        };
        const position = document.getElementById('missionResumePosition');
        const story = savedDraft(storyResult,'story');
        if (story?.sceneId) {
            beginMissionButton.textContent = story.completed ? 'Open Story Recap' : 'Resume Story';
            beginMissionButton.setAttribute('aria-label',beginMissionButton.textContent+': '+(mission.title||'Mission'));
            const saved = story.checkpoint;
            if (saved?.current && Number.isInteger(saved.current.number) && Number.isInteger(saved.total)) {
                position.textContent = 'Scene '+saved.current.number+' of '+saved.total+(saved.current.title?' · '+saved.current.title:'');
                if (saved.part && saved.parts > 1) position.textContent += ' · Part '+saved.part+' of '+saved.parts;
                position.hidden = false;
            }
        }
        const quiz = savedDraft(quizResult,'quiz');
        if (quiz?.started !== true || typeof quiz.attemptId !== 'string' || !/^[\w-]+$/.test(quiz.attemptId)) return;
        try {
            const receipt = await getDoc(doc(db,'studentQuizAttempts',uid+'_'+quiz.attemptId));
            if (!current() || receipt.exists() || receipt.metadata?.fromCache || receipt.metadata?.hasPendingWrites) return;
            beginMissionButton.textContent = 'Resume Quiz';
            beginMissionButton.setAttribute('aria-label','Resume quiz: '+(mission.title||'Mission'));
            const count = quiz.questionIds?.length;
            position.hidden = quiz.adaptiveFollowupStarted || !Number.isInteger(quiz.index) || quiz.index < 0 || quiz.index >= count || !count;
            if (!position.hidden) position.textContent = 'Question '+(quiz.index+1)+' of '+count;
            beginMissionButton.onclick = () => {
                if (current() && !missionContent.hidden) navigatePage('quiz.html?' + new URLSearchParams({chapter:chapterId,mission:mission.id}));
            };
        } catch { /* Keep the available story route if the quiz receipt cannot be checked. */ }
    };
    draftCheck = checkDraft().finally(() => {
        if (!current()) return;
        draftCheck = null;
        const item = missionPath.querySelector('.mission-path-item.current');
        if (item) setTrailAction(item, mission, beginMissionButton.textContent);
    });
}


/* ==========================================
   LOAD MISSION PAGE
========================================== */

async function loadMissionPage() {
    missionGuideUser = null;
    emitMissionGuide();
    const generation = ++missionLoadGeneration;
    missionFeatureRequest++;
    const loadingUser = auth.currentUser;
    const loadingUid = auth.currentUser?.uid;
    const isCurrent = () => generation === missionLoadGeneration && auth.currentUser?.uid === loadingUid;
    missionContent.hidden = true;
    missionError.hidden = true;
    missionLoading.hidden = false;
    if (retryMissionLoadButton) retryMissionLoadButton.hidden = true;
    const back = document.getElementById('missionRecoveryReturn');
    if (back) back.hidden = true;

    if (!chapterId) {

        showError(
            "No chapter was selected."
        );

        return;
    }


    try {

        /* ==================================
           GET LOGGED-IN STUDENT
        ================================== */

        const user =
            auth.currentUser;


        if (!user) {

            showError(
                "You must be logged in to continue."
            );

            return;
        }


        /* ==================================
           LOAD CHAPTER
        ================================== */

        const chapterReference =
            doc(
                db,
                "chapters",
                chapterId
            );


        const chapterSnapshot =
            await getDoc(
                chapterReference
            );


        if (!isCurrent()) return;
        if (!chapterSnapshot.exists()) {

            showError(
                "The selected chapter could not be found."
            );

            return;
        }


        
const chapter =
    chapterSnapshot.data();


// ==========================================
// CHAPTER CONTENT READINESS CHECK
// ==========================================

// Chapters without contentReady remain
// compatible with our existing content.

if (
    chapter.status !== "active" ||
    chapter.contentReady === false
) {

    showError(
        "This chapter is coming soon! " +
        "Its learning activities are not yet available."
    );

    return;
}


// ==========================================
// CONTINUE LOADING CHAPTER
// ==========================================

const chapterAccessResult =
    await checkStudentChapterAccess(user, chapterId);

if (!isCurrent()) return;
if (!chapterAccessResult.allowed) {
    showError(chapterAccessResult.message);
    return;
}
const eraBackLink = document.querySelector('.mission-back');
if (eraBackLink && typeof chapter.eraId === 'string' && chapter.eraId) {
    eraBackLink.href = 'era.html?' + new URLSearchParams({era: chapter.eraId});
    eraBackLink.textContent = '← Back to Era';
}
loadedChapterName =
    chapter.title ||
    "Untitled Chapter";



        chapterTitle.textContent =
            loadedChapterName;


        document.querySelector('.mission-chapter-label').textContent =
            chapter.displayLabel || 'Current chapter';
        chapterDescription.textContent =
            chapter.description ||
            "";
        document.querySelector('.mission-chapter-header').dataset.expeditionEra = chapter.eraId || '';


        /* ==================================
           LOAD ALL MISSIONS
        ================================== */

        const missionSnapshot =
            await instructionalSnapshot("missions:"+chapterId, () => getDocs(query(collection(db,"missions"),where("chapterId","==",chapterId))));


        if (!isCurrent()) return;
        const missions = [];


        missionSnapshot.forEach(
            (documentSnapshot) => {

                missions.push({

                    id:
                        documentSnapshot.id,

                    ...documentSnapshot.data()

                });

            }
        );


        /* ==================================
           MATCH MISSIONS TO CHAPTER
        ================================== */

        const chapterMissions =
            missions

                .filter(
                    (mission) =>

                        mission.chapterId ===
                            chapterId &&

                        mission.status ===
                            "active"
                )

                .sort(
                    (a, b) =>

                        (Number(a.order) || 0) -
                        (Number(b.order) || 0)
                );


        if (
            chapterMissions.length === 0
        ) {

            showError(
                "No missions are available for this chapter yet."
            );

            return;
        }


        /* ==================================
           LOAD STUDENT PROGRESS
        ================================== */

        const progressSnapshot =
            await getDocs(
                query(
                    collection(
                        db,
                        "studentProgress"
                    ),
                    where(
                        "userId",
                        "==",
                        user.uid
                    )
                )
            );


        if (!isCurrent()) return;
        const completedMissionIds =
            new Set();


        progressSnapshot.forEach(
            (documentSnapshot) => {

                const progress =
                    documentSnapshot.data();


                if (
                    progress.userId ===
                        user.uid &&
                    (progress.chapterId == null || progress.chapterId === chapterId) &&

                    progress.completed ===
                        true
                ) {

                    completedMissionIds.add(
                        progress.missionId
                    );

                }

            }
        );


        /* ==================================
           DETERMINE MISSION STATES
        ================================== */

        const missionStates =
            chapterMissions.map(
                (mission, index) => {

                    const isCompleted =
                        completedMissionIds.has(
                            mission.id
                        );


                    /*
                     * The first mission is
                     * always available.
                     */

                    let isUnlocked =
                        index === 0;


                    /*
                     * Later missions require
                     * completion of the mission
                     * immediately before them.
                     */

                    if (index > 0) {

                        const previousMission =
                            chapterMissions[
                                index - 1
                            ];


                        isUnlocked = chapterMissions.slice(0, index)
                            .every(item => completedMissionIds.has(item.id));

                    }


                    return {

                        ...mission,

                        isCompleted,
                        isUnlocked: globalThis.__lakbayExplorationPreview===true || isUnlocked

                    };

                }
            );


        loadedMissionStates =
            missionStates;
        document.getElementById('chapterExpeditionProgress')?.remove();
        const expedition=document.createElement('div');expedition.id='chapterExpeditionProgress';expedition.className='chapter-expedition-progress';
        const count=missionStates.filter(m=>m.isCompleted).length;
        const caption=document.createElement('strong');caption.textContent=count+' of '+missionStates.length+' missions finished';
        const meter=document.createElement('progress');meter.max=missionStates.length;meter.value=count;meter.setAttribute('aria-label','Chapter mission completion');
        meter.style.setProperty('--mission-step', (100 / Math.max(1, missionStates.length)) + '%');
        expedition.append(caption,meter);document.querySelector('.mission-chapter-header').append(expedition);


        /* ==================================
           CHAPTER CHALLENGE UNLOCK CHECK
        ================================== */

        isChapterChallengeUnlocked =
            missionStates.every(
                (mission) =>
                    mission.isCompleted
            );


        console.log(
            "Chapter Challenge unlocked:",
            isChapterChallengeUnlocked
        );

        /* ==========================================
   CHECK CHAPTER CHALLENGE COMPLETION
========================================== */

const chapterProgressId =
    `${user.uid}_${chapterId}`;

const chapterProgressSnapshot =
    await getDoc(
        doc(
            db,
            "studentChapterProgress",
            chapterProgressId
        )
    );

if (!isCurrent()) return;
isChapterChallengeCompleted =
    chapterProgressSnapshot.exists() &&
    chapterProgressSnapshot.data().completed === true;


        /* ==================================
           FIND DEFAULT CURRENT MISSION
        ================================== */

        let currentMission = nextUnfinishedMission();


        /*
         * If every mission has already been
         * completed, use the final mission as
         * the default review mission.
         */

        if (!currentMission) {

            currentMission =
                missionStates[
                    missionStates.length - 1
                ];

        }


        /* ==================================
           SELECT DEFAULT MISSION
        ================================== */

        selectedMissionId =
            currentMission.id;


        displaySelectedMission(
            currentMission
        );


        displayMissionPath(
            loadedMissionStates,
            selectedMissionId,
            isChapterChallengeUnlocked,
            loadedChapterName
        );


        renderChapterNextAction(chapter, user, isCurrent);

        /* ==================================
           SHOW PAGE
        ================================== */

        missionLoading.hidden =
            true;

        missionError.hidden =
            true;

        missionContent.hidden =
            false;
        missionGuideUser = loadingUser;
        emitMissionGuide();


    } catch (error) {

        if (!isCurrent()) return;
        console.error(
            "Unable to load mission:",
            error
        );


        showError(
            "We could not load this mission. Please try again."
        );

    }

}


/* ==========================================
   DISPLAY SELECTED MISSION
========================================== */

function nextUnfinishedMission() {
    return loadedMissionStates.find(row => row.isUnlocked && !row.isCompleted);
}

function displaySelectedMission(mission) {

    if (!mission) {
        return;
    }

    missionTitle.dataset.chapterId=chapterId;missionTitle.dataset.missionId=mission.id;
    document.dispatchEvent(new CustomEvent('lakbay:mission-selected',{detail:{chapterId,missionId:mission.id}}));


    selectedMissionId =
        mission.id;
    emitMissionGuide();


        /* ==================================
   MISSION STATUS LABEL
================================== */

const missionStatusLabel =
    document.getElementById(
        "missionStatusLabel"
    );

if (missionStatusLabel) {

    const number = loadedMissionStates.findIndex(row => row.id === mission.id) + 1;
    missionStatusLabel.textContent = (number ? 'Mission ' + number + ' of ' + loadedMissionStates.length : 'Mission') +
        (mission.isCompleted ? ' · Review' : '');

}


    /* ==================================
       MISSION TITLE
    ================================== */

    missionTitle.textContent =
        mission.title ||
        "Untitled Mission";


    /* ==================================
       MISSION INTRODUCTION
    ================================== */

    missionIntroduction.textContent =
        mission.introduction || mission.description ||
        "";


    /* ==================================
       LEARNING OBJECTIVE
    ================================== */

    const objectives = (Array.isArray(mission.learningObjectives) ? mission.learningObjectives : [mission.learningObjective])
        .filter(value => typeof value === "string" && value.trim()).map(value=>value.trim());
    if (missionLearningGoal && missionLearningObjective) {
        missionLearningObjective.replaceChildren();
        if (objectives.length) {
            const list = document.createElement("ul");
            for (const objective of objectives.slice(0,1)) {
                const item = document.createElement("li");item.textContent=objective;list.append(item);
            }
            missionLearningObjective.append(list);
            if(objectives.length>1){const details=document.createElement('details'),summary=document.createElement('summary'),more=document.createElement('ul');details.className='mission-more-goals';const updateLabel=()=>{summary.textContent=details.open?'Show fewer goals':'Show '+(objectives.length-1)+' more '+(objectives.length===2?'goal':'goals');};updateLabel();details.addEventListener('toggle',updateLabel);for(const objective of objectives.slice(1)){const item=document.createElement('li');item.textContent=objective;more.append(item);}details.append(summary,more);missionLearningObjective.append(details);}
        }
        missionLearningGoal.hidden = !objectives.length;
    }

    /* ==================================
       MISSION XP
    ================================== */

    document.getElementById('missionReward').hidden = mission.isCompleted || !(Number(mission.xpReward) > 0) || globalThis.__lakbayExplorationPreview === true;
    missionXp.textContent =
        `+${Number(
            mission.xpReward
        ) || 0} XP`;


    /* ==================================
       BEGIN / REVIEW BUTTON
    ================================== */

    document.getElementById('missionResumePosition').hidden = true;
    document.getElementById('missionBriefingDetails').open = false;
    document.querySelector('#missionBriefingDetails .mission-how-to-play').open = false;
    beginMissionButton.textContent = mission.isCompleted ? 'Review story' : 'Start Story';


    beginMissionButton.setAttribute(
        "aria-label",
        mission.isCompleted
            ? `Review ${
                mission.title ||
                "mission"
            }`
            : `Begin ${
                mission.title ||
                "mission"
            }`
    );


    beginMissionButton.onclick =
        () => {

            if (!mission.isUnlocked) {
                return;
            }


            navigatePage('story.html?' + new URLSearchParams({chapter:chapterId,mission:mission.id}));

        };
    enhanceSelectedMission(mission);

}


/* ==========================================
   DISPLAY MISSION PATH
========================================== */

function displayMissionPath(
    missions,
    selectedId,
    chapterChallengeUnlocked,
    chapterName
) {

    if (!missionPath) {
        return;
    }


    document.getElementById('missionCelebration')?.remove();
    missionPath.innerHTML =
        "";
    const completedIndex = recentlyCompletedMission
        ? missions.findIndex(mission => mission.id === recentlyCompletedMission && mission.isCompleted)
        : -1;
    const nextMission = completedIndex >= 0 ? missions[completedIndex + 1] : null;
    const revealNext = nextMission?.isUnlocked && !nextMission.isCompleted;
    const revealFinale = completedIndex === missions.length - 1 && completedIndex >= 0 &&
        chapterChallengeUnlocked && !isChapterChallengeCompleted;


    /* ==================================
       DISPLAY REGULAR MISSIONS
    ================================== */

    missions.forEach(
        (mission, index) => {

            const item =
                document.createElement(
                    "div"
                );


            const isSelected =
                mission.id ===
                selectedId && !chapterChallengeUnlocked;


            /* ==================================
               COMPLETED MISSION
            ================================== */

            if (mission.isUnlocked) {
                const state = mission.isCompleted ? 'completed' : isSelected ? 'current' : 'unlocked';
                const icon = mission.isCompleted ? '✓' : '<span class="interface-icon interface-icon--compass" aria-hidden="true"></span>';
                const label = mission.isCompleted ? 'Completed' : isSelected ? 'You are here' : 'Available';
                item.className = 'mission-path-item ' + state;
                item.innerHTML = `
                    <div class="mission-path-node" aria-hidden="true">${icon}</div>
                    <div class="mission-path-content">
                        <span>Mission ${index + 1}</span>
                        <strong>${escapeHtml(mission.title || 'Mission')}</strong>
                        <small></small>
                        <span class="mission-state-chip ${state}-chip">${label}</span>
                    </div>`;
                if (isSelected) item.setAttribute('aria-current','step');
                makeMissionSelectable(item, mission);
            } else {
                item.className = "mission-path-item locked";


                const missing = missions.slice(0, index)
                    .flatMap((row, position) => row.isCompleted ? [] : [position + 1]);
                const requirement = missing.length === 1
                    ? 'Finish Mission ' + missing[0] + ' to unlock.'
                    : missing.length === 2
                        ? 'Finish Missions ' + missing.join(' and ') + ' to unlock.'
                        : missing.length && missing.at(-1) - missing[0] === missing.length - 1
                        ? 'Finish Missions ' + missing[0] + ' through ' + missing.at(-1) + ' to unlock.'
                        : 'Finish the earlier missions to unlock.';


                item.innerHTML = `

                    <div class="mission-path-node">
                        <span class="interface-icon interface-icon--lock" aria-hidden="true"></span>
                    </div>

                    <div class="mission-path-content">

                        <span>
                            Mission ${index + 1}
                        </span>

                        <strong>
                            ${escapeHtml(
                                mission.title ||
                                "Mission"
                            )}
                        </strong>

                        <small>
                            ${requirement}
                        </small>

                        <span
                            class="mission-state-chip locked-chip"
                        >
                             Locked
                        </span>

                    </div>

                `;

            }


            if (index === completedIndex && (revealNext || revealFinale)) item.classList.add('trail-just-completed');
            if (revealNext && mission === nextMission) item.classList.add('trail-next-stop');
            missionPath.appendChild(
                item
            );

        }
    );


    /* ==========================================
       CHAPTER CHALLENGE
    ========================================== */

    const challengeItem =
        document.createElement(
            "div"
        );


    if (chapterChallengeUnlocked || globalThis.__lakbayExplorationPreview===true) {

        challengeItem.className =
            "mission-path-item chapter-challenge unlocked";


        challengeItem.innerHTML = `

            <div class="mission-path-node">
                <span class="interface-icon interface-icon--trophy" aria-hidden="true"></span>
            </div>

            <div class="mission-path-content">

                <span>
                    CHAPTER CHALLENGE
                </span>

                <strong>
                    Final Challenge:
                    ${escapeHtml(
                        chapterName ||
                        "Chapter Challenge"
                    )}
                </strong>

                <small>
    ${isChapterChallengeCompleted
        ? "Chapter completed • Select to replay"
        : "All missions completed • Final challenge ready"}
</small>

              <span
    class="mission-state-chip ${isChapterChallengeCompleted
        ? "completed-chip"
        : "challenge-chip"}"
>
    ${isChapterChallengeCompleted
        ? "✓ Chapter Completed"
        : "Ready"}
</span>

            </div>

        `;


        challengeItem.setAttribute(
            "role",
            "button"
        );


        challengeItem.setAttribute(
            "tabindex",
            "0"
        );


        const openChallenge =
            () => {

                navigatePage('chapter-challenge.html?' + new URLSearchParams({chapter:chapterId}));

            };


        challengeItem.addEventListener(
            "click",
            openChallenge
        );


        challengeItem.addEventListener(
            "keydown",
            (event) => {

                if (
                    event.key === "Enter" ||
                    event.key === " "
                ) {

                    event.preventDefault();

                    openChallenge();

                }

            }
        );

    } else {

        challengeItem.className = "mission-path-item chapter-challenge locked";
        challengeItem.setAttribute("aria-disabled", "true");
        const remaining = missions.filter(mission => !mission.isCompleted).length;


        challengeItem.innerHTML = `

            <div class="mission-path-node">
                <span class="interface-icon interface-icon--lock" aria-hidden="true"></span>
            </div>

            <div class="mission-path-content">

                <span>
                    FINAL STOP
                </span>

                <strong>
                    Final Chapter Challenge
                </strong>

                <small>
                    ${remaining ? `Complete ${remaining} more ${remaining === 1 ? 'mission' : 'missions'} to unlock.` : 'Complete all chapter requirements to unlock.'}
                </small>

                <span
                    class="mission-state-chip locked-chip"
                >
                     Locked
                </span>

            </div>

        `;

    }


    missionPath.appendChild(
        challengeItem
    );
    if (revealFinale) challengeItem.classList.add('trail-next-stop');
    if (finaleCleared) {
        finaleCleared = false;
        const url = new URL(location.href);
        url.searchParams.delete('finaleCleared');
        history.replaceState(history.state, '', url);
        if (isChapterChallengeCompleted) {
            challengeItem.classList.add('trail-next-stop', 'trail-finale-cleared');
            challengeItem.previousElementSibling?.classList.add('trail-just-completed');
            requestAnimationFrame(() => {
                document.getElementById('chapterCompletionLink')?.scrollIntoView({block:'nearest', behavior:'instant'});
            });
        }
    }
    if (revealNext || revealFinale) {
        const notice = document.createElement('div');
        notice.id = 'missionCelebration';
        notice.setAttribute('role','status');
        const badge = document.createElement('span');
        badge.setAttribute('aria-hidden','true');
        badge.textContent = '✓';
        const message = document.createElement('strong');
        message.textContent = 'Mission ' + (completedIndex + 1) + ' complete!';
        const unlock = document.createElement('span');
        unlock.textContent = revealFinale ? 'Chapter challenge unlocked!' : 'Mission ' + (completedIndex + 2) + ' unlocked!';
        notice.append(badge,message,unlock);
        const destination = revealFinale ? document.getElementById('chapterCompletionAction') : beginMissionButton.closest('.mission-introduction-card');
        destination.prepend(notice);
        requestAnimationFrame(() => {
            const stop = revealFinale ? document.getElementById('chapterCompletionLink') : beginMissionButton;
            if (!stop) return;
            stop.focus({preventScroll:true});
            stop.scrollIntoView({block:'nearest', behavior:'instant'});
        });
    }
    if (recentlyCompletedMission) {
        recentlyCompletedMission = null;
        const url = new URL(location.href);
        url.searchParams.delete('completedMission');
        history.replaceState(history.state, '', url);
    }

}


/* ==========================================
   MAKE MISSION SELECTABLE
========================================== */

function setTrailAction(item, mission, action) {
    item.querySelector('small').textContent = action;
    item.setAttribute('aria-label', action + ': ' + (mission.title || 'Mission'));
}

function makeMissionSelectable(item, mission) {
    item.setAttribute('role','button');
    item.tabIndex = 0;
    const current = item.hasAttribute('aria-current');
    setTrailAction(item, mission, mission.isCompleted ? 'Review story' :
        current && draftCheck ? 'Checking progress…' : 'Start Story');
    const generation = missionLoadGeneration;
    let opening = false;
    const open = async () => {
        if (opening || !mission.isUnlocked || missionContent.hidden || generation !== missionLoadGeneration) return;
        if (!current) {
            navigatePage('story.html?' + new URLSearchParams({chapter:chapterId,mission:mission.id}));
            return;
        }
        // A tap during the saved-progress check must still resume a pending quiz.
        opening = true;
        try {
            if (draftCheck) await draftCheck;
            if (generation === missionLoadGeneration && item.isConnected && !missionContent.hidden &&
                auth.currentUser?.uid === missionUserId && selectedMissionId === mission.id) {
                beginMissionButton.click();
            }
        } finally { opening = false; }
    };
    item.addEventListener('click',open);
    item.addEventListener('keydown',event=>{
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        if (!event.repeat) open();
    });
}

/* ==========================================
   ERROR
========================================== */

function showError(message) {
    missionGuideUser = null;
    emitMissionGuide();
    if (retryMissionLoadButton) retryMissionLoadButton.hidden = !auth.currentUser;
    const back = document.getElementById('missionRecoveryReturn');
    if (back) back.hidden = false;

    if (missionLoading) {

        missionLoading.hidden =
            true;

    }


    if (missionContent) {

        missionContent.hidden =
            true;

    }


    if (missionError) {

        missionError.textContent =
            message;

        missionError.hidden =
            false;

    }

}


/* ==========================================
   ESCAPE HTML
========================================== */

function escapeHtml(value) {

    const div =
        document.createElement(
            "div"
        );


    div.textContent =
        value ?? "";


    return div.innerHTML;

}


/* ==========================================
   START
   WAIT FOR FIREBASE AUTH
========================================== */

retryMissionLoadButton?.addEventListener("click", () => loadMissionPage());
window.addEventListener("pageshow", event => {
    if (event.persisted && auth.currentUser) loadMissionPage();
});
onAuthStateChanged(auth, user => {
    if (!user) {
        missionUserId = null;
        missionLoadGeneration++;
        missionFeatureRequest++;
        loadedMissionStates = [];
        selectedMissionId = null;
        isChapterChallengeUnlocked = false;
        isChapterChallengeCompleted = false;
        missionPath.replaceChildren();
        beginMissionButton.onclick = null;
        showError("Please sign in to view your missions.");
        return;
    }
    if (missionUserId === user.uid) return;
    missionUserId = user.uid;
    loadMissionPage();
});

/* ==========================================
   CHECK STUDENT CHAPTER ACCESS
========================================== */

async function checkStudentChapterAccess(user, requestedChapterId) {
    try {
        await requireLearningAccess(requestedChapterId);
        return { allowed: true, message: "" };
    } catch (error) {
        if (!(error instanceof LearningAccessError)) throw error;
        return { allowed: false, message: error.message };
    }
}
