const assert = require('node:assert/strict');
const fs = require('node:fs');
const {test} = require('node:test');
const code = fs.readFileSync(require.resolve('../js/challenge-reading.js'),'utf8');
const reading = import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

test('Grade 5 prompts fit the catalog and leave changed questions alone', async () => {
    const {challengePrompt} = await reading;
    const chapters = ['prologue-migration','roadmap-chapter34-migration','evidence-challenge-pilot',
        ...Array.from({length:11},(_,i)=>'chapter'+(i+5)+'-challenge-migration')];
    const missions = require('../data/journey-finale-definition.json').definition.missions;
    for(const chapter of chapters){
        const questions = require('../data/'+chapter+'.json').writes
            .filter(w=>w.path.startsWith('chapterChallengeQuestions/'))
            .map(w=>({...w.fields,id:w.path.split('/')[1]}));
        assert.ok(questions.length,chapter);
        for(const q of questions){
            const prompt = challengePrompt(q);
            assert.ok(prompt && prompt!==q.question,q.id);
            assert.equal(challengePrompt({...q,question:'Updated question'}),'Updated question');
        }
        const number = chapter.match(/^chapter(\d+)/)?.[1];
        if(number){
            const covered = questions.filter(q=>q.gameType==='matching').flatMap(q=>q.sourceMissionIds);
            const expected = missions.filter(m=>m.chapterId==='chapter-'+number).map(m=>m.id);
            assert.deepEqual([...new Set(covered)].sort(),expected.sort());
        }
    }
});
