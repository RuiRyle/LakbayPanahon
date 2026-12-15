function teacherEmailSyncHandler({auth,db,HttpsError}) {
    return async request => {
        const uid=request.auth?.uid, token=request.auth?.token;
        if(!uid)throw new HttpsError('unauthenticated','Sign in again to continue.');
        if(token?.email_verified!==true||!token.email)throw new HttpsError('failed-precondition','A verified sign-in email is required.');

        const profileRef=db.collection('users').doc(uid);
        const applicationRef=db.collection('teacherApplications').doc(uid);
        await db.runTransaction(async transaction=>{
            const [profileSnapshot,applicationSnapshot]=await transaction.getAll(profileRef,applicationRef);
            const profile=profileSnapshot.data(), application=applicationSnapshot.data();
            if(profile?.role!=='teacher'||profile.status!=='active'||application?.status!=='approved'||
                application.emailVerified!==true||!Number.isInteger(application.revision)||application.revision<1||
                application.revision!==profile.teacherVerifiedRevision){
                throw new HttpsError('permission-denied','An active, approved teacher account is required.');
            }

            const account=await auth.getUser(uid);
            if(account.disabled||!account.emailVerified||account.email!==token.email){
                throw new HttpsError('failed-precondition','Sign in with your current verified email and try again.');
            }
            if(profile.email!==account.email)transaction.update(profileRef,{email:account.email});
            if(application.email!==account.email)transaction.update(applicationRef,{email:account.email});
        });
        return {email:token.email};
    };
}

module.exports={teacherEmailSyncHandler};
