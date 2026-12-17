'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { randomUUID } = require('node:crypto');
const { studentAccessHandler } = require('../functions/student-access-callable');

function fixture(guardianMail = true, sendGuardianMail) {
    let time = 1_800_000_000_000;
    const docs = new Map();
    const revoked = [];
    const snapshot = path => ({ exists: docs.has(path), data: () => docs.get(path) });
    const db = {
        collection: name => ({
            doc: (id = randomUUID()) => {
                const path = name + '/' + id;
                return { id, path, get: async () => snapshot(path), delete: async () => docs.delete(path) };
            },
            where: (field, operator, value) => ({
                async get() {
                    assert.equal(operator, '==');
                    return { docs: [...docs].filter(([path, data]) =>
                        path.startsWith(name + '/') && data[field] === value
                    ).map(([path]) => ({ id: path.split('/')[1] })) };
                }
            })
        }),
        async runTransaction(callback) {
            const writes = [];
            const result = await callback({
                get: async doc => {
                    assert.equal(writes.length, 0, 'Firestore requires transaction reads before writes');
                    return snapshot(doc.path);
                },
                create: (doc, value) => writes.push(() => {
                    assert.ok(!docs.has(doc.path));
                    docs.set(doc.path, value);
                }),
                set: (doc, value) => writes.push(() => docs.set(doc.path, value)),
                update: (doc, value) => writes.push(() => docs.set(doc.path, { ...docs.get(doc.path), ...value }))
            });
            for (const write of writes) write();
            return result;
        }
    };
    const auth = {
        createCustomToken: async uid => 'session:' + uid,
        revokeRefreshTokens: async uid => { revoked.push(uid); }
    };
    const handle = studentAccessHandler({ db, auth, guardianMail, sendGuardianMail, now: () => time, timestamp: () => time });
    const account = {
        action: 'register', registrationKey: randomUUID(), username: 'student_test', passphrase: 'ocean-map-72',
        firstName: 'Sample', middleName: '', lastName: 'Student', question: 'food', answer: 'Pizza'
    };
    return {
        account, docs, revoked, call: data => handle({ data, rawRequest: { ip: '127.0.0.1' } }),
        advance: ms => { time += ms; },
        latestMail() {
            const mails = [...docs].filter(([path]) => path.startsWith('studentGuardianMail/'));
            const message = mails.at(-1)?.[1].message;
            const url = message && new URL(message.text.split('\n\n')[1]);
            return url && { mode: url.searchParams.get('mode'), ...Object.fromEntries(new URLSearchParams(url.hash.slice(1))) };
        }
    };
}

const rejectsWith = (promise, code) => assert.rejects(promise, error => error.code === code);

test('student registration stores only supported optional suffixes', async () => {
    for (const nameSuffix of [undefined, '', 'Jr.', 'III']) {
        const app = fixture();
        await app.call({...app.account, nameSuffix});
        const profile = [...app.docs].find(([path]) => path.startsWith('users/'))[1];
        assert.equal(profile.nameSuffix, nameSuffix || undefined);
        assert.equal(profile.lastName, app.account.lastName);
    }
    const app = fixture();
    await rejectsWith(app.call({...app.account, nameSuffix:'123'}), 'invalid-argument');
});

test('username signup is retryable and accepts a one-word answer', async () => {
    const app = fixture();
    await rejectsWith(app.call({ ...app.account, answer: '   ' }), 'invalid-argument');
    await rejectsWith(app.call({ ...app.account, question: '' }), 'invalid-argument');
    const created = await app.call(app.account);
    assert.equal(created.recoveryQuestion, 'food');
    assert.deepEqual(await app.call({ action: 'question-prompt', username: 'STUDENT_TEST' }), { question: 'food' });
    const unknown = { action: 'question-prompt', username: 'unknown_student' };
    await rejectsWith(app.call(unknown), 'permission-denied');
    assert.deepEqual(await app.call(app.account), created);
    assert.deepEqual(await app.call({ ...app.account, question: 'pet' }), created);
    assert.equal(created.recoveryCode, undefined);
    await rejectsWith(app.call({ ...app.account, username: 'STUDENT_TEST', registrationKey: randomUUID() }), 'already-exists');
    assert.equal([...app.docs.values()].some(doc => JSON.stringify(doc).includes(app.account.answer)), false);
    const result = await app.call({ ...app.account, action: 'sign-in' });
    assert.match(result.token, /^session:/);
});

