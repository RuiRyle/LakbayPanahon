'use strict';

const { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { HttpsError } = require('firebase-functions/v2/https');
const { recoveryCredentials, matchesAnswer, queueGuardianMail, hasRecoveryQuestion } = require('./student-self-recovery');
const { classroomTeacherName } = require('./approved-teacher-name');

const deriveKey = promisify(scrypt);
const digest = value => createHash('sha256').update(value).digest('hex');
const formatCode = hex => hex.toUpperCase().match(/.{6}/g).join('-');
const newCode = () => formatCode(randomBytes(12).toString('hex'));
const normalizeCode = value => typeof value === 'string' && value.length <= 40 ? value.replace(/[\s-]/g, '').toUpperCase() : '';
const validPathId = value => typeof value === 'string' && /^[\w-]{1,128}$/.test(value);
const unavailable = () => new HttpsError('permission-denied', 'Check the details you entered and try again.');
const noClass = () => new HttpsError('permission-denied', 'Choose an active classroom you manage.');
const checkPassword = value => typeof value === 'string' && value.length > 0 && value.length <= 600;
const codeHash = code => digest(normalizeCode(code));
const windowMs = 15 * 60 * 1000;
const resetClaimMs = 2 * 60 * 1000;
const recoveryReceiptMs = 15 * 60 * 1000;
const resetCodeLifetimeMs = 30 * 60_000;
const resetInProgress = () => new HttpsError('failed-precondition', 'A password reset is in progress. Wait a moment and try again.');
const usernamePattern = /^[A-Za-z][A-Za-z0-9_-]{2,19}$/;
const legacyIdPattern = /^LP[A-F0-9]{12}$/;
const requestIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

function signInUsername(value) {
    const name = typeof value === 'string' ? value.trim() : '';
    return usernamePattern.test(name) && !legacyIdPattern.test(normalizeCode(name)) ? name : '';
}

// Keep one reservation and one recovery limit across capitalization variants.
function normalizedUsername(value) {
    return signInUsername(value).toLowerCase();
}

function passphraseFor(value) {
    if (!checkPassword(value) || Array.from(value.trim()).length < 8) {
        throw new HttpsError('invalid-argument', 'Use at least 8 characters. A phrase made of several words is easier to remember.');
    }
    return value;
}

function studentAccessHandler({ db, auth, timestamp, now = Date.now, guardianMail = false, sendGuardianMail, clientAddress = request => request.ip }) {
    async function deliverGuardianMail(mail, account) {
        if (!mail || !sendGuardianMail) return;
        try {
            const entry = (await mail.get()).data();
            if (!entry) return;
            const expires = typeof entry.expiresAt?.toMillis === 'function' ? entry.expiresAt.toMillis() : Number(entry.expiresAt);
            const status = expires > now() ? await sendGuardianMail(entry, mail.id) : 'rejected';
            if (status === 'rejected') {
                await db.runTransaction(async tx => {
                    const record = (await tx.get(account)).data();
                    if (!record) return;
                    // Clear only the rejected link. A newer request or a completed reset takes precedence.
                    if (record.guardianVerificationExpires === expires && !record.guardianVerified) {
                        tx.update(account, {guardianVerificationHash: null, guardianVerificationExpires: null});
                    } else if (record.guardianResetExpires === expires && !hasResetClaim(record)) {
                        tx.update(account, {guardianResetHash: null, guardianResetExpires: null});
                    }
                });
            }
            await mail.delete();
            if (status !== 'sent') console.warn('Guardian recovery email delivery was not confirmed.');
        } catch {
            console.warn('Guardian recovery email processing did not complete.');
        }
    }
    const ref = (collection, id) => db.collection(collection).doc(id);
    const accountRef = id => ref('studentAccessAccounts', id);
    const usernameRef = username => ref('studentAccessUsernames', digest('student-username:' + username));

    async function lookupStudent(value) {
        const username = normalizedUsername(value);
        if (!username) return null;
        const id = (await usernameRef(username).get()).data()?.studentId;
        return /^LP-[A-F0-9]{12}$/.test(id || '') ? id : null;
    }

    async function limit(action, key, max) {
        const bucket = ref('studentAccessLimits', digest(action + ':' + key));
        await db.runTransaction(async tx => {
            const old = (await tx.get(bucket)).data();
            const time = now();
            const active = old?.until > time;
            const count = active ? old.count : 0;
            if (count >= max) throw new HttpsError('resource-exhausted', 'Too many attempts. Wait 15 minutes before trying again.');
            tx.set(bucket, { count: count + 1, until: active ? old.until : time + windowMs, expiresAt: new Date(time + 2 * windowMs) });
        });
    }

    async function teacher(request) {
        const token = request.rawRequest?.headers?.authorization?.match(/^Bearer (.+)$/i)?.[1];
        if (!request.auth?.uid || !token) throw noClass();
        const identity = await auth.verifyIdToken(token, true).catch(() => null);
        if (!identity?.email_verified || identity.uid !== request.auth.uid) throw noClass();
        return identity;
    }

    async function activeClass(tx, classId, teacherId) {
        const classroom = (await tx.get(ref('classes', classId))).data();
        return classroom?.status === 'active' && classroom.teacherId === teacherId ? classroom : null;
    }

    async function approvedTeacher(tx, uid, email) {
        const [profile, application] = await Promise.all([
            tx.get(ref('users', uid)),
            tx.get(ref('teacherApplications', uid))
        ]);
        const owner = profile.data(), approval = application.data();
        return owner?.role === 'teacher' && owner.status === 'active' &&
            approval?.status === 'approved' && approval.emailVerified === true &&
            (email === undefined || approval.email === email) &&
            approval.revision === owner.teacherVerifiedRevision && approval.revision > 0;
    }

    async function teacherClass(tx, classId, identity) {
        if (!validPathId(classId)) throw noClass();
        const [classroom, approved] = await Promise.all([
            activeClass(tx, classId, identity.uid), approvedTeacher(tx, identity.uid, identity.email)
        ]);
        if (!classroom || !approved) throw noClass();
        return classroom;
    }

    const hasResetClaim = account => account?.resetClaimUntil > now();
    const usesSelfRecovery = account => Boolean(account?.recoveryQuestion || account?.guardianEmail);
    const activeStudent = profile => profile?.role === 'student' && profile.status === 'active';
    const classMember = (member, uid, classId) => member?.status === 'active' && member.userId === uid && member.classId === classId;

    async function reissue(data, identity, studentId) {
        await limit('reissue', identity.uid, 25);
        const code = newCode();
        return db.runTransaction(async tx => {
            await teacherClass(tx, data.classId, identity);
            const target = accountRef(studentId);
            const record = (await tx.get(target)).data();
            if (record?.status !== 'active' || !record.username || usesSelfRecovery(record)) throw unavailable();
            if (hasResetClaim(record)) throw resetInProgress();
            const [member, profile] = await Promise.all([
                tx.get(ref('classMembers', record.uid + '_' + data.classId)), tx.get(ref('users', record.uid))
            ]);
            if (!classMember(member.data(), record.uid, data.classId) || !activeStudent(profile.data())) throw unavailable();
            const fields = { codeHash: codeHash(code), codeExpires: now() + resetCodeLifetimeMs };
            tx.update(target, { ...fields, classId: data.classId, teacherId: identity.uid });
            return { username: record.username, code, kind: 'reset', expiresAt: fields.codeExpires };
        });
    }

    async function verifyPassphrase(record, passphrase) {
        const stored = /^[a-f0-9]{128}$/.test(record?.hash || '') ? record.hash : '0'.repeat(128);
        const derived = await deriveKey(passphrase, record?.salt || 'invalid-student-id', 64);
        if (!timingSafeEqual(derived, Buffer.from(stored, 'hex')) || record?.status !== 'active') throw unavailable();
    }

    async function signIn(record, studentId, passphrase) {
        await verifyPassphrase(record, passphrase);
        const [fresh, profile] = await Promise.all([accountRef(studentId).get(), ref('users', record.uid).get()]);
        if (fresh.data()?.hash !== record.hash || !activeStudent(profile.data())) throw unavailable();
        if (hasResetClaim(fresh.data())) throw resetInProgress();
        return { token: await auth.createCustomToken(record.uid) };
    }

    async function reserveGuardianMail(tx, email) {
        const bucket = ref('studentAccessLimits', digest('guardian-recipient:' + email));
        const current = (await tx.get(bucket)).data();
        const time = now();
        const active = current?.until > time;
        const count = active ? current.count : 0;
        if (count >= 4) return false;
        const until = active ? current.until : time + 60 * 60_000;
        tx.set(bucket, { count: count + 1, until, expiresAt: new Date(until) });
        return true;
    }

    async function register(request, address) {
        if (request.auth) throw new HttpsError('failed-precondition', 'Log out before creating a student account.');
        const data = request.data;
        const username = signInUsername(data.username);
        const passphrase = passphraseFor(data.passphrase);
        if (!username || typeof data.registrationKey !== 'string' || !requestIdPattern.test(data.registrationKey)) {
            throw new HttpsError('invalid-argument', 'Use 3 to 20 letters, numbers, hyphens or underscores. Start with a letter.');
        }
        const names = {};
        for (const field of ['firstName', 'middleName', 'lastName']) {
            const value = typeof data[field] === 'string' ? data[field].trim() : '';
            if ((!value && field !== 'middleName') || value.length > 80 || /[\p{C}]/u.test(value)) {
                throw new HttpsError('invalid-argument', 'Check your first, middle and last names.');
            }
            names[field] = value;
        }
        if (data.nameSuffix !== undefined && data.nameSuffix !== '') {
            if (!['Jr.', 'Sr.', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'].includes(data.nameSuffix)) {
                throw new HttpsError('invalid-argument', 'Select a listed suffix or choose None.');
            }
            names.nameSuffix = data.nameSuffix;
        }
        await limit('student-registration', address, 60);
        const registrationHash = digest('student-registration:' + data.registrationKey);
        const studentId = 'LP-' + registrationHash.slice(0, 12).toUpperCase();
        const target = accountRef(studentId);
        const entry = usernameRef(normalizedUsername(username));
        const resume = async account => {
            if (account.username !== username || account.registrationHash !== registrationHash) throw unavailable();
            await verifyPassphrase(account, passphrase);
            return { username, guardianPending: Boolean(account.guardianEmail && !account.guardianVerified),
                ...(account.recoveryQuestion ? { recoveryQuestion: account.recoveryQuestion } : {}) };
        };
        const existing = (await target.get()).data();
        if (existing) return resume(existing);
        const recovery = await recoveryCredentials(data, guardianMail);
        const uid = 'lp_student_' + randomBytes(18).toString('hex');
        const salt = randomBytes(16).toString('hex');
        const hash = (await deriveKey(passphrase, salt, 64)).toString('hex');
        const result = await db.runTransaction(async tx => {
            const [account, reserved] = await Promise.all([tx.get(target), tx.get(entry)]);
            if (account.exists) return {previous: account.data()};
            const registration = (await tx.get(ref('learningSettings','registration'))).data();
            if (registration?.student === false) throw new HttpsError('failed-precondition',registration.message || 'Student registration is temporarily paused.');
            if (reserved.exists) throw new HttpsError('already-exists', 'That username is taken. Try another one.');
            const code = recovery.guardianEmail ? newCode() : null;
            const expires = now() + resetCodeLifetimeMs;
            if (code && !await reserveGuardianMail(tx, recovery.guardianEmail)) {
                throw new HttpsError('resource-exhausted', 'Too many email requests. Try again in an hour.');
            }
            tx.create(ref('users', uid), { ...names, role: 'student', status: 'active', studentId, username, createdAt: timestamp() });
            tx.create(target, { ...recovery, uid, username, status: 'active', salt, hash, registrationHash,
                createdAt: timestamp(),
                ...(code ? { guardianVerificationHash: codeHash(code), guardianVerificationExpires: expires,
                    guardianMailSentAt: now() } : {}) });
            tx.create(entry, { studentId });
            return {mail: code ? queueGuardianMail(db, tx, { email: recovery.guardianEmail, username, code, mode: 'guardian-confirm', expires }) : null};
        });
        await deliverGuardianMail(result.mail, target);
        return result.previous ? resume(result.previous) : { username, guardianPending: Boolean(recovery.guardianEmail),
            ...(recovery.recoveryQuestion ? { recoveryQuestion: recovery.recoveryQuestion } : {}) };
    }

    async function guardianAction(action, data, studentId, expectedEmail) {
        const confirm = action === 'guardian-confirm';
        if (!studentId || (!guardianMail && !confirm)) {
            if (confirm) throw unavailable();
            return {};
        }
        const target = accountRef(studentId);
        const mail = await db.runTransaction(async tx => {
            const record = (await tx.get(target)).data();
            const profile = record?.uid ? (await tx.get(ref('users', record.uid))).data() : null;
            if (!activeStudent(profile) || record.status !== 'active' || !record.guardianEmail ||
                (expectedEmail && record.guardianEmail !== expectedEmail)) {
                if (confirm) throw unavailable();
                return;
            }
            if (confirm) {
                if (!(record.guardianVerificationExpires > now()) || record.guardianVerificationHash !== codeHash(data.code)) throw unavailable();
                tx.update(target, { guardianVerified: true, guardianVerificationHash: null, guardianVerificationExpires: null, guardianMailSentAt: null });
                return;
            }
            const outstandingLink = record.guardianVerified ? record.guardianResetExpires : record.guardianVerificationExpires;
            if (hasResetClaim(record) || outstandingLink > now() || record.guardianMailSentAt > now() - 60_000) return;
            if (!await reserveGuardianMail(tx, record.guardianEmail)) return;
            const code = newCode();
            const expires = now() + resetCodeLifetimeMs;
            const fields = record.guardianVerified
                ? { guardianResetHash: codeHash(code), guardianResetExpires: expires }
                : { guardianVerificationHash: codeHash(code), guardianVerificationExpires: expires };
            tx.update(target, { ...fields, guardianMailSentAt: now() });
            return queueGuardianMail(db, tx, { email: record.guardianEmail, username: record.username, code,
                mode: record.guardianVerified ? 'guardian-reset' : 'guardian-confirm', expires });
        });
        await deliverGuardianMail(mail, target);
        return {};
    }

    async function rotateRecovery(request, data, studentId) {
        const token = request.rawRequest?.headers?.authorization?.match(/^Bearer (.+)$/i)?.[1];
        if (!request.auth?.uid || !token || !checkPassword(data.passphrase)) throw unavailable();
        const identity = await auth.verifyIdToken(token, true).catch(() => null);
        if (identity?.uid !== request.auth.uid) throw unavailable();
        const requestId = data.recoveryRequestId;
        if (requestId !== undefined && (typeof requestId !== 'string' || !requestIdPattern.test(requestId))) {
            throw new HttpsError('invalid-argument', 'Reload Account settings and try again.');
        }
        await limit('rotate-recovery', identity.uid, 12);
        const target = accountRef(studentId);
        const record = (await target.get()).data();
        if (record?.uid !== identity.uid || usesSelfRecovery(record)) throw unavailable();
        await verifyPassphrase(record, data.passphrase);
        const proof = requestId ? digest(JSON.stringify(['rotate-recovery', studentId, requestId])) : null;
        const nonce = randomBytes(16).toString('hex');
        const keyForRotation = salt => formatCode(createHmac('sha256', Buffer.from(record.hash, 'hex'))
            .update(JSON.stringify(['student-backup-key', requestId, salt])).digest('hex').slice(0, 24));
        const recoveryCode = await db.runTransaction(async tx => {
            const [current, profile] = await Promise.all([tx.get(target), tx.get(ref('users', identity.uid))]);
            const account = current.data();
            if (account?.uid !== identity.uid || account.status !== 'active' || account.hash !== record.hash ||
                !activeStudent(profile.data()) || profile.data().studentId !== studentId) throw unavailable();
            if (hasResetClaim(account)) throw resetInProgress();
            const time = now();
            const receipts = (account.rotationReceipts || []).filter(receipt => receipt.until > time);
            const receipt = proof && receipts.find(entry => entry.proof === proof);
            if (receipt) {
                if (receipt.nonce) {
                    const key = keyForRotation(receipt.nonce);
                    if (account.recoveryHash === codeHash(key)) return key;
                }
                throw new HttpsError('failed-precondition', 'A newer backup key replaced this one. Start a new request if you still need a key.');
            }
            if (account.recoveryHash !== record.recoveryHash) throw new HttpsError('failed-precondition', 'Another backup key was just created. Check it before making a new one.');
            const key = proof ? keyForRotation(nonce) : newCode();
            tx.update(target, {
                recoveryHash: codeHash(key), recoveryReceipt: null,
                rotationReceipts: proof ? [...receipts, { proof, nonce, until: time + recoveryReceiptMs }] : receipts
            });
            return key;
        });
        return { studentId, recoveryCode };
    }

    async function authorizeRedemption(tx, action, account) {
        if (action === 'reset') {
            const [classroom, approved] = await Promise.all([
                activeClass(tx, account.classId, account.teacherId), approvedTeacher(tx, account.teacherId)
            ]);
            if (!classroom || !approved) throw unavailable();
        }
        const profile = (await tx.get(ref('users', account.uid))).data();
        if (!activeStudent(profile)) throw unavailable();
        if (action === 'reset') {
            const member = (await tx.get(ref('classMembers', account.uid + '_' + account.classId))).data();
            if (!classMember(member, account.uid, account.classId)) throw unavailable();
        }
    }

    async function redeem(action, data, studentId, record, passphrase) {
        const code = normalizeCode(data.code), presentedHash = digest(code);
        const ticket = typeof data.ticket === 'string' && /^[a-f0-9]{64}$/.test(data.ticket) ? data.ticket : '';
        if (action === 'question' && data.ticket && !ticket) throw unavailable();
        const ticketHash = ticket ? digest(ticket) : '';
        const answerMatches = action === 'question' && !ticket && await matchesAnswer(record, data);
        const requestId = data.recoveryRequestId;
        if (requestId !== undefined && (typeof requestId !== 'string' || !requestIdPattern.test(requestId))) {
            throw new HttpsError('invalid-argument', 'Reload the recovery page and try again.');
        }
        const selfService = action === 'question' || action === 'guardian-reset';
        const validProof = action === 'question' ? Boolean(ticketHash || answerMatches) : /^[A-F0-9]{24}$/.test(code);
        const proof = requestId && validProof
            ? digest(JSON.stringify([action, studentId, requestId, action === 'question' ? ticketHash || record.answerHash : presentedHash])) : null;
        const keyFor = hash => formatCode(createHmac('sha256', Buffer.from(hash, 'hex'))
            .update('student-recovery-key:' + proof).digest('hex').slice(0, 24));
        const matchesReceipt = account => proof && account?.recoveryReceipt?.proof === proof &&
            account.recoveryReceipt.until > now() && (selfService || account.recoveryHash === codeHash(keyFor(account.hash)));
        const contact = { username: record.username };
        const resumeReceipt = async () => {
            await verifyPassphrase(record, passphrase);
            await db.runTransaction(async tx => {
                const current = (await tx.get(accountRef(studentId))).data();
                if (current?.uid !== record.uid || current.hash !== record.hash || !matchesReceipt(current)) throw unavailable();
                if (hasResetClaim(current)) throw unavailable();
                await authorizeRedemption(tx, action, current);
            });
            const session = selfService ? {} : await signIn(record, studentId, passphrase);
            return { ...session, ...contact, ...(selfService ? {} : { recoveryCode: keyFor(record.hash) }) };
        };
        if (matchesReceipt(record)) return resumeReceipt();
        const validCode = account => {
            if (account?.status !== 'active' || !account.username) return false;
            if (action === 'question') return account.hash === record.hash && (ticket
                ? account.questionTicketHash === ticketHash && account.questionTicketUntil > now()
                : answerMatches && account.answerHash === record.answerHash);
            if (!/^[A-F0-9]{24}$/.test(code)) return false;
            if (action === 'guardian-reset') return account.guardianVerified === true &&
                account.guardianResetHash === presentedHash && account.guardianResetExpires > now();
            if (usesSelfRecovery(account)) return false;
            if (action === 'backup') return account.recoveryHash === presentedHash;
            return account.codeHash === presentedHash && account.codeExpires > now();
        };
        if (!validCode(record)) throw unavailable();
        const salt = randomBytes(16).toString('hex');
        const hash = (await deriveKey(passphrase, salt, 64)).toString('hex');
        const target = accountRef(studentId);
        const claim = randomBytes(16).toString('hex');

        async function readAuthorized(tx) {
            const current = (await tx.get(target)).data();
            if (!validCode(current) || current.uid !== record.uid) throw unavailable();
            await authorizeRedemption(tx, action, current);
            return current;
        }

        const recoveryCode = selfService ? null : (proof ? keyFor(hash) : newCode());
        const credentials = {
            status: 'active', salt, hash, codeHash: null, codeExpires: null, updatedAt: timestamp(),
            guardianResetHash: null, guardianResetExpires: null, guardianMailSentAt: null,
            questionTicketHash: null, questionTicketUntil: null,
            recoveryHash: recoveryCode ? codeHash(recoveryCode) : null,
            recoveryReceipt: proof ? { proof, until: now() + recoveryReceiptMs } : null
        };
        // Only one authorized request may revoke sessions before changing the passphrase.
        await db.runTransaction(async tx => {
            const current = await readAuthorized(tx);
            if (hasResetClaim(current)) throw resetInProgress();
            tx.update(target, { resetClaim: claim, resetClaimUntil: now() + resetClaimMs });
        });
        try {
            await auth.revokeRefreshTokens(record.uid).catch(error => {
                if (error.code !== 'auth/user-not-found') throw error;
            });
            await db.runTransaction(async tx => {
                const current = await readAuthorized(tx);
                if (current.resetClaim !== claim) throw resetInProgress();
                tx.update(target, { ...credentials, resetClaim: null, resetClaimUntil: null });
            });
        } catch (error) {
            await db.runTransaction(async tx => {
                if ((await tx.get(target)).data()?.resetClaim === claim) tx.update(target, { resetClaim: null, resetClaimUntil: null });
            }).catch(() => {});
            throw error;
        }
        const session = selfService ? {} : { token: await auth.createCustomToken(record.uid) };
        return { ...session, ...contact, ...(recoveryCode ? { recoveryCode } : {}) };
    }

    function correctedName(data) {
        const name = {};
        for (const key of ['firstName', 'middleName', 'lastName']) {
            if (data[key] !== undefined && typeof data[key] !== 'string') {
                throw new HttpsError('invalid-argument', 'Check your name and try again.');
            }
            const value = typeof data[key] === 'string' ? data[key].trim().normalize('NFC').replace(/ +/g, ' ') : '';
            if (!(key === 'middleName' && !value) &&
                (value.length > 100 || !/^\p{L}[\p{L}\p{M}]*(?:[ '’\-]\p{L}[\p{L}\p{M}]*)*$/u.test(value))) {
                throw new HttpsError('invalid-argument', 'Check your name. Use letters, spaces, hyphens or apostrophes.');
            }
            name[key] = value;
        }
        if (!['', 'Jr.', 'Sr.', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'].includes(data.nameSuffix)) {
            throw new HttpsError('invalid-argument', 'Pick a suffix or choose None.');
        }
        return {...name, nameSuffix:data.nameSuffix};
    }

    async function changeStudentName(request) {
        const {data} = request;
        const reviewing = data.action === 'review-student-name';
        if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Please sign in again.');
        const identity = reviewing ? await teacher(request) : request.auth;
        const uid = reviewing ? data.studentUid : identity?.uid;
        if (!identity || !validPathId(uid)) throw noClass();
        const direct = data.action === 'fix-name-before-joining';
        if (!reviewing && !direct && data.requestKey !== undefined &&
            (typeof data.requestKey !== 'string' || !requestIdPattern.test(data.requestKey))) {
            throw new HttpsError('invalid-argument','Please reopen the name form and try again.');
        }
        const profileRef = ref('users', uid);
        const requestRef = ref('studentNameRequests', uid);
        const alert = teacherId => ref('studentNameAlerts', teacherId).collection('items').doc(uid);
        const requestId = data.requestKey ? digest('student-name:' + uid + ':' + data.requestKey) : randomBytes(16).toString('hex');
        return db.runTransaction(async tx => {
            const profile = (await tx.get(profileRef)).data();
            if (!activeStudent(profile)) throw new HttpsError('permission-denied','This student account is unavailable.');
            const old = (await tx.get(requestRef)).data();
            const classId = data.classId;
            if (!direct && !validPathId(classId)) throw noClass();
            const stale = () => new HttpsError('failed-precondition', reviewing
                ? 'The request or class membership changed. Reload the roster to see the latest details.'
                : 'Your class or request has changed. Please reload the page.');
            const member = direct ? null : (await tx.get(ref('classMembers', uid + '_' + classId))).data();
            const currentName = [profile.firstName, profile.middleName, profile.lastName, profile.nameSuffix].filter(Boolean).join(' ');
            if (direct) {
                const join = (await tx.get(ref('classJoinRequests', uid))).data();
                const memberships = await tx.get(db.collection('classMembers').where('userId', '==', uid));
                if (memberships.docs.some(doc => doc.data().status === 'active') || join?.status === 'pending') throw stale();
            } else {
                if (!classMember(member, uid, classId) || !member.joinedAt?.isEqual) throw stale();
                const joined = member.joinedAt;
                // Older clients sent milliseconds. New clients preserve the full Firestore timestamp.
                const matches = typeof data.joinedAt === 'number'
                    ? joined.toMillis() === Math.floor(data.joinedAt)
                    : joined.seconds === data.joinedAt?.seconds && joined.nanoseconds === data.joinedAt?.nanoseconds;
                if (!matches) throw stale();
            }
            const sameEnrollment = !direct && old?.classId === classId && member.joinedAt.isEqual(old.joinedAt);
            if (reviewing) {
                await teacherClass(tx, classId, identity);
                if (!sameEnrollment || old.teacherId !== identity.uid || old.id !== data.id ||
                    !['approved','declined'].includes(data.decision)) throw stale();
                if (old.status === data.decision && old.reviewedBy === identity.uid) return old.status;
                if (old.status !== 'pending' || old.currentName !== currentName) throw stale();
                const shared = ref('classes', classId).collection('classmates').doc(uid);
                if (data.decision === 'approved') {
                    const approvedName = correctedName(old.name);
                    const appearance = (await tx.get(shared)).data();
                    tx.update(profileRef, {...approvedName, updatedAt:timestamp()});
                    if (appearance && !profile.displayName) tx.update(shared, {displayName:approvedName.firstName.slice(0,60)});
                }
                const decision = {status:data.decision, reviewedAt:timestamp(), reviewedBy:identity.uid};
                tx.update(requestRef, decision);
                tx.create(ref('studentNameHistory', old.id), {...old,...decision,studentUid:uid});
                tx.delete(alert(identity.uid));
                return decision.status;
            }
            const name = correctedName(data);
            if (sameEnrollment && old.id === requestId) {
                if (typeof data.reason !== 'string' || old.reason !== data.reason.trim() ||
                    Object.keys(name).some(key => name[key] !== old.name[key])) throw stale();
                return old.status;
            }
            if (sameEnrollment && old.status === 'pending') throw new HttpsError('already-exists', 'Your teacher already has your request.');
            if (Object.keys(name).every(key => name[key] === (profile[key] || ''))) {
                if (direct && data.previousName !== undefined && data.previousName !== currentName) return 'saved';
                throw new HttpsError('invalid-argument', 'Change the part of your name that needs fixing first.');
            }
            if (data.previousName !== undefined && data.previousName !== currentName) throw stale();
            if (direct) {
                tx.update(profileRef, {...name, updatedAt:timestamp()});
                if (old?.status === 'pending') {
                    tx.delete(alert(old.teacherId));
                    tx.delete(requestRef);
                }
                return 'saved';
            }
            const classroom = (await tx.get(ref('classes',classId))).data();
            if (classroom?.status !== 'active' || !validPathId(classroom.teacherId) ||
                !await approvedTeacher(tx,classroom.teacherId)) throw stale();
            if (data.requestKey && (await tx.get(ref('studentNameHistory',requestId))).exists) throw stale();
            const reason = typeof data.reason === 'string' ? data.reason.trim() : '';
            if (!reason || reason.length > 200) throw new HttpsError('invalid-argument','Tell your teacher what needs fixing in 200 characters or less.');
            if (old?.status === 'pending' && old.teacherId !== classroom.teacherId) tx.delete(alert(old.teacherId));
            tx.set(requestRef, {id:requestId, name, currentName, reason, classId, teacherId:classroom.teacherId,
                joinedAt:member.joinedAt, requestedAt:timestamp(), status:'pending'});
            tx.set(alert(classroom.teacherId), {classId, id:requestId});
            return 'pending';
        });
    }

    return async request => {
        const data = request.data;
        if (['request-student-name','fix-name-before-joining','review-student-name'].includes(data?.action)) {
            try {
                return await changeStudentName(request);
            } catch (error) {
                if (error instanceof HttpsError) throw error;
                console.error('Student name change failed:', error.code || 'internal');
                throw new HttpsError('unavailable', 'Please check your connection and try again.');
            }
        }
        if (data?.action === 'classroom-teacher-name') {
            const uid = request.auth?.uid;
            const { classId, code } = data;
            if (!uid || !(validPathId(classId) && code === undefined || classId === undefined && typeof code === 'string' && /^[A-Z0-9]{12}$/.test(code))) throw unavailable();
            const teacherName = await classroomTeacherName(db, uid, { classId, code }, now());
            if (teacherName === null) throw unavailable();
            return { teacherName };
        }
        if (!data || !['register', 'sign-in', 'reset', 'backup', 'rotate-recovery', 'reissue',
            'question', 'question-prompt', 'question-verify', 'guardian-request', 'guardian-request-by-email', 'guardian-confirm', 'guardian-reset'].includes(data.action)) {
            throw new HttpsError('invalid-argument', 'Choose a student account action.');
        }
        const { action } = data;
        try {
            const identity = action === 'reissue' ? await teacher(request) : null;
            const address = request.rawRequest ? clientAddress(request.rawRequest) || 'unknown' : 'unknown';
            if (!['reissue','rotate-recovery'].includes(action)) {
                await limit('student-source', address, 240);
            }
            if (action === 'register') return await register(request, address);
            if (action === 'guardian-request-by-email') {
                if (!guardianMail) return {};
                const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
                if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    throw new HttpsError('invalid-argument', 'Enter a valid email address.');
                }
                await limit('guardian-email-source', address, 30);
                await limit('guardian-email-address', email, 5);
                const accounts = await db.collection('studentAccessAccounts').where('guardianEmail', '==', email).get();
                for (const account of accounts.docs) {
                    await guardianAction('guardian-request', data, account.id, email);
                }
                return {};
            }
            if (action === 'question-verify' || (action === 'question' && !data.ticket) ||
                ['guardian-request', 'guardian-confirm'].includes(action)) {
                const bucket = action === 'question-verify' ? 'question' : action;
                await limit(bucket + '-source', address, 25);
                await limit(bucket, normalizedUsername(data.username) || 'invalid', bucket === 'question' ? 5 : 8);
            }
            if (action === 'question-prompt') {
                await limit('question-prompt', address, 60);
                const username = normalizedUsername(data.username);
                if (!username) throw new HttpsError('invalid-argument', 'Enter your student username.');
                const studentId = await lookupStudent(username);
                const account = studentId ? (await accountRef(studentId).get()).data() : null;
                if (account?.status !== 'active' || normalizedUsername(account.username) !== username || !account.uid ||
                    !hasRecoveryQuestion(account) || hasResetClaim(account) ||
                    !activeStudent((await ref('users', account.uid).get()).data())) throw unavailable();
                return { question: account.recoveryQuestion };
            }
            const studentId = await lookupStudent(data.username);
            if (['guardian-request', 'guardian-confirm'].includes(action)) return await guardianAction(action, data, studentId);
            if (action === 'reissue' || action === 'rotate-recovery') {
                if (!studentId) throw unavailable();
                return action === 'reissue' ? await reissue(data, identity, studentId) : await rotateRecovery(request, data, studentId);
            }
            const record = studentId ? (await accountRef(studentId).get()).data() : null;
            if (action === 'question-verify') {
                const matches = await matchesAnswer(record, data);
                if (!matches || !hasRecoveryQuestion(record) || record.status !== 'active' ||
                    normalizedUsername(record.username) !== normalizedUsername(data.username)) throw unavailable();
                const ticket = randomBytes(32).toString('hex');
                await db.runTransaction(async tx => {
                    const target = accountRef(studentId);
                    const current = (await tx.get(target)).data();
                    if (current?.status !== 'active' || current.hash !== record.hash ||
                        current.username !== record.username || current.uid !== record.uid ||
                        current.recoveryQuestion !== record.recoveryQuestion || current.answerSalt !== record.answerSalt ||
                        current.answerHash !== record.answerHash || hasResetClaim(current)) throw unavailable();
                    await authorizeRedemption(tx, 'question', current);
                    tx.update(target, { questionTicketHash: digest(ticket), questionTicketUntil: now() + 10 * 60_000 });
                });
                return { ticket };
            }
            if (!record?.username) {
                if (action === 'question') await matchesAnswer(null, data);
                throw unavailable();
            }
            if (action !== 'question') await limit(action, studentId, 12);
            if (action === 'sign-in') {
                if (record.username !== signInUsername(data.username) || !checkPassword(data.passphrase)) throw unavailable();
                return await signIn(record, studentId, data.passphrase);
            }
            return await redeem(action, data, studentId, record, passphraseFor(data.passphrase));
        } catch (error) {
            if (error instanceof HttpsError) throw error;
            console.error('Student access:', error.code || 'internal');
            throw new HttpsError('unavailable', 'Student access is temporarily unavailable. Try again shortly.');
        }
    };
}

module.exports = { studentAccessHandler };
