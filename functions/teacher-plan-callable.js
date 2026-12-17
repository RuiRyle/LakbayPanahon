const {teacherBillingSandbox,sandboxAccessUntil,sandboxAmount}=require('./teacher-billing-sandbox');
const {teacherXenditTest}=require('./teacher-xendit-test');
const {approvedTeacherName}=require('./approved-teacher-name');

function teacherPlanHandler({db, HttpsError, timestamp, sandboxEnabled=false, hostedTestEnabled=false, simulatedCheckout=false, xenditTestKey}) {
    const reject = (message, code = 'failed-precondition', details) => { throw new HttpsError(code, message, details); };
    const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
    const validStamp = stamp => Number.isSafeInteger(stamp?.seconds) && Number.isInteger(stamp?.nanoseconds) && stamp.nanoseconds >= 0 && stamp.nanoseconds < 1000000000;
    const sameStamp = (record, expected) => record?.seconds === expected.seconds && record?.nanoseconds === expected.nanoseconds;
    const settings = db.doc('learningSettings/teacherPlans');

    function isApprovedTeacher(profile, application, email) {
        return profile?.role === 'teacher' && profile.status === 'active' && profile.teacherVerifiedRevision > 0 && Boolean(email) &&
            application?.email === email && application.emailVerified === true && application.status === 'approved' &&
            application.revision === profile.teacherVerifiedRevision;
    }
    const sandbox = sandboxEnabled ? teacherBillingSandbox({db,HttpsError,isApprovedTeacher}) : null;
    const simulation = hostedTestEnabled && simulatedCheckout
        ? teacherBillingSandbox({db,HttpsError,isApprovedTeacher,simulationOnly:true}) : null;
    const xendit = !simulation && (sandboxEnabled || hostedTestEnabled)
        ? teacherXenditTest({db,HttpsError,isApprovedTeacher,key:xenditTestKey,
            checkoutOrigin:sandboxEnabled?'http://127.0.0.1:4173':'https://lakbaypanahon.web.app'}) : null;
    const testerRef = uid => db.doc(`teacherCheckoutTesters/${uid}`);

    async function listSubscriptions(actorId, {source, cursor = null, report = false}) {
        if (source !== 'test' || (cursor !== null && !validId(cursor))) {
            reject('Choose a valid subscription list.', 'invalid-argument');
        }
        const actor = (await db.doc(`users/${actorId}`).get()).data();
        if (actor?.role !== 'admin' || actor.status !== 'active') reject('An active administrator account is required.', 'permission-denied');
        if (!sandbox && !xendit && !simulation) return {rows:[], nextCursor:null, available:false};

        const pageSize = 15;
        const records = db.collection('teacherSandboxSubscriptions').orderBy('__name__');
        const snapshot = await (cursor ? records.startAfter(cursor) : records).limit(pageSize + 1).get();
        const page = snapshot.docs.slice(0, pageSize);
        const [profiles,applications] = await Promise.all([
            page.length ? db.getAll(...page.map(record => db.doc(`users/${record.id}`))) : [],
            page.length ? db.getAll(...page.map(record => db.doc(`teacherApplications/${record.id}`))) : []
        ]);
        const rows = page.map((record, index) => {
            const profile = profiles[index].data();
            const application = applications[index].data();
            const approvedIdentity = isApprovedTeacher(profile, application, profile?.email);
            const registeredName=[profile?.firstName,profile?.middleName,profile?.lastName,profile?.nameSuffix].filter(Boolean).join(' ');
            const data = record.data();
            const account = {
                id:record.id,
                name:approvedIdentity?approvedTeacherName(application):registeredName||profile?.displayName||'',
                email:profile?.email || '',
                hasAccount:profile?.role === 'teacher'
            };
            if(report===true){
                account.payments=[];
                account.periodStart=Number.isFinite(data.periodStart)?data.periodStart:null;
            }
            const paidCycles = new Set();
            const totals = {amount:0, paid:0, failed:0};
            const history = (Array.isArray(data.history) ? data.history : [])
                .filter(entry => ['paid','failed'].includes(entry?.status) && Number.isFinite(entry.at) && Number.isSafeInteger(entry.amount))
                .sort((a,b) => b.at - a.at)
                .map(entry => {
                    if (entry.source === 'demo' && entry.amount === 0 && entry.status === 'paid' &&
                        entry.kind === 'initial' && report === true) {
                        const reference = 'activation:' + entry.at;
                        if (!paidCycles.has(reference)) {
                            paidCycles.add(reference);
                            account.payments.push({status:'no_charge',kind:'activation',amount:0,
                                at:entry.at,scheduled:false,reference});
                        }
                    }
                    // Local checkout saves the billing period start as the payment
                    // timestamp. Older sandbox records have no provider or cycle ID.
                    const local = sandboxEnabled && data.provider == null && entry.source == null &&
                        entry.cycleKey == null && entry.amount === sandboxAmount && Number.isSafeInteger(entry.at) &&
                        entry.at > 0 && ['initial','renewal'].includes(entry.kind);
                    const simulated = entry.source === 'simulation' && entry.status === 'paid' &&
                        entry.amount === sandboxAmount && Number.isSafeInteger(entry.at) && entry.at > 0 &&
                        /^simulation:[1-9]\d*$/.test(entry.key);
                    const cycle = simulated ? entry.key : local ? `sandbox:${entry.kind}:${entry.at}` :
                        entry.source === 'xendit' && entry.cycleKey && entry.amount >= 0 ? `xendit:${entry.cycleKey}` : null;
                    if (cycle) {
                        if(report===true && (entry.status==='failed'||!paidCycles.has(cycle))){
                            const {status,kind,amount,at,scheduled,key}=entry;
                            account.payments.push({status,kind:kind==='renewal'?'renewal':'initial',amount,at,
                                scheduled:scheduled===true,reference:local?cycle:typeof key==='string'?key:''});
                        }
                        if (entry.status === 'failed') totals.failed++;
                        else if (!paidCycles.has(cycle)) {
                            paidCycles.add(cycle);
                            totals.paid++;
                            totals.amount += entry.amount;
                        }
                    }
                    return entry;
                })
                .map(({status, kind, amount, at, scheduled}) => ({status,kind:kind === 'renewal' ? 'renewal' : 'initial',amount,at,scheduled:scheduled === true}));
            return {...account, totals, state:data.state ?? null, periodEnd:data.periodEnd ?? null,
                provider:history.length && data.history.some(entry=>entry?.source==='simulation') ? 'LakbayPanahon' : data.provider === 'xendit' ? 'Xendit Test' : data.provider === 'demo' ? 'Demo' : 'Billing sandbox', history};
        });
        return {rows, nextCursor:snapshot.size > pageSize ? page.at(-1).id : null, available:true};
    }

    return async request => {
        const uid = request.auth?.uid;
        const {action, classId, studentId, requestedAt, section, description, status} = request.data ?? {};
        if (!uid) reject('Sign in to manage your classes.', 'unauthenticated');
        if (action === 'activateDemoPlus') reject('Refresh My Plan to use the updated checkout.');
        if (action === 'simulatePayment') {
            if (!simulation) reject('Checkout is unavailable.', 'unavailable');
            if (Object.keys(request.data).some(key=>!['action','expectedRevision'].includes(key))) reject('Invalid checkout request.', 'invalid-argument');
            return simulation(uid,request.auth.token,{operation:'pay',expectedRevision:request.data.expectedRevision});
        }
        if (action === 'xenditTestBilling') {
            if (simulation) reject('Refresh My Plan to use the updated checkout.');
            if (!sandboxEnabled) {
                if (!hostedTestEnabled) reject('Test checkout is temporarily unavailable.', 'unavailable');
                const [config,tester]=await Promise.all([settings.get(),testerRef(uid).get()]);
                if (config.data()?.publicTestCheckout !== true && tester.data()?.enabled !== true) {
                    reject('This account does not have access to test checkout.', 'permission-denied');
                }
            }
            if (!xendit) reject('Test checkout is temporarily unavailable.', 'unavailable');
            return xendit(uid,request.auth.token,request.data);
        }
        if (action === 'sandboxBilling' && sandbox && !xendit) return sandbox(uid,request.auth.token,request.data);
        if (action === 'listSubscriptions') return listSubscriptions(uid, request.data);
        if (!validId(classId) || !['create', 'setStatus', 'approve'].includes(action)) reject('Invalid classroom action.', 'invalid-argument');

        const name = typeof section === 'string' ? section.trim() : '';
        const note = typeof description === 'string' ? description.trim() : '';
        if (action === 'create' && (!name || name.length > 90 || /^(?:grade|gr\.?)\s*\d+\b/i.test(name) || note.length > 500)) {
            reject('Enter a valid Grade 5 section name and description.', 'invalid-argument');
        }
        if (action === 'setStatus' && !['active', 'archived'].includes(status)) reject('Invalid class status.', 'invalid-argument');
        if (action === 'approve' && (!validId(studentId) || !validStamp(requestedAt))) reject('Invalid join request.', 'invalid-argument');

        const classRef = db.doc(`classes/${classId}`);
        const teacherLock = db.doc(`teacherPlanClassLocks/${uid}`);
        return db.runTransaction(async tx => {
            const [configuration, profileDoc, applicationDoc, classroomDoc] = await Promise.all([
                tx.get(settings), tx.get(db.doc(`users/${uid}`)),
                tx.get(db.doc(`teacherApplications/${uid}`)), tx.get(classRef)
            ]);
            if (configuration.data()?.enabled !== true) reject('Teacher plans are unavailable.');
            const profile = profileDoc.data(), application = applicationDoc.data(), classroom = classroomDoc.data();
            const identity = request.auth.token;
            if (identity?.email_verified !== true || !isApprovedTeacher(profile, application, identity.email)) {
                reject('An approved teacher account is required.', 'permission-denied');
            }
            if ((action !== 'create' || classroom) && classroom?.teacherId !== uid) reject('This class is unavailable.', 'permission-denied');

            if (action === 'approve') {
                if (classroom.status !== 'active') reject('Restore this class before approving requests.');
                const lock = db.doc(`teacherPlanRosterLocks/${classId}`);
                const joinRef = db.doc(`classJoinRequests/${studentId}`);
                const memberRef = db.doc(`classMembers/${studentId}_${classId}`);
                const slotRef = db.doc(`studentClassSlots/${studentId}`);
                const [joinDoc, studentDoc, memberDoc, slotDoc] = await Promise.all([
                    tx.get(joinRef), tx.get(db.doc(`users/${studentId}`)), tx.get(memberRef), tx.get(slotRef), tx.get(lock)
                ]);
                const join = joinDoc.data(), student = studentDoc.data(), slot = slotDoc.data();
                if (join?.status !== 'pending' || join.userId !== studentId || join.classId !== classId || !sameStamp(join.requestedAt, requestedAt)) reject('This request changed. Check requests again.');
                if (student?.role !== 'student' || student.status !== 'active') reject('This student is no longer eligible to join.');
                if (memberDoc.exists) reject('This student is already in the class.');
                if (slot?.classId && slot.classId !== classId) {
                    const otherMember = await tx.get(db.doc(`classMembers/${studentId}_${slot.classId}`));
                    if (otherMember.exists) reject('This student has already joined another class.');
                }
                const members = await tx.get(db.collection('classMembers').where('classId', '==', classId).where('status', '==', 'active').limit(50));
                if (members.size >= 50) reject('This class has reached its limit of 50 students. The request is still pending.', 'resource-exhausted', {reason:'class-seat-limit'});
                tx.set(lock, {updatedAt: timestamp()});
                tx.update(joinRef, {status: 'approved', reviewedAt: timestamp()});
                tx.create(memberRef, {userId: studentId, classId, joinCode: join.joinCode, status: 'active', joinedAt: timestamp()});
                tx.set(slotRef, {classId});
                return {classId};
            }

            if (action === 'create' && classroom) {
                if (classroom.name === `Grade 5 - ${name}` && (classroom.description ?? '') === note) return {classId};
                reject('This classroom already exists.');
            }
            if (action === 'setStatus' && classroom.status === status) return {classId};
            await tx.get(teacherLock);
            if (action === 'create' || status === 'active') {
                const pilot = (await tx.get(db.doc(`teacherPlans/${uid}`))).data();
                const eligibleForDemo = hostedTestEnabled && (
                    configuration.data().publicTestCheckout === true ||
                    (await tx.get(testerRef(uid))).data()?.enabled === true
                );
                const demoSubscription = sandbox || eligibleForDemo ? (await tx.get(db.doc(`teacherSandboxSubscriptions/${uid}`))).data() : null;
                const testAccess = (sandbox || ((xendit || simulation) && demoSubscription?.provider === 'xendit') || (demoSubscription?.provider === 'demo' && configuration.data().publicTestCheckout === true)) && sandboxAccessUntil(demoSubscription);
                const limit = pilot?.expiresAt?.toMillis() > Date.now() || testAccess ? 5 : 1;
                const classes = await tx.get(db.collection('classes').where('teacherId', '==', uid).where('status', '==', 'active').limit(limit));
                if (classes.size >= limit) reject(`Your plan allows ${limit} active ${limit === 1 ? 'class' : 'classes'}. Archive a class to make room.`, 'resource-exhausted', {reason:'active-class-limit'});
            }
            const codeRef = action === 'setStatus' && /^[A-Z0-9]{12}$/.test(classroom.currentJoinCode)
                ? db.doc(`classJoinCodes/${classroom.currentJoinCode}`) : null;
            const invitation = codeRef ? (await tx.get(codeRef)).data() : null;
            tx.set(teacherLock, {updatedAt: timestamp()});
            if (action === 'create') {
                const teacherName = approvedTeacherName(application);
                tx.create(classRef, {name: `Grade 5 - ${name}`, description: note, teacherId: uid, teacherName,
                    status: 'active', currentJoinCode: '', createdAt: timestamp(), updatedAt: timestamp()});
            } else {
                if (invitation?.classId === classId && invitation.teacherId === uid && invitation.status === 'active') tx.update(codeRef, {status: 'revoked'});
                tx.update(classRef, {status, currentJoinCode: '', updatedAt: timestamp()});
            }
            return {classId};
        });
    };
}

module.exports = {teacherPlanHandler};
