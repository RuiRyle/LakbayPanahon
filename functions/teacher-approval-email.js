const mailCollection = 'teacherApprovalMail';
const receiptCollection = 'teacherApprovalEmailReceipts';
const loginUrl = 'https://lakbaypanahon.web.app/pages/login.html';
const approvalNotice = 'Your teacher application has been approved, and your LakbayPanahon account is ready to use.';
const nextSteps = 'Sign in with the email address you used to apply. From your teacher dashboard, you can create your Grade 5 class, invite students, and assign learning missions.';
const closing = 'Thank you for bringing Philippine history to your classroom.';
const signature = 'Your Lakbay Panahon Team';

function qualifies(profile) {
    return profile?.role === 'teacher'
        && profile.status === 'active'
        && Number.isInteger(profile.teacherVerifiedRevision)
        && profile.teacherVerifiedRevision > 0
        && typeof profile.teacherVerificationReviewId === 'string'
        && profile.teacherVerificationReviewId.length > 0;
}

async function queueTeacherApprovalEmail({db, auth, uid, before, after}) {
    if (!qualifies(after) || (
        qualifies(before)
        && before.teacherVerifiedRevision === after.teacherVerifiedRevision
        && before.teacherVerificationReviewId === after.teacherVerificationReviewId
    )) return;

    const account = await auth.getUser(uid).catch(error => {
        if (error.code === 'auth/user-not-found') return null;
        throw error;
    });
    if (!account?.emailVerified || account.disabled || !account.email) return;

    const reviewId = after.teacherVerificationReviewId;
    const receiptRef = db.collection(receiptCollection).doc(reviewId);
    const mailRef = db.collection(mailCollection).doc(reviewId);

    await db.runTransaction(async transaction => {
        const [profile, application, review, receipt] = await Promise.all([
            transaction.get(db.collection('users').doc(uid)),
            transaction.get(db.collection('teacherApplications').doc(uid)),
            transaction.get(db.collection('teacherApplicationReviews').doc(reviewId)),
            transaction.get(receiptRef)
        ]);
        if (receipt.exists) return;

        const current = profile.data();
        const approved = application.data();
        const decision = review.data();
        if (!qualifies(current)
            || current.teacherVerificationReviewId !== reviewId
            || current.teacherVerifiedRevision !== after.teacherVerifiedRevision
            || current.email !== account.email
            || approved?.status !== 'approved'
            || approved.emailVerified !== true
            || approved.email !== account.email
            || approved.revision !== current.teacherVerifiedRevision
            || approved.reviewId !== reviewId
            || decision?.userId !== uid
            || decision.decision !== 'approved'
            || decision.revision !== approved.revision) return;

        transaction.create(mailRef, {
            to: [account.email],
            message: {
                subject: 'Your LakbayPanahon teacher account is ready',
                text: ['Hello,', approvalNotice, nextSteps, `Sign in to LakbayPanahon\n${loginUrl}`, closing, signature].join('\n\n'),
                html: [
                    '<p>Hello,</p>',
                    `<p>${approvalNotice}</p>`,
                    `<p>${nextSteps}</p>`,
                    `<p><a href="${loginUrl}">Sign in to LakbayPanahon</a></p>`,
                    `<p>${closing}</p>`,
                    `<p>${signature}</p>`
                ].join('\n')
            }
        });
        transaction.create(receiptRef, { userId: uid, revision: approved.revision });
    });
}

module.exports = { queueTeacherApprovalEmail };