test('student sign-in respects capitalization while registration reserves all case variants', async () => {
    for (const [username, other] of [['ruiryle', 'Ruiryle'], ['RuiRyle', 'ruiryle']]) {
        const app = fixture();
        const signup = { ...app.account, username };
        assert.equal((await app.call(signup)).username, username);
        const login = { action: 'sign-in', username, passphrase: signup.passphrase };
        await rejectsWith(app.call({ ...login, username: other }), 'permission-denied');
        await rejectsWith(app.call({ ...login, username: 'RUIRYLE' }), 'permission-denied');
        assert.match((await app.call(login)).token, /^session:/);
        await rejectsWith(app.call({ ...signup, username: other, registrationKey: randomUUID() }), 'already-exists');
        assert.deepEqual(await app.call({ action: 'question-prompt', username }), { question: 'food' });
    }
});

test('five question guesses exhaust attempts across username casing; a successful reset changes the password', async () => {
    const app = fixture();
    await app.call(app.account);
    const data = { action: 'question', username: 'STUDENT_TEST', question: 'food', passphrase: 'new-ocean-map',
        recoveryRequestId: randomUUID() };
    for (let attempt = 0; attempt < 5; attempt++) {
        await rejectsWith(app.call({ ...data, code: app.account.answer, question: 'pet' }), 'permission-denied');
    }
    await rejectsWith(app.call({ ...data, code: app.account.answer, username: app.account.username }), 'resource-exhausted');
    app.advance(15 * 60_000 + 1);
    const reset = await app.call({ ...data, code: ' PIZZA  ' });
    assert.deepEqual(reset, { username: app.account.username });
    assert.deepEqual(await app.call({ ...data, code: app.account.answer }), reset);
    assert.equal(app.revoked.length, 1);
    await rejectsWith(app.call({ ...app.account, action: 'sign-in' }), 'permission-denied');
    await rejectsWith(app.call({ ...data, action: 'backup', code: 'A'.repeat(24) }), 'permission-denied');
    await rejectsWith(app.call({ ...data, action: 'sign-in' }), 'permission-denied');
    assert.match((await app.call({ ...data, username: reset.username, action: 'sign-in' })).token, /^session:/);
});

test('guardian must confirm the email before receiving an expiring, single-use reset link', async () => {
    const app = fixture();
    const { username, guardianPending } = await app.call({ ...app.account, guardianEmail: 'guardian@example.com' });
    assert.equal(guardianPending, true);
    const verification = app.latestMail();
    assert.equal(verification.mode, 'guardian-confirm');
    await rejectsWith(app.call({ ...verification, action: 'guardian-reset', passphrase: 'new-ocean-map' }), 'permission-denied');
    await app.call({ ...verification, action: verification.mode });
    await rejectsWith(app.call({ ...verification, action: verification.mode }), 'permission-denied');

    app.advance(60_001);
    const request = { email: ' Guardian@example.com ', action: 'guardian-request-by-email' };
    assert.deepEqual(await app.call(request), await app.call({ ...request, email: 'unknown@example.com' }));
    const link = app.latestMail();
    assert.equal(link.mode, 'guardian-reset');
    app.advance(60_001);
    await app.call(request);
    assert.deepEqual(app.latestMail(), link);
    const reset = { ...link, action: link.mode, passphrase: 'new-ocean-map' };
    assert.deepEqual(await app.call(reset), { username });
    await rejectsWith(app.call(reset), 'permission-denied');
    app.advance(60_001);
    await app.call(request);
    const expiringLink = app.latestMail();
    app.advance(30 * 60_000 + 1);
    await rejectsWith(app.call({ ...reset, code: expiringLink.code }), 'permission-denied');
});

