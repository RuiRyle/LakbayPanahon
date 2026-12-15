const test = require('node:test');
const assert = require('node:assert/strict');
const {duringService} = require('../functions/maintenance');

class CallableError extends Error {
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}

test('maintenance is evaluated on every request, including existing sessions', async () => {
    let setting;
    let calls = 0;
    const profiles = {
        teacher: {role:'teacher', status:'active'},
        student: {role:'student', status:'active'},
        admin: {role:'admin', status:'active'},
        disabled: {role:'admin', status:'inactive'}
    };
    const db = {
        doc(path) {
            assert.equal(path, 'learningSettings/maintenance');
            return {get: async () => ({data: () => setting})};
        },
        collection(name) {
            assert.equal(name, 'users');
            return {doc: uid => ({get: async () => ({data: () => profiles[uid]})})};
        }
    };
    const handler = duringService(db, CallableError, request => {
        calls++;
        return request.data;
    });
    const student = {auth:{uid:'student'}, data:'lesson'};
    assert.equal(await handler(student), 'lesson');
    setting = {enabled:true};
    for (const uid of ['student','teacher','disabled','unknown',null]) {
        await assert.rejects(handler(uid ? {auth:{uid}} : {}), {code:'unavailable'});
    }
    assert.equal(calls, 1);
    await handler({auth:{uid:'admin'}});
    setting = {enabled:false};
    assert.equal(await handler(student), 'lesson');
    assert.equal(calls, 3);
    setting = {enabled:true, delaySeconds:60, updatedAt:{toMillis:()=>Date.now()}};
    assert.equal(await handler(student), 'lesson');
    setting.updatedAt = {toMillis:()=>Date.now()-60000};
    await assert.rejects(handler(student), {code:'unavailable'});
    assert.equal(calls, 4);
});
