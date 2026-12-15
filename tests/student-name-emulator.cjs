// Run with the dedicated LakbayPanahon demo emulators and seeded local teacher.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');

const root = 'http://127.0.0.1:8180/v1/projects/demo-lakbay-local/databases/(default)/documents/';
const api = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:';
const endpoint = 'http://127.0.0.1:5001/demo-lakbay-local/asia-southeast1/studentClassroomAccess';
const stringValue = value => ({ stringValue: value });

function post(url, data, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(url, { method: 'POST', headers, body: JSON.stringify(data) });
}

async function request(token, data) {
    const response = await post(endpoint, { data }, token);
    return { code: response.status, ...await response.json() };
}

function document(path, method = 'GET', fields, token = 'owner') {
    return fetch(root + path, {
        method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: fields ? JSON.stringify({ fields }) : undefined
    });
}

async function seed(path, fields) {
    assert((await document(path, 'PATCH', fields)).ok, 'Could not seed ' + path);
}

async function read(path) {
    const response = await document(path);
    assert(response.ok, 'Could not read ' + path);
    return (await response.json()).fields;
}

test('student name permissions, enrollment changes, concurrent decisions and retries', async t => {
    const teacher = await (await post(api + 'signInWithPassword?key=demo', {
        email: 'teacher@lakbay.local', password: 'LakbayLocal123!', returnSecureToken: true
    })).json();
    assert(teacher.localId, 'Start the local emulators with the demo teacher');
    const account = await (await post(api + 'signUp?key=demo', {
        email: randomUUID() + '@example.test', password: randomUUID(), returnSecureToken: true
    })).json();
    const { localId: uid, idToken: token } = account;
    assert(uid && token);
    const classId = 'test-' + randomUUID();
    const user = 'users/' + uid;
    const member = 'classMembers/' + uid + '_' + classId;
    const room = 'classes/' + classId;
    const pending = 'studentNameRequests/' + uid;
    const marker = 'studentNameAlerts/' + teacher.localId + '/items/' + uid;
    const cleanup = [marker, pending, member, room, user];
    t.after(async () => {
        await Promise.all(cleanup.map(path => document(path, 'DELETE')));
        await post(api + 'delete?key=demo', { idToken: token });
    });

    // Web and Admin SDKs round fractional milliseconds differently.
    const joinedAt = Date.now() - 30000;
    const stamp = time => ({ seconds: Math.floor(time / 1000), nanoseconds: (time % 1000) * 1000000 + 456000 });
    const join = time => seed(member, {
        classId: stringValue(classId), userId: stringValue(uid), status: stringValue('active'),
        joinedAt: { timestampValue: new Date(time).toISOString().replace('Z', '456Z') }
    });
    const name = { firstName: 'María', lastName: 'Reyes', middleName: '', nameSuffix: 'III' };
    const change = {
        ...name, action: 'request-student-name', reason: 'Check spelling', classId,
        joinedAt: stamp(joinedAt), firstName: 'Maria', requestKey: randomUUID()
    };
    await seed(user, {
        role: stringValue('student'), status: stringValue('active'),
        firstName: stringValue('Maria'), lastName: stringValue('Reyes')
    });
    assert.equal((await request(token, { ...name, action: 'fix-name-before-joining' })).code, 200);
    await seed(room, { teacherId: stringValue(teacher.localId), status: stringValue('active') });
    await join(joinedAt);
    const bypass = await post(root.slice(0, -1) + ':commit', { writes: [{
        update: { name: root.split('/v1/')[1] + user, fields: { firstName: stringValue('Changed') } },
        updateMask: { fieldPaths: ['firstName'] },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    }] }, token);
    assert.equal(bypass.status, 403);
    assert.equal((await request(token, { ...change, action: 'fix-name-before-joining' })).code, 400);
    for (const bad of [
        { firstName: 'A2' }, { lastName: '-' }, { middleName: 42 }, { nameSuffix: 'Bad' },
        { reason: '   ' }, { previousName: 'Different name' }, { requestKey: [change.requestKey] }
    ]) {
        assert.equal((await request(token, { ...change, ...bad })).code, 400, JSON.stringify(bad));
    }
    const results = await Promise.all([request(token, change), request(token, change)]);
    assert(results.every(r => r.result === 'pending'));
    assert.equal((await request(token, { ...change, reason: 'Changed' })).code, 400);
    assert.equal((await request(token, { ...change, requestKey: randomUUID() })).code, 409);
    const id = (await read(pending)).id.stringValue;
    const review = {
        action: 'review-student-name', classId, studentUid: uid, id,
        joinedAt: stamp(joinedAt), decision: 'approved'
    };
    assert.equal((await request(token, review)).code, 403);
    await document(member, 'DELETE');
    assert.equal((await request(teacher.idToken, review)).code, 400);
    await join(joinedAt + 500);
    assert.equal((await request(teacher.idToken, review)).code, 400);
    assert.equal((await document(pending, 'GET', null, teacher.idToken)).status, 403);

    const next = { ...change, requestKey: randomUUID(), joinedAt: stamp(joinedAt + 500) };
    assert.equal((await request(token, next)).result, 'pending');
    const nextId = (await read(pending)).id.stringValue;
    const history = 'studentNameHistory/' + nextId;
    cleanup.push(history);
    const decide = { ...review, id: nextId, joinedAt: next.joinedAt };
    const decisions = await Promise.all([
        request(teacher.idToken, decide), request(teacher.idToken, { ...decide, decision: 'declined' })
    ]);
    assert.deepEqual(decisions.map(r => r.code).sort(), [200, 400]);
    const outcome = (await read(pending)).status.stringValue;
    assert.equal((await request(teacher.idToken, { ...decide, decision: outcome })).result, outcome);
    assert.equal((await request(token, next)).result, outcome);
    assert.equal((await document(marker)).status, 404);
    assert.equal((await read(history)).status.stringValue, outcome);
    assert.equal((await read(user)).firstName.stringValue, outcome === 'approved' ? 'Maria' : 'María');
});
