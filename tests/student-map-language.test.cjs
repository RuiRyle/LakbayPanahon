const test = require('node:test');
const assert = require('node:assert/strict');
const {catalog} = require('../functions/audit-student-handoff.cjs');

test('Filipino journey labels cover the published catalog', async () => {
    const {filipinoMapLabel: translate} = await import('../js/student-map-language.js');
    const {eras, chapters, missions} = catalog().snapshot.collections;
    for (const item of [...eras, ...chapters, ...missions]) {
        assert.notEqual(translate(item.title), item.title, item.title);
    }
    for (const item of [...eras, ...chapters]) {
        assert.notEqual(translate(item.description), item.description, item.title);
    }
    for (const mission of missions) {
        assert.equal(translate('Start Story: '+mission.title), 'Simulan ang kuwento: '+translate(mission.title));
    }
    assert.equal(translate('Mission 3 of 5 · Review'), 'Misyon 3 sa 5 · Balikan');
    assert.equal(translate('Finish Missions 1 through 3 to unlock.'), 'Tapusin muna ang Misyon 1 hanggang 3.');
    assert.equal(translate('Unlisted lesson'), 'Unlisted lesson');
});

test('Filipino challenge rules and encounter feedback keep the original counts', async () => {
    const {filipinoChallengeLabel: translate} = await import('../js/student-challenge-language.js');
    const {chapterChallenges} = catalog().snapshot.collections;
    assert.equal(chapterChallenges.length, 16);
    for (const challenge of chapterChallenges) {
        const rules = translate(challenge.description);
        assert.notEqual(rules, challenge.description, challenge.id);
        if (challenge.description.includes('at least 7')) assert.match(rules, /7 tamang sagot/);
    }
    assert.equal(translate('Break the shield · 2 of 7 correct'), 'Basagin ang kalasag · 2 sa 7 ang tama');
    assert.equal(translate('Shield broken · 7 correct'), 'Basag na ang kalasag · 7 tama');
    assert.equal(translate('Question 4 cost 1 heart. Keep going!'), 'Bawas 1 puso sa tanong 4. Ituloy mo lang!');
    assert.equal(translate('1 question left when your hearts ran out.'), 'May 1 tanong pa nang maubos ang mga puso mo.');
    assert.equal(translate('Guardian of the Islands defeated'), 'Natalo mo ang Bantay ng mga Pulo!');
    assert.equal(translate('Unknown encounter'), 'Unknown encounter');
});
