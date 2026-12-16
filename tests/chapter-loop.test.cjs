const test = require('node:test');
const assert = require('node:assert/strict');
const {catalog} = require('../functions/audit-student-handoff.cjs');

test('the published journey agrees on every mission, challenge, era transition and finish', async () => {
    const {buildJourneyPath} = await import('../js/journey-path.js');
    const {resolveStudentJourney} = await import('../js/student-journey.js');
    const {nextChapterAfterCompletion, nextEraAfterCompletion} = await import('../js/chapter-continuation.js');
    const {eras, chapters, missions, chapterChallenges: challenges} = catalog().snapshot.collections;
    const userId = 'learner';
    const chapterProgress = [], missionProgress = [];
    const state = {userId, eras, chapters, missions, challenges, chapterProgress, missionProgress, attempts:[]};
    const path = () => buildJourneyPath(state).flatMap(era => era.chapters);
    const route = path();
    assert.equal(route.length, 16);
    const first = route[0].missions[0].id;
    missionProgress.push({userId, missionId:first, chapterId:'wrong', completed:true},
        {userId:'other', missionId:first, chapterId:route[0].id, completed:true});
    for (const [index, chapter] of route.entries()) {
        const chapterId = chapter.id;
        assert.ok(chapter.missions.length);
        for (const mission of chapter.missions) {
            const current = path()[index];
            assert.equal(current.challengeAccessible, false);
            assert.deepEqual(current.missions.filter(m=>m.accessible&&!m.completed).map(m=>m.id), [mission.id]);
            assert.equal(resolveStudentJourney(state).mission.id, mission.id);
            missionProgress.push({userId, chapterId, missionId:mission.id, completed:true});
        }
        assert.equal(path()[index].challengeAccessible, true);
        assert.equal(resolveStudentJourney(state).kind, 'challenge');
        assert.equal(resolveStudentJourney(state).chapter.id, chapterId);
        assert.ok(path().slice(index+1).every(row => !row.accessible));
        chapterProgress.push({userId, chapterId, completed:true});
        const next = route[index+1];
        const local = nextChapterAfterCompletion(chapterId, chapters, chapterProgress, missions, userId);
        const era = nextEraAfterCompletion(chapterId, chapters, chapterProgress, eras, userId);
        assert.equal(local?.id, next?.eraId === chapter.eraId ? next.id : undefined);
        assert.equal(era?.id, next?.eraId !== chapter.eraId ? next?.eraId : undefined);
    }
    const finish = resolveStudentJourney(state);
    assert.equal(finish.kind, 'complete');
    assert.equal(finish.completion.missionCount, missions.filter(m=>m.status==='active').length);
});
