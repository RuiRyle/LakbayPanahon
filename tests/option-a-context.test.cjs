const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture}=require('./roadmap-assessment-fixture.cjs');
const mission={kind:'mission',chapterId:'chapter-3',missionId:'chapter3-mission1',quizId:'chapter3-quiz1'};

test('mission history informs replay while answer checkpoints avoid repeated history scans',async()=>{
    const {start,finish,submit,queries,rows}=fixture();
    const issued=await start(mission);
    assert.equal(issued.expedition.hearts,3);
    assert.equal(issued.questions.length,5);
    assert.ok(issued.questions.every(q=>!('correctAnswer' in q)));
    const first=await finish(issued,true);
    assert.equal(first.state.expedition.hearts,2);
    assert.equal(first.result.score,80);
    assert.deepEqual(first.result.xpBreakdown,{base:100,firstTry:10,perfect:0});
    assert.equal((await submit(first.state)).xpReward,110);
    assert.equal(rows.get('users/a').xp,110);
    const replay=await start(mission);
    assert.equal(replay.attemptNumber,2);
    assert.equal(replay.topicMastery[issued.questions[0].topic].missed,1);
    assert.notDeepEqual(replay.questions.map(q=>q.id),first.state.questions.map(q=>q.id));
    const second=await finish(replay);
    assert.deepEqual(second.result.xpBreakdown,{base:0,firstTry:0,perfect:10});
    assert.equal(rows.get('users/a').xp,120);
    assert.equal(queries.filter(c=>c==='studentQuizAttempts').length,2);
});

test('chapter and daily issuance start with empty answers and no mission history',async()=>{
    const {rows,start,queries}=fixture();
    for(const [key,m] of rows)if(key.startsWith('missions/')&&m.chapterId==='chapter-3'){
        const missionId=key.split('/')[1];
        rows.set('studentProgress/a_'+missionId,{userId:'a',missionId,chapterId:m.chapterId,completed:true,bestScore:100});
    }
    const chapter=await start({kind:'chapter',chapterId:'chapter-3',challengeId:'challenge-3'});
    const daily=await start({kind:'daily',challengeId:'d1'});
    assert.equal(chapter.chapterHearts.remaining,5);
    assert.equal(chapter.questions.length,10);
    assert.equal(daily.questions.length,1);
    for(const attempt of [chapter,daily]){
        assert.deepEqual(attempt.answers,{});
        assert.deepEqual(attempt.topicMastery,{});
        assert.equal(attempt.result,null);
        assert.equal(attempt.expedition,null);
    }
    assert.equal(queries.includes('studentQuizAttempts'),false);
});
