'use strict';

// Admin SDK operations bypass Firestore client rules.
function duringService(db, HttpsError, handler) {
    return async request => {
        const settings = await db.doc('learningSettings/maintenance').get();
        const config = settings.data();
        const scheduled = config?.delaySeconds > 0 &&
            Date.now() < config.updatedAt.toMillis() + config.delaySeconds * 1000;
        if (config?.enabled === true && !scheduled) {
            const uid = request.auth?.uid;
            const profile = uid ? (await db.collection('users').doc(uid).get()).data() : null;
            if (profile?.role !== 'admin' || profile.status !== 'active') {
                throw new HttpsError('unavailable', 'LakbayPanahon is under maintenance. Please try again later.');
            }
        }
        return handler(request);
    };
}

module.exports = {duringService};
