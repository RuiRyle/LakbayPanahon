const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const scope=vm.createContext({});vm.runInContext(fs.readFileSync(require.resolve('../js/teacher-support-policy.js'),'utf8').replace(/export /g,''),scope);
const stamp=n=>({toMillis:()=>n});
test('review topics tolerate legacy values and collapse duplicate tags',()=>{
    assert.deepEqual([...scope.quizReviewTopics({topicsForReview:'legacy tag'})],[]);
    assert.deepEqual([...scope.quizReviewTopics({topicsForReview:[null,17,' ',' maps ','maps','trade']})],['maps','trade']);
    const attempt={missionId:'m1',passed:false,topicsForReview:'legacy tag',completedAt:stamp(1000)};
    assert.equal(scope.quizSupportSignals([attempt],2000).review[0],attempt);
});
test('follow-up evidence uses status time and only later dated attempts for the same mission',()=>{
    const note={missionId:'m1',statusAt:stamp(2000)};
    const evidence=scope.followupQuizEvidence(note,[{missionId:'m1',score:40,completedAt:stamp(1000)},{missionId:'m1',score:80,completedAt:stamp(3000)},{missionId:'m2',score:100,completedAt:stamp(4000)}],5000);
    assert.equal(evidence.attempts.length,1);assert.equal(evidence.latest.score,80);assert.equal(evidence.uncertain,false);
});
test('missing, future or tied timestamps do not fabricate a definite latest result',()=>{
    const note={missionId:'m1',statusAt:stamp(2000)};
    for(const extra of [{missionId:'m1'},{missionId:'m1',completedAt:stamp(9000)},{missionId:'m1',completedAt:stamp(3000)}]){
        const evidence=scope.followupQuizEvidence(note,[{missionId:'m1',completedAt:stamp(3000)},extra],5000);
        assert.equal(evidence.latest,null);assert.equal(evidence.uncertain,true);
    }
    assert.equal(scope.followupQuizEvidence({missionId:'m1'},[],5000).available,false);
});
test('a new status boundary excludes earlier follow-up attempts',()=>{
    const attempts=[{missionId:'m1',completedAt:stamp(3000)}];
    assert.equal(scope.followupQuizEvidence({missionId:'m1',statusAt:stamp(2000)},attempts,5000).attempts.length,1);
    assert.equal(scope.followupQuizEvidence({missionId:'m1',statusAt:stamp(4000)},attempts,5000).attempts.length,0);
});

test('quiz support labels separate absent, unavailable, uncertain and review evidence',()=>{
 assert.equal(scope.quizSupportLabel(null).state,'unavailable');
 let signals=scope.quizSupportSignals([],5000);assert.equal(scope.quizSupportLabel(signals).state,'no-evidence');assert.ok(scope.quizSupportLabel(signals).reason.includes('does not establish inactivity'));
 signals=scope.quizSupportSignals([{missionId:'m',passed:false,completedAt:stamp(2000)}],5000);assert.equal(scope.quizSupportLabel(signals).state,'review');assert.equal(signals.latestAt,2000);
 signals=scope.quizSupportSignals([{missionId:'m',passed:false,completedAt:stamp(9000)}],5000);assert.equal(scope.quizSupportLabel(signals).state,'uncertain');assert.equal(signals.review.length,0);
 signals=scope.quizSupportSignals([{missionId:'m',passed:true,completedAt:stamp(2000)}],5000);assert.equal(scope.quizSupportLabel(signals).state,'no-signal');assert.ok(scope.quizSupportLabel(signals).reason.includes('does not establish mastery'));
});
test('tied or invalid dates cannot generate a definite support diagnosis',()=>{
 for(const extra of [{missionId:'m'}, {missionId:'m',completedAt:stamp(9000)}, {missionId:'m',passed:true,completedAt:stamp(2000)}]){
 const signals=scope.quizSupportSignals([{missionId:'m',passed:false,completedAt:stamp(2000)},extra],5000);assert.equal(signals.review.length,0);assert.equal(scope.quizSupportLabel(signals).state,'uncertain');}
 const mixed=scope.quizSupportSignals([{missionId:'m',passed:false,completedAt:stamp(2000)},{missionId:'other'}],5000);assert.equal(scope.quizSupportLabel(mixed).state,'review');assert.ok(scope.quizSupportLabel(mixed).reason.includes('Other mission results'));
});

test('current-mission signals exclude retired missions and records from a different chapter',()=>{
    const missions=[{id:'m1',chapterId:'chapter-a'},{id:'m2',chapterId:'chapter-b'}];
    const records=[
        {missionId:'m1',chapterId:'chapter-a',passed:true,completedAt:stamp(1000)},
        {missionId:'m1',chapterId:'old-chapter',passed:false,completedAt:stamp(3000)},
        {missionId:'m2',chapterId:'chapter-b',passed:false,completedAt:stamp(2000)},
        {missionId:'retired',chapterId:'chapter-c',passed:false,completedAt:stamp(4000)}
    ];
    const signals=scope.quizEvidenceByMission(missions,records,5000);
    assert.equal(signals.attempts.length,2);
    assert.equal(signals.review.length,1);
    assert.equal(signals.review[0].missionId,'m2');
});

test('recent evidence ignores unusable dates and reports a tie instead of choosing a record',()=>{
    const first={date:stamp(3000)}, tied={date:stamp(3000)}, later={date:stamp(4000)};
    const invalid=[{}, {date:stamp(9000)}, {date:stamp(0)}];
    const latest=records=>scope.mostRecentDatedEvidence(records,record=>record.date,5000);
    assert.equal(latest(invalid).record,null);
    assert.equal(latest([first,...invalid]).record,first);
    assert.equal(latest([first,tied]).record,null);
    assert.equal(latest([first,tied]).tied,true);
    assert.equal(latest([first,tied,later]).record,later);
    assert.equal(latest([first,tied,later]).tied,false);
});

test('check-ins use recent consecutive misses and clear after passing',()=>{
 const missions=[{id:'m',chapterId:'c',title:'Trade'}],now=20*86400000;
 const attempt=(n,passed=false)=>({missionId:'m',chapterId:'c',completedAt:stamp(now-n),passed});
 const signal=rows=>scope.studentCheckIn(missions,rows,[],now);
 assert.equal(signal([]),null);
 assert.equal(signal([attempt(15*86400000)]),null);
 assert.equal(signal([attempt(1)]).priority,2);
 assert.equal(signal([attempt(1),attempt(2)]).priority,1);
 assert.equal(signal([attempt(1),attempt(2,true),attempt(3)]).priority,2);
 assert.equal(signal([attempt(1,true),attempt(2),attempt(3)]),null);
 assert.equal(signal([attempt(1),attempt(1,true)]),null);
 assert.equal(signal([attempt(-1)]),null);
 assert.equal(signal([{...attempt(1),chapterId:'old'}]),null);
});
test('current requests take priority and are counted once per mission',()=>{
 const missions=[{id:'m',chapterId:'c',title:'Trade'}];
 const request={missionId:'m',chapterId:'c',revision:2,responseRevision:2,understanding:'needs-help'};
 const signal=row=>scope.studentCheckIn(missions,[{missionId:'m',chapterId:'c',passed:false,completedAt:stamp(10)}],[row],20);
 assert.equal(signal(request).priority,0);
 assert.equal(signal(request).additional,0);
 assert.equal(signal({...request,responseRevision:1}).priority,2);
 assert.equal(signal({...request,understanding:'understood'}).priority,2);
});
