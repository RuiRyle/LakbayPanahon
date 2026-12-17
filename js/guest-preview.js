import './student-audio-host.js';
import { animateAssessmentArrival, renderQuizHeartLoss } from './assessment-motion.js';

const byId = id => document.getElementById(id);
const audio = window.LakbayStudentAudio;
function playGuestCue(kind) {
    let volume = .85;
    try {
        const value = localStorage.getItem('lakbay-ui-sound-volume');
        if (value?.trim() && Number.isFinite(Number(value))) volume = Number(value) / 100;
    } catch {}
    audio.playSound(kind, volume);
}

function syncGuestMusic(narrating = false) {
    let focusEnabled = true;
    try { focusEnabled = localStorage.getItem('lakbay-focus-audio') !== 'off'; } catch {}
    let mode = 'normal';
    if (narrating) mode = 'narration';
    else if (focusEnabled && !byId('guestQuiz').hidden) mode = 'focus';
    else if (focusEnabled && !byId('guestLesson').hidden) mode = 'reading';
    audio.setFocusMode(mode);
}
document.addEventListener('lakbay:narration-state', event => syncGuestMusic(event.detail?.active));
document.addEventListener('click', event => {
    if (!event.isTrusted || !event.target.closest('button, a[href], summary')) return;
    audio.start();
    playGuestCue('activate');
}, true);
const scenes = JSON.parse(byId('guestScenes').content.textContent);
const opened = scenes.map(() => new Set());
let current = -1;

function notifyReader() {
    const scene = scenes[current];
    const complete = opened[current].size === scene.exploreItems.length;
    byId('storyClueProgress').textContent = opened[current].size + ' of ' + scene.exploreItems.length + ' clues opened';
    document.dispatchEvent(new CustomEvent('mission-quest-update', {detail: {
        sceneId: scene.id, lastScene: current === scenes.length - 1,
        completed: {storyExplore: complete}, targetId: 'storyExplore',
        tip: 'Open each clue to continue.', ready: complete,
        teaching: {help: scene.learningHelp, content: scene.content}
    }}));
}

function showScene(index) {
    document.dispatchEvent(new Event('mission-reading-stop'));
    if (index === scenes.length) {
        openQuiz();
        return;
    }
    current = index;
    const scene = scenes[index];
    document.dispatchEvent(new CustomEvent('mission-scene-start'));
    byId('sceneTitle').textContent = scene.title;
    byId('sceneTitle').tabIndex = -1;
    byId('sceneProgressText').textContent = 'Scene ' + (index + 1) + ' of ' + scenes.length;
    byId('storyProgress').max = scenes.length;
    byId('storyProgress').value = index + 1;
    const image = byId('storySceneImage');
    image.src = scene.imageUrl;
    image.alt = scene.imageAlt;
    image.hidden = false;
    byId('storyVisualFallback').hidden = true;
    byId('storyVisual').dataset.artworkState = 'ready';
    byId('storyVisualCaption').textContent = scene.imageCaption;
    byId('storyVisualCaption').hidden = false;
    byId('storyText').replaceChildren(...scene.content.split(/\n\s*\n/).map(part => {
        const paragraph = document.createElement('p');
        paragraph.textContent = part;
        return paragraph;
    }));
    byId('storyExplore').hidden = false;
    byId('storyExploreIntroduction').textContent = scene.exploreIntroduction;
    byId('storyExploreChoices').replaceChildren(...scene.exploreItems.map((item, i) => {
        const clue = document.createElement('details');
        clue.className = 'story-explore-choice';
        const title = document.createElement('summary');
        title.textContent = item.title;
        const text = document.createElement('p');
        text.textContent = item.discovery;
        clue.append(title, text);
        clue.open = opened[index].has(i);
        clue.addEventListener('toggle', () => {
            if (clue.open && current === index && !opened[index].has(i)) {
                opened[index].add(i);
                notifyReader();
            }
        });
        return clue;
    }));
    byId('previousStoryButton').disabled = index === 0;
    notifyReader();
    byId('sceneTitle').focus();
}

