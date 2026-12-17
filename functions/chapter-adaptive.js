'use strict';
const {chapterReading} = require('./chapter-reading');

// Keep the chapter's matching and trading games, and rotate the original
// scenarios. Every mission gets a turn before a mission repeats.
const levels = ['easy', 'medium', 'hard'];
const historyPath = a => 'serverAssessmentHistory/chapter:' + a.userId + ':' + a.challengeId;
const key = q => JSON.stringify([q.chapterMission, q.topic]);
// Matching and trading games can use instructions alone.
const text = q => typeof q.question === 'string'
  ? chapterReading(q.question).trim().toLowerCase().replace(/\s+/g, ' ')
  : '';

async function planChapter(tx, a, missions, shared, random) {
  const scenarios = a.questions.filter(q => !['matching','tradeSimulation'].includes(q.gameType));
  if (scenarios.length < 2) return;
  const history = await tx.get(historyPath(a));
  const prior = history?.userId === a.userId ? history : {};
  const offset = (prior.attempts || 0) % scenarios.length;
  const rotated = scenarios.slice(offset).concat(scenarios.slice(0, offset));
  const count = Math.min(missions.length, scenarios.length - 1);
  const start = (prior.attempts || 0) % missions.length;
  const ordered = missions.slice(start).concat(missions.slice(0,start));
  const weak = new Set(prior.weak || []);
  ordered.sort((x,y) => Number(weak.has(y.id)) - Number(weak.has(x.id)));

  // Spread adaptive turns between original games. Keep the first two
  // together so the very first answer can change the next question.
  const slots = {};
  for (let i=0; i<count; i++) {
    const at = i<2 ? i : 1 + Math.floor((i-1)*(a.questions.length-2)/(count-1));
    slots[at] = ordered[i].id;
  }
  a.chapterPlan = {
    slots, seen: prior.seen || [], missed: prior.missed || [], weak: [...weak],
    level: weak.size ? 'easy' : 'medium'
  };
  const originals = rotated.slice(count).concat(a.questions.filter(q=>!scenarios.includes(q)));
  const replacements = rotated.slice(0,count);
  a.questions = a.questions.map((_,i)=>({
    ...(slots[i] ? replacements.shift() : originals.shift()), order:i+1
  }));
  await pickChapterQuestion(tx,a,0,shared,random);
}

// Only read one mission bank for the next slot. The chosen question is
// frozen in the private attempt, including its grading key, for resume.
async function pickChapterQuestion(tx,a,index,shared,random) {
  const plan = a.chapterPlan;
  const missionId = plan.slots[index];
  if (!missionId) return;
  const quizzes = (await tx.list('quizzes','missionId',missionId)).filter(q=>q.status==='active');
  if (quizzes.length !== 1) return;
  const quiz = quizzes[0];
  if (!Array.isArray(quiz.questionBlueprint)) return;
  const topics = new Set(quiz.questionBlueprint.map(s=>s.topic));
  const previous = await tx.get('serverAssessmentHistory/' + a.userId + '_' + missionId);
  const seen = new Set([...plan.seen,...(previous?.seenQuestionIds || [])]);
  const bank = (await tx.list('questions','quizId',quiz.id)).filter(q =>
    q.status==='active' && topics.has(q.topic) && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(q.id) &&
    typeof q.question==='string' && q.question.trim() && !q.evidenceTask &&
    ['A','B','C','D'].every(k=>typeof q['option'+k]==='string' && q['option'+k].trim()) &&
    !a.questions.some(p=>p.id===q.id || text(p)===text(q)));
  const weights = Object.create(null);
  const target = plan.weak.includes(missionId) ? 'easy' : plan.level;
  for (const q of bank) {
    const weak = plan.missed.includes(JSON.stringify([missionId,q.topic])) ||
      previous?.topicMastery?.[q.topic]?.missed > 0;
    // Rank equally suitable topics randomly instead of always taking the
    // alphabetically first topic. Prefer new questions at the target level.
    const score = (q.difficulty===target ? 8 : 0) + (weak ? 4 : 0) +
      (!seen.has(q.id) ? 2 : 0) + (!plan.seen.includes(q.id) ? 1 : 0) + random();
    weights[q.topic] = Math.max(weights[q.topic] || 0,score);
  }
  const fresh = bank.filter(q=>!plan.seen.includes(q.id) && q.difficulty===target);
  const choose = pool => shared.selectAdaptiveQuestion(pool,{
    targetDifficulty:target,difficultyLevels:levels,topicWeights:weights,
    seenIds:[...seen],random
  });
  // The mission policy rejects some older, repetitive hard questions.
  // Fall back to the nearest suitable level before using a chapter scenario.
  const selected = (fresh.length && choose(fresh)) || choose(bank);
  if (selected) a.questions[index] = {...selected,question:chapterReading(selected.question),gameType:'multipleChoice',
    chapterMission:missionId,order:index+1};
}

async function advanceChapter(tx,a,q,shared,random) {
  const plan = a.chapterPlan;
  if (!plan || a.chapterLife.exhausted) return;
  plan.level = shared.nextAdaptiveDifficulty(q.difficulty || plan.level,a.chapterLife.lastCorrect,levels);
  await pickChapterQuestion(tx,a,Object.keys(a.answers).length,shared,random);
}

async function saveChapterHistory(tx,a,mark) {
  if (!a.chapterPlan) return;
  const path = historyPath(a);
  const old = await tx.get(path);
  const seen = new Set(old?.seen || []);
  const missed = new Set(old?.missed || []);
  const review = new Set(old?.review || []);
  for (const q of a.questions) {
    if (!Object.hasOwn(a.answers,q.id)) continue;
    // Only attribute an original game to a mission when its source is
    // unambiguous. Distractor cards are not evidence of a learning gap.
    const task = q.evidenceTask;
    const scene = task?.cards.find(c=>c.id===task.correctEvidenceId)?.sceneId;
    const mission = q.chapterMission || scene?.split('-scene')[0] ||
      (q.sourceMissionIds?.length===1 ? q.sourceMissionIds[0] : null);
    if (mission) {
      if (mark(q,a.answers[q.id])) review.delete(mission);
      else review.add(mission);
    }
    if (!q.chapterMission) continue;
    seen.add(q.id);
    if (mark(q,a.answers[q.id])) missed.delete(key(q));
    else missed.add(key(q));
  }
  tx.set(path,{userId:a.userId,attempts:(old?.attempts || 0)+1,
    seen:[...seen],missed:[...missed],review:[...review],
    weak:[...new Set([...review,...[...missed].map(k=>JSON.parse(k)[0])])]});
}

module.exports = {planChapter,advanceChapter,saveChapterHistory};
