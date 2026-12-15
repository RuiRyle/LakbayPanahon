const {mailjetDelivery} = require('./mailjet-delivery');

const site = 'https://lakbaypanahon.web.app';
const registration = site + '/pages/teacher-application.html';

function teacherVerificationMail({db, auth, HttpsError, ...mailOptions}) {
    const send = mailjetDelivery(mailOptions);
    return async request => {
        const uid = request.auth?.uid;
        if (!uid) throw new HttpsError('unauthenticated', 'Sign in to verify your email.');
        const account = await auth.getUser(uid);
        if (account.disabled || !account.email || account.emailVerified) {
            throw new HttpsError('failed-precondition', 'Check your email confirmation status.');
        }
        const limit = db.collection('teacherVerificationLimits').doc(uid);
        const now = Date.now();
        await db.runTransaction(async tx => {
            const profile = (await tx.get(db.collection('users').doc(uid))).data();
            if (profile?.role !== 'teacher' || !['pending', 'active'].includes(profile.status) ||
                profile.email?.toLowerCase() !== account.email.toLowerCase()) {
                throw new HttpsError('permission-denied', 'A matching teacher account is required.');
            }
            const recent = ((await tx.get(limit)).data()?.attempts || []).filter(time => now - time < 3600000);
            if (recent.length >= 5 || recent.some(time => now - time < 60000)) {
                throw new HttpsError('resource-exhausted', 'Please wait before requesting another email.');
            }
            tx.set(limit, {attempts: [...recent, now]});
        });

        const generated = new URL(await auth.generateEmailVerificationLink(account.email, {url: registration}));
        const code = generated.searchParams.get('oobCode');
        if (!code || generated.searchParams.get('mode') !== 'verifyEmail') {
            throw new HttpsError('internal', 'Could not create the confirmation link.');
        }
        const link = new URL('/pages/auth-action.html', site);
        link.search = new URLSearchParams({mode: 'verifyEmail', oobCode: code, continueUrl: registration});
        const subject = 'Verify your email for LakbayPanahon';
        const instructions = 'Open the link and select Verify Email. Then return to your teacher registration tab to complete Step 3.';
        const status = await send({
            to: [account.email],
            message: {
                subject,
                text: subject + '\n\n' + instructions + '\n\n' + link.href,
                html: `<div style="max-width:520px;padding:28px;background:#11283d;color:#fff3d7;font:16px/1.6 Arial,sans-serif">
                    <strong style="color:#efcb84">LakbayPanahon · Teacher Application</strong>
                    <h1 style="font: bold 28px Georgia,serif">Verify your email</h1>
                    <p>${instructions}</p>
                    <a href="${link.href.replaceAll('&', '&amp;')}" style="display:inline-block;background:#efcb84;color:#11283d;font-weight:bold;padding:12px 22px;border-radius:8px">Open verification page</a>
                </div>`
            }
        }, 'teacher-verification-' + uid + '-' + now);
        if (status !== 'sent') throw new HttpsError('unavailable', 'Check your inbox before requesting another link.');
        return {status};
    };
}

module.exports = {teacherVerificationMail};
