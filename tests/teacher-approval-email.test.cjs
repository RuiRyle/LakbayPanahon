const assert = require('node:assert/strict');
const { test } = require('node:test');
const { queueTeacherApprovalEmail } = require('../functions/teacher-approval-email');
const { teacherApprovalMailjet } = require('../functions/teacher-approval-mailjet');

function fixture() {
    const uid = 'test-teacher';
    const email = 'teacher@example.com';
    const profile = {role: 'teacher', status: 'active', email, teacherVerifiedRevision: 1, teacherVerificationReviewId: 'review-1'};
    const application = {status: 'approved', emailVerified: true, email, revision: 1, reviewId: 'review-1'};
    const review = {userId: uid, decision: 'approved', revision: 1};
    const account = {email, emailVerified: true, disabled: false};
    const records = new Map([
        ['users/' + uid, {...profile}],
        ['teacherApplications/' + uid, application],
        ['teacherApplicationReviews/review-1', review]
    ]);
    const db = {
        collection: name => ({doc: id => {
            const key = name + '/' + id;
            return {key, get: async () => ({exists: records.has(key), data: () => records.get(key)}),
                update: async values => Object.assign(records.get(key), values)};
        }}),
        runTransaction: async work => {
            const creates = new Map();
            const result = await work({
                get: ref => ref.get(),
                update: (ref, values) => ref.update(values),
                create({key}, value) {
                    assert.ok(!records.has(key), 'Queue entries cannot be overwritten');
                    creates.set(key, value);
                }
            });
            for (const [key, value] of creates) records.set(key, value);
            return result;
        }
    };
    const queue = (before = {...profile, status: 'pending'}, after = profile) =>
        queueTeacherApprovalEmail({db, auth: {getUser: async () => account}, uid, before, after});
    return {queue, db, records, profile, account, application, review, uid, email};
}

test('Mailjet sends only for the approving admin and never sends a saved approval twice', async () => {
    const f = fixture();
    f.review.actorId = 'admin-1';
    f.records.set('users/admin-1', {role: 'admin', status: 'active'});
    let sends = 0;
    const send = teacherApprovalMailjet({
        db: f.db, auth: {getUser: async () => f.account}, HttpsError: class extends Error {
            constructor(code, message) { super(message); this.code = code; }
        }, apiKey: 'fixture', secretKey: 'fixture', sender: 'sender@example.com',
        fetchMail: async (_url, options) => {
            sends++;
            const message = JSON.parse(options.body).Messages[0];
            assert.deepEqual(message.From, {Name: 'LakbayPanahon', Email: 'sender@example.com'});
            assert.deepEqual(message.To, [{Email: f.email}]);
            return {ok: true, json: async () => ({Messages: [{Status: 'success'}]})};
        }
    });
    const data = {uid: f.uid, reviewId: 'review-1'};
    await assert.rejects(send({auth: {uid: f.uid}, data}), {code: 'permission-denied'});
    assert.deepEqual(await send({auth: {uid: 'admin-1'}, data}), {status: 'sent'});
    assert.deepEqual(await send({auth: {uid: 'admin-1'}, data}), {status: 'sent'});
    assert.equal(sends, 1);
});

test('queues one email per approval, including retries after delivery cleanup', async () => {
    const f = fixture();
    await f.queue();
    const mail = f.records.get('teacherApprovalMail/review-1');
    assert.deepEqual(mail.to, [f.email]);
    assert.match(mail.message.text, /https:\/\/lakbaypanahon\.web\.app\/pages\/login\.html/);
    assert.equal(mail.message.subject, 'Your LakbayPanahon teacher account is ready');
    for (const body of [mail.message.text, mail.message.html]) {
        assert.match(body, /Your teacher application has been approved/);
        assert.match(body, /Sign in with the email address you used to apply/);
        assert.match(body, /Your Lakbay Panahon Team/);
    }
    assert.match(mail.message.html, /href="https:\/\/lakbaypanahon\.web\.app\/pages\/login\.html"/);
    await f.queue();
    assert.equal(f.records.get('teacherApprovalMail/review-1'), mail);
    f.records.delete('teacherApprovalMail/review-1');
    await f.queue();
    assert.equal(f.records.has('teacherApprovalMail/review-1'), false);
});

test('ignores profile edits, pending teachers and non-teachers', async () => {
    const f = fixture();
    await f.queue(f.profile, {...f.profile, firstName: 'Changed'});
    await f.queue(undefined, {...f.profile, status: 'pending'});
    await f.queue(undefined, {...f.profile, role: 'student'});
    assert.equal(f.records.has('teacherApprovalMail/review-1'), false);
});

test('rechecks approval and the verified email before queuing', async () => {
    for (const invalidate of [
        f => { f.account.emailVerified = false; },
        f => { f.account.email = 'changed@example.com'; },
        f => { f.application.status = 'needs_changes'; },
        f => { f.application.revision = 2; },
        f => { f.review.userId = 'another-teacher'; },
        f => { f.records.get('users/' + f.uid).status = 'inactive'; }
    ]) {
        const f = fixture();
        invalidate(f);
        await f.queue();
        assert.equal(f.records.has('teacherApprovalMail/review-1'), false);
    }
});