let missionEntry = byId('guestMapMission');
function enterGuestMission(event) {
    missionEntry = event.currentTarget;
    byId('guestMap').hidden = true;
    byId('guestLesson').hidden = false;
    syncGuestMusic();
    if (current === -1) showScene(0);
    else byId('sceneTitle').focus();
}
byId('guestStart').addEventListener('click', enterGuestMission);
byId('guestMapMission').addEventListener('click', enterGuestMission);
byId('guestMapButton').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.dispatchEvent(new Event('mission-reading-stop'));
    byId('guestLesson').hidden = true;
    byId('guestMap').hidden = false;
    byId('guestStartText').textContent = 'Continue mission';
    byId('guestMapMission').textContent = 'Continue the story mission';
    syncGuestMusic();
    missionEntry.focus();
});
byId('continueStoryButton').addEventListener('click', () => showScene(current + 1));
byId('previousStoryButton').addEventListener('click', () => showScene(current - 1));
window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
});

// Public examples follow the opening quiz's five topic slots.
const guestItems = [
    {prompt: 'A visitor asks why the Philippines is called an archipelago. What would you say?',
        options: ['It is one very large island.', 'It is a group of islands.', 'It is a chain of mountains.', 'It is a lake near the sea.'], key: 1,
        explanation: 'An archipelago is a group of islands surrounded by water.'},
    {prompt: 'On a map with north at the top, Manila is above Cebu City. Which way would you travel from Cebu City to Manila?',
        options: ['South', 'East', 'West', 'North'], key: 3,
        explanation: 'Follow the north arrow. Moving up on this map means traveling north.'},
    {prompt: 'Which island group would you label between Luzon and Mindanao?',
        options: ['The Visayas', 'Luzon', 'Mindanao', 'All three groups'], key: 0,
        explanation: 'From north to south, the three main island groups are Luzon, the Visayas, and Mindanao.'},
    {prompt: 'One island community grows rice. Another catches fish. How could the sea help them?',
        options: ['It grows rice for both groups.', 'It gives everyone the same job.', 'It gives boats a route to trade food.', 'It makes roads between the islands.'], key: 2,
        explanation: 'Boats can carry goods between islands, so communities can trade what they grow or catch.'},
    {prompt: 'A map shows green shapes and blue areas. Where can you check what those colors mean?',
        options: ['The north arrow', 'The map legend', 'The city name', 'The page number'], key: 1,
        explanation: 'The legend explains the symbols and colors used on that map.'}
];
const guestAnswers = Array(guestItems.length).fill(null);
let questionIndex = 0;
let quizFinished = false;
let started = false;
let locked = false;
let hearts = 3;
let lifeline = null;

