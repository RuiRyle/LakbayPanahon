'use strict';

const { scrypt, randomBytes, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { HttpsError } = require('firebase-functions/v2/https');

const derive = promisify(scrypt);
const questions = new Set(['mother', 'pet', 'food']);
const normalize = value => typeof value === 'string' && value.length <= 180
    ? value.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ') : '';

async function recoveryCredentials(data, mailEnabled) {
    const guardianEmail = typeof data.guardianEmail === 'string' ? data.guardianEmail.trim().toLowerCase() : '';
    if (guardianEmail) {
        if (guardianEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardianEmail)) {
            throw new HttpsError('invalid-argument', 'Check your parent or guardian’s email address.');
        }
        if (!mailEnabled) throw new HttpsError('failed-precondition', 'Email recovery is unavailable. Try again later or leave the email blank and choose a recovery question.');
        return { guardianEmail, guardianVerified: false };
    }
    const answer = normalize(data.answer);
    if (!questions.has(data.question) || !answer) {
        throw new HttpsError('invalid-argument', 'Choose a recovery question and enter an answer.');
    }
    const answerSalt = randomBytes(16).toString('hex');
    return {
        recoveryQuestion: data.question,
        answerSalt,
        answerHash: (await derive(answer, answerSalt, 64)).toString('hex')
    };
}

async function matchesAnswer(account, data) {
    const stored = /^[a-f0-9]{128}$/.test(account?.answerHash || '') ? account.answerHash : '0'.repeat(128);
    const actual = await derive(normalize(data.code), account?.answerSalt || 'missing-recovery-phrase', 64);
    return timingSafeEqual(actual, Buffer.from(stored, 'hex')) && data.question === account?.recoveryQuestion;
}

function queueGuardianMail(db, tx, { email, username, code, mode, expires }) {
    const link = new URL('https://lakbaypanahon.web.app/pages/student-access.html');
    link.searchParams.set('mode', mode);
    link.hash = new URLSearchParams({ username, code }).toString();
    const confirm = mode === 'guardian-confirm';
    const ref = db.collection('studentGuardianMail').doc();
    tx.create(ref, {
        to: [email],
        message: {
            subject: confirm ? 'Confirm a LakbayPanahon recovery email' : 'Reset a LakbayPanahon student password',
            text: (confirm ? 'Confirm that you want to help recover this student account.' : 'Use this link to choose a new student password.') +
                '\n\n' + link.href + '\n\nThis link expires in 30 minutes. If you did not request this, ignore this email.'
        },
        expiresAt: new Date(expires)
    });
    return ref;
}

function hasRecoveryQuestion(account) {
    return questions.has(account?.recoveryQuestion) &&
        /^[a-f0-9]{128}$/.test(account.answerHash || '') &&
        /^[a-f0-9]{32}$/.test(account.answerSalt || '');
}

module.exports = { recoveryCredentials, matchesAnswer, queueGuardianMail, hasRecoveryQuestion };
