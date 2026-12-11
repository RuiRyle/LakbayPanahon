const {queueTeacherApprovalEmail} = require('./teacher-approval-email');

function teacherApprovalMailjet({db, auth, HttpsError, apiKey, secretKey, sender, fetchMail = fetch}) {
    return async request => {
        const actorId = request.auth?.uid;
        if (!actorId) throw new HttpsError('unauthenticated', 'Sign in as an administrator.');
        const {uid, reviewId} = request.data ?? {};
        const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
        if (!validId(uid) || !validId(reviewId)) throw new HttpsError('invalid-argument', 'A saved approval is required.');
        const [actor, review, profile] = await Promise.all([
            db.collection('users').doc(actorId).get(),
            db.collection('teacherApplicationReviews').doc(reviewId).get(),
            db.collection('users').doc(uid).get()
        ]);
        const decision = review.data(), teacher = profile.data();
        if (actor.data()?.role !== 'admin' || actor.data()?.status !== 'active' ||
            decision?.actorId !== actorId || decision.userId !== uid || decision.decision !== 'approved' ||
            teacher?.teacherVerificationReviewId !== reviewId || teacher.status !== 'active') {
            throw new HttpsError('permission-denied', 'A current approval is required.');
        }
        await queueTeacherApprovalEmail({db, auth, uid, after: teacher});
        const account = await auth.getUser(uid);
        if (!account.emailVerified || account.disabled) return {status: 'unavailable'};
        const mail = db.collection('teacherApprovalMail').doc(reviewId);
        const claim = await db.runTransaction(async tx => {
            const entry = (await tx.get(mail)).data();
            if (!entry || entry.to?.length !== 1 || entry.to[0] !== account.email) return {status: 'unavailable'};
            if (entry.deliveryStatus) return {status: entry.deliveryStatus};
            tx.update(mail, {deliveryStatus: 'sending'});
            return {entry};
        });
        if (!claim.entry) return claim;
        const {to, message} = claim.entry;
        let status = 'unconfirmed';
        try {
            const response = await fetchMail('https://api.mailjet.com/v3.1/send', {
                method: 'POST',
                headers: {
                    Authorization: 'Basic ' + Buffer.from(apiKey + ':' + secretKey).toString('base64'),
                    'Content-Type': 'application/json'
                },
                signal: AbortSignal.timeout(10000),
                body: JSON.stringify({Messages: [{
                    From: {Email: sender, Name: 'LakbayPanahon'},
                    To: to.map(Email => ({Email})),
                    Subject: message.subject,
                    TextPart: message.text,
                    HTMLPart: message.html,
                    CustomID: reviewId
                }]})
            });
            if (response.ok && (await response.json()).Messages?.[0]?.Status === 'success') status = 'sent';
            else if (response.status >= 400 && response.status < 500) status = 'rejected';
        } catch {
            // Mailjet may have accepted the email before the response was lost.
        }
        await mail.update({deliveryStatus: status});
        return {status};
    };
}

module.exports = {teacherApprovalMailjet};