let layoutRequest;
let lessonSheets = [];
async function loadQuizLayout() {
    const response = await fetch('quiz.html');
    if (!response.ok) throw Error('Quiz layout unavailable');
    const source = new DOMParser().parseFromString(await response.text(), 'text/html');
    const shared = selector => document.importNode(source.querySelector(selector), true);
    const page = shared('.quiz-page');
    page.replaceChildren(shared('#quizHeartsDepleted'));
    const content = shared('#quizContent');
    const result = shared('#quizResult');
    result.replaceChildren(shared('.quiz-debrief-header'), shared('#quizAnswerReview'), shared('.quiz-result-actions'));
    content.replaceChildren(shared('.quiz-header'), byId('guestBriefing'), shared('.quiz-progress-card'), shared('#questionCard'), result);
    content.hidden = false;
    page.append(content);
    const host = byId('guestQuiz');
    host.classList.add('quiz-page');
    host.replaceChildren(...page.children);
    byId('student-main').append(shared('.quiz-focus-bar'), host);
    const studentStyles = new Set([...source.querySelectorAll('link[rel="stylesheet"]')].map(link => link.getAttribute('href')));
    lessonSheets = [...document.querySelectorAll('link[rel="stylesheet"]')].filter(link =>
        !studentStyles.has(link.getAttribute('href')) && !link.href.endsWith('/guest-preview.css'));
    byId('quizTitle').textContent = 'The Philippines as an Archipelago: Location and Geography';
    byId('quizDescription').textContent = 'Guest preview. Your score stays in this visit.';
    byId('quizPassingRequirement').textContent = 'Answer 3 of 5 correctly and keep at least one heart.';
    byId('quizFocusExit').href = '#guestMap';
    byId('quizExpedition').hidden = false;
    byId('questionCard').hidden = true;
    byId('questionText').tabIndex = -1;
    byId('quizResultTitle').tabIndex = -1;
    byId('previousQuestionButton').hidden = true;
    byId('flagQuestionButton').hidden = true;
    byId('retryQuizButton').hidden = false;
    byId('continueResultButton').textContent = 'Finish preview';
    byId('reviewLessonLink').addEventListener('click', event => {
        event.preventDefault();
        closeQuiz();
        byId('guestStart').click();
    });
    if (document.fullscreenEnabled) {
        byId('quizFullscreen').hidden = false;
        byId('quizFullscreen').onclick = async () => {
            try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await byId('student-main').requestFullscreen();
            } catch { byId('quizFullscreenStatus').textContent = 'Full screen is unavailable.'; }
        };
        const syncGuestFullscreen = () => {
            const button = byId('quizFullscreen');
            byId('quizFullscreenStatus').textContent = '';
            button.toggleAttribute('data-expanded', Boolean(document.fullscreenElement));
            button.title = document.fullscreenElement ? 'Exit full screen' : 'Enter full screen';
            button.setAttribute('aria-label', button.title);
        };
        document.addEventListener('fullscreenchange', syncGuestFullscreen);
        syncGuestFullscreen();
    }
    bindQuiz();
}

function closeQuiz() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.body.classList.remove('mission-quiz-web');
    document.body.classList.add('story-web-page','simple-lesson','paper-reading');
    for (const link of lessonSheets) link.disabled = false;
    byId('guestQuiz').hidden = true;
    syncGuestMusic();
    document.querySelector('#student-main > .story-page').hidden = false;
}

async function openQuiz() {
    try {
        layoutRequest ??= loadQuizLayout();
        await layoutRequest;
    } catch {
        layoutRequest = null;
        byId('guestQuizStart').textContent = 'Quiz could not load. Try again';
        byId('guestLesson').hidden = true;
        byId('guestMap').hidden = false;
        byId('guestQuizStart').focus();
        return;
    }
    for (const link of lessonSheets) link.disabled = true;
    document.body.classList.remove('story-web-page','simple-lesson','paper-reading');
    document.querySelector('#student-main > .story-page').hidden = true;
    byId('guestMap').hidden = true;
    byId('guestLesson').hidden = true;
    byId('guestQuiz').hidden = false;
    syncGuestMusic();
    document.body.classList.add('mission-quiz-web');
    if (quizFinished) byId('quizResultTitle').focus();
    else if (started) showQuestion();
    else byId('guestBriefing').querySelector('h2').focus();
}