test('configured delivery sends confirmation and reset after commit and clears queued links', async () => {
    const deliveries = [];
    const app = fixture(true, async (entry, id) => {
        assert.ok(app.docs.has('studentGuardianMail/' + id));
        assert.deepEqual(entry.to, ['guardian@example.com']);
        const url = new URL(entry.message.text.split('\n\n')[1]);
        deliveries.push({mode: url.searchParams.get('mode'), ...Object.fromEntries(new URLSearchParams(url.hash.slice(1)))});
        return 'sent';
    });
    const signup = {...app.account, guardianEmail: 'guardian@example.com'};
    await app.call(signup);
    await app.call(signup);
    assert.equal(deliveries.length, 1);
    assert.equal(deliveries[0].mode, 'guardian-confirm');
    await app.call({...deliveries[0], action: 'guardian-confirm'});
    await app.call({username: signup.username, action: 'guardian-request'});
    assert.equal(deliveries.length, 2);
    assert.equal(deliveries[1].mode, 'guardian-reset');
    assert.equal(app.latestMail(), undefined);
    await app.call({...deliveries[1], action: 'guardian-reset', passphrase: 'new-ocean-map-72'});
});

test('a rejected guardian email can be requested again after the existing cooldown', async () => {
    let sends = 0;
    const app = fixture(true, async () => ++sends === 1 ? 'rejected' : 'sent');
    await app.call({...app.account, guardianEmail: 'guardian@example.com'});
    const request = {action: 'guardian-request', username: app.account.username};
    await app.call(request);
    assert.equal(sends, 1);
    app.advance(60_001);
    await app.call(request);
    assert.equal(sends, 2);
    await app.call(request);
    assert.equal(sends, 2);
});

test('question ticket authorizes one reset and expires after ten minutes', async () => {
    const app = fixture();
    await app.call(app.account);
    const { username, question, answer: code } = app.account;
    const verify = { action: 'question-verify', username, question, code };
    const reset = { action: 'question', username, passphrase: 'new-ocean-map' };
    await rejectsWith(app.call({ ...verify, code: 'wrong' }), 'permission-denied');
    await rejectsWith(app.call({ ...reset, ticket: 'invalid', question, code }), 'permission-denied');
    const expired = await app.call(verify);
    app.advance(10 * 60_000 + 1);
    await rejectsWith(app.call({ ...reset, ...expired }), 'permission-denied');
    const verified = await app.call(verify);
    await app.call({ ...reset, ...verified });
    await rejectsWith(app.call({ ...reset, ...verified }), 'permission-denied');
});

test('email signup fails cleanly when delivery is disabled', async () => {
    const app = fixture(false);
    await rejectsWith(app.call({ ...app.account, guardianEmail: 'guardian@example.com' }), 'failed-precondition');
    assert.equal(app.latestMail(), undefined);
    assert.equal((await app.call(app.account)).recoveryQuestion, 'food');
});

test('registration policy blocks new students without affecting teacher-only pauses',async()=>{
 const f=fixture();
 f.docs.set('learningSettings/registration',{student:false,teacher:true});
 await assert.rejects(f.call(f.account),/registration is temporarily paused/);
 assert(![...f.docs.keys()].some(key=>key.startsWith('users/')));
 f.docs.set('learningSettings/registration',{student:true,teacher:false});
 await f.call(f.account);
 assert([...f.docs.keys()].some(key=>key.startsWith('users/')));
});
test('only an active student with a usable saved question can open the answer step', async () => {
    const app = fixture();
    await app.call(app.account);
    const prompt = { action: 'question-prompt', username: app.account.username };
    const [path, account] = [...app.docs].find(([key]) => key.startsWith('studentAccessAccounts/'));
    const profilePath = 'users/' + account.uid;
    const profile = app.docs.get(profilePath);
    const blocked = () => rejectsWith(app.call(prompt), 'permission-denied');
    for (const change of [{status:'inactive'}, {username:'another_student'}, {answerHash:''},
        {answerSalt:''}, {recoveryQuestion:'unknown'}]) {
        app.docs.set(path, {...account, ...change});
        await blocked();
    }
    app.docs.set(path, account);
    for (const change of [{role:'teacher'}, {status:'inactive'}]) {
        app.docs.set(profilePath, {...profile, ...change});
        await blocked();
    }
    app.docs.delete(profilePath);
    await blocked();
    app.docs.set(profilePath, profile);
    assert.deepEqual(await app.call(prompt), {question:'food'});
    app.docs.delete(path);
    await blocked();
    const guardian = fixture();
    await guardian.call({...guardian.account, guardianEmail:'guardian@example.com'});
    await rejectsWith(guardian.call(prompt), 'permission-denied');
});
