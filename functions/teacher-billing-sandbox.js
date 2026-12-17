const amount = 19900;
const paidStates = new Set(['active', 'ending']);

function sandboxAccessUntil(subscription, now = Date.now()) {
    return paidStates.has(subscription?.state) && subscription.periodEnd > now ? subscription.periodEnd : 0;
}

function nextMonth(ms, billingDay) {
    const zone = 8 * 3600000;
    const local = new Date(ms + zone);
    const year = local.getUTCFullYear(), month = local.getUTCMonth();
    const lastDay = new Date(Date.UTC(year, month + 2, 0)).getUTCDate();
    return Date.UTC(year, month + 1, Math.min(billingDay, lastDay), local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds(), local.getUTCMilliseconds()) - zone;
}

function applySandboxAction(record, action, now) {
    const {state} = record;
    const lastAttempt = (record.history ?? [])[0];
    const attempt = (status, kind, at) => ({history:[{status, kind, at, amount},...(record.history ?? [])].slice(0, 12)});
    const paidPeriod = (start, kind) => {
        const billingDay = kind==='renewal'&&record.billingDay ? record.billingDay : new Date(start+8*3600000).getUTCDate();
        return {state:'active',periodStart:start,billingDay,periodEnd:nextMonth(start,billingDay),...attempt('paid',kind,start)};
    };

    if (action === 'start' && (['free','expired','checkout','initial_failed'].includes(state) || (paidStates.has(state) && record.periodEnd <= now))) {
        return {state:'checkout',periodStart:null,periodEnd:null};
    }
    if (action === 'abandon' && ['checkout','initial_failed'].includes(state)) return {state:'free'};
    if (action === 'pay' && ['checkout','initial_failed'].includes(state)) return paidPeriod(now,'initial');
    if (action === 'decline' && ['checkout','initial_failed'].includes(state)) return {state:'initial_failed',...attempt('failed','initial',now)};
    if (action === 'cancel' && state === 'active' && sandboxAccessUntil(record, now)) return {state:'ending'};
    if (action === 'resume' && state === 'ending' && sandboxAccessUntil(record, now)) return {state:'active'};
    if (action === 'renew' && state === 'active') return paidPeriod(record.periodEnd,'renewal');
    if (action === 'failRenewal' && state === 'active') return {state:'past_due',...attempt('failed','renewal',record.periodEnd)};
    if (action === 'retry' && state === 'past_due') return paidPeriod(Math.max(now,lastAttempt.at),'renewal');
    if (action === 'finish' && ['ending','past_due'].includes(state)) return {state:'expired'};
    return null;
}

function teacherBillingSandbox({db,HttpsError,isApprovedTeacher,now=Date.now,simulationOnly=false}) {
    return async (uid, identity, {operation, expectedRevision}) => {
        if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new HttpsError('invalid-argument','Reload the test subscription before continuing.');
        const subscription = db.doc(`teacherSandboxSubscriptions/${uid}`);

        return db.runTransaction(async tx => {
            const [settings, profile, application, snapshot] = await Promise.all([
                tx.get(db.doc('learningSettings/teacherPlans')),tx.get(db.doc(`users/${uid}`)),
                tx.get(db.doc(`teacherApplications/${uid}`)),tx.get(subscription)
            ]);
            if (settings.data()?.enabled !== true) throw new HttpsError('failed-precondition','Teacher plans are unavailable.');
            if (identity?.email_verified !== true || !isApprovedTeacher(profile.data(), application.data(), identity.email)) {
                throw new HttpsError('permission-denied','An approved teacher account is required.');
            }
            const previous = snapshot.data() ?? {state:'free', revision:0};
            if (simulationOnly) {
                if (settings.data().publicTestCheckout !== true || operation !== 'pay') throw new HttpsError('permission-denied','Checkout is unavailable.');
                const pilot = (await tx.get(db.doc(`teacherPlans/${uid}`))).data();
                const start = now();
                if ((previous.revision ?? 0) !== expectedRevision) throw new HttpsError('aborted','Your plan changed. Refresh My Plan.');
                if (pilot?.expiresAt?.toMillis() > start || sandboxAccessUntil(previous,start) ||
                    !['free','checkout','initial_failed','pending','expired','past_due','active','ending'].includes(previous.state)) {
                    throw new HttpsError('failed-precondition','Check your current plan before subscribing.');
                }
                const revision = expectedRevision + 1;
                const period = applySandboxAction({state:'checkout'},'pay',start);
                const entry = {...period.history[0],source:'simulation',key:'simulation:'+revision};
                const history = [entry,...(previous.history ?? [])].slice(0,50);
                tx.set(subscription,{...period,provider:'demo',revision,history});
                return {revision,state:period.state,periodEnd:period.periodEnd};
            }
            if (previous.provider === 'xendit') throw new HttpsError('failed-precondition','This subscription is managed through Xendit.');
            if (previous.revision !== expectedRevision) throw new HttpsError('aborted','The test subscription changed. Its latest status will be shown.');
            const changes = applySandboxAction(previous, operation, now());
            if (!changes) throw new HttpsError('failed-precondition','This action is unavailable for your current test subscription.');
            const next = {...previous,...changes,revision:previous.revision+1};
            tx.set(subscription,next);
            return next;
        });
    };
}

module.exports = {teacherBillingSandbox,sandboxAccessUntil,nextMonth,sandboxAmount:amount};