function showQuestion() {
    const item = guestItems[questionIndex];
    const answered = questionIndex + Number(locked);
    byId('questionProgress').textContent = 'Question ' + (questionIndex + 1) + ' of ' + guestItems.length;
    byId('answeredProgress').textContent = answered + ' answered';
    byId('quizProgressFill').style.width = (100 * answered / guestItems.length) + '%';
    byId('quizHearts').textContent = hearts + ' of 3 hearts';
    document.querySelector('.quiz-progress-card').querySelectorAll('.quiz-heart-tokens span').forEach((token, i) => {
        token.classList.toggle('spent', i >= hearts);
        token.textContent = i >= hearts ? '♡' : '♥';
    });
    byId('quizLifeline').disabled = Boolean(lifeline) || locked;
    byId('quizLifeline').querySelector('span').textContent = lifeline ? 'Bayani lifeline used' : 'Use Bayani lifeline';
    const feedback = byId('quizExpeditionFeedback');
    const correct = guestAnswers[questionIndex] === item.key;
    const previousCorrect = questionIndex > 0 && guestAnswers[questionIndex - 1] === guestItems[questionIndex - 1].key;
    feedback.textContent = locked && correct ? 'Correct. Checkpoint cleared.' : !locked && previousCorrect ? 'Previous answer correct.' : '';
    feedback.dataset.outcome = feedback.textContent ? 'correct' : '';
    const lostHeart = locked && !correct;
    const notice = byId('quizHeartLossNotice');
    notice.replaceChildren();
    if (lostHeart) renderQuizHeartLoss(notice, hearts);
    byId('quizExpedition').querySelectorAll('.quiz-heart-tokens > span').forEach((token, i) => {
        token.classList.toggle('heart-lost', lostHeart && i === hearts);
    });
    byId('questionText').textContent = item.prompt;
    const choices = byId('quizOptions');
    choices.replaceChildren(...item.options.map((answer, index) => {
        const label = document.createElement('button');
        label.type = 'button';
        const eliminated = lifeline?.questionIndex === questionIndex && lifeline.option === index;
        const selected = guestAnswers[questionIndex] === index;
        label.disabled = locked || eliminated;
        label.className = selected ? 'quiz-option selected' : 'quiz-option';
        label.setAttribute('aria-pressed', String(selected));
        label.classList.toggle('answer-locked', locked);
        label.classList.toggle('heart-loss-answer', selected && locked && !correct);
        label.classList.toggle('quiz-option-eliminated', eliminated);
        label.addEventListener('click', () => {
            guestAnswers[questionIndex] = index;
            for (const row of choices.children) {
                row.classList.toggle('selected', row === label);
                row.setAttribute('aria-pressed', String(row === label));
            }
            byId('nextQuestionButton').disabled = false;
        });
        const letter = document.createElement('span');
        letter.className = 'quiz-option-letter';
        letter.setAttribute('aria-hidden', 'true');
        letter.textContent = String.fromCharCode(65 + index);
        const copy = document.createElement('span');
        copy.className = 'quiz-option-text';
        copy.textContent = eliminated ? answer + ' — ruled out by Bayani' : answer;
        label.append(letter, copy);
        return label;
    }));
    byId('quizFocusProgress').textContent = byId('questionProgress').textContent;
    byId('questionNumber').textContent = 'Question ' + (questionIndex + 1);
    byId('quizAnswerHelp').textContent = locked ? 'Your answer is locked in.' : 'Choose one answer, then lock it in.';
    byId('nextQuestionButton').disabled = guestAnswers[questionIndex] === null;
    byId('missionCheckpoints').replaceChildren(...guestItems.map((_, i) => {
        const point = document.createElement('div');
        point.className = 'mission-checkpoint';
        point.classList.toggle('current', i === questionIndex);
        point.classList.toggle('answered', i < answered);
        if (i === questionIndex) point.setAttribute('aria-current','step');
        const dot = document.createElement('span');
        dot.className = 'mission-checkpoint-dot';
        dot.textContent = String(i + 1);
        const state = document.createElement('small');
        state.className = 'checkpoint-state';
        state.textContent = i < answered ? 'Answered' : i === questionIndex ? 'Current' : 'Unanswered';
        point.append(dot, state);
        return point;
    }));
    byId('nextQuestionButton').textContent = !locked ? 'Lock in answer' : questionIndex === guestItems.length - 1 ? 'See results' : 'Next question';
    if (locked) byId('nextQuestionButton').focus();
    else byId('questionText').focus();
}

function showScore() {
    quizFinished = true;
    const score = guestItems.filter((item, i) => guestAnswers[i] === item.key).length;
    byId('quizResult').dataset.outcome = hearts ? 'passed' : 'retry';
    byId('quizResultTitle').textContent = hearts ? 'Quiz passed!' : 'Try the mission again';
    byId('quizScore').textContent = Math.round(100 * score / guestItems.length) + '%';
    byId('quizResultPassingGoal').textContent = score + ' of ' + guestItems.length + ' correct';
    byId('quizResultMessage').textContent = (hearts === 0 ? 'You used your last heart. Review your answers and try again.' : 'You reached the goal of 3 correct answers!') + ' This guest score won’t be saved.';
    byId('quizAnswerReviewList').replaceChildren(...guestItems.slice(0, questionIndex + 1).map((item, i) => {
        const row = document.createElement('article');
        row.className = 'quiz-review-item ' + (guestAnswers[i] === item.key ? 'correct' : 'incorrect');
        const question = document.createElement('strong');
        question.textContent = item.prompt;
        const answer = document.createElement('p');
        answer.textContent = 'Your answer: ' + item.options[guestAnswers[i]] + '. ' + (guestAnswers[i] === item.key ? 'Correct!' : 'Correct answer: ' + item.options[item.key]);
        const clue = document.createElement('p');
        clue.textContent = item.explanation;
        row.append(question, answer, clue);
        return row;
    }));
    byId('questionCard').hidden = true;
    document.querySelector('.quiz-progress-card').hidden = true;
    byId('quizResult').hidden = false;
    byId('quizResultTitle').focus();
}

byId('guestQuizStart').addEventListener('click', openQuiz);
function bindQuiz() {
    byId('guestBegin').addEventListener('click', () => {
        playGuestCue('compass-ready');
        started = true;
        byId('guestBriefing').hidden = true;
        byId('questionCard').hidden = false;
        document.querySelector('.quiz-progress-card').hidden = false;
        showQuestion();
    });

    byId('quizLifeline').addEventListener('click', () => {
        if (locked || lifeline) return;
        const item = guestItems[questionIndex];
        const option = item.options.findIndex((_, i) => i !== item.key && i !== guestAnswers[questionIndex]);
        lifeline = {questionIndex, option};
        showQuestion();
    });

    byId('quizFocusExit').addEventListener('click', event => {
        event.preventDefault();
        closeQuiz();
        byId('guestMap').hidden = false;
        byId('guestQuizStart').textContent = quizFinished ? 'View my quiz result' : 'Continue the Mission Quiz';
        byId('guestQuizStart').focus();
    });
    byId('nextQuestionButton').addEventListener('click', event => {
        event.preventDefault();
        if (guestAnswers[questionIndex] === null) return;
        if (quizFinished) return;
        if (!locked) {
            locked = true;
            const correct = guestAnswers[questionIndex] === guestItems[questionIndex].key;
            if (!correct) hearts--;
            playGuestCue(correct ? 'correct' : hearts ? 'quiz-heart-lost' : 'hearts-depleted');
            if (hearts === 0) {
                showQuestion();
                showScore();
                byId('quizHeartsDepleted').showModal();
            } else if (correct) {
                if (questionIndex < guestItems.length - 1) {
                    locked = false;
                    questionIndex++;
                }
                showQuestion();
                animateAssessmentArrival(byId('quizExpeditionFeedback'));
            } else {
                showQuestion();
                byId('quizHeartLossNotice').scrollIntoView({block:'nearest'});
            }
        } else if (questionIndex === guestItems.length - 1) showScore();
        else {
            locked = false;
            questionIndex++;
            showQuestion();
        }
    });
    byId('retryQuizButton').addEventListener('click', () => {
        guestAnswers.fill(null);
        questionIndex = 0;
        quizFinished = false;
        locked = false;
        hearts = 3;
        lifeline = null;
        document.querySelector('.quiz-progress-card').hidden = false;
        byId('quizResult').querySelector('details').open = false;
        byId('quizResult').hidden = true;
        byId('questionCard').hidden = false;
        showQuestion();
    });
    byId('continueResultButton').addEventListener('click', () => {
        closeQuiz();
        byId('guestEnd').hidden = false;
        byId('guestEnd').querySelector('h1').focus();
    });
}
