import {app, auth, db, functions} from './firebase-config.js';
import {firebaseEnvironment} from './firebase-environment.js';
import {doc, getDocFromServer, onSnapshot} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {getFunctions, httpsCallable} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-functions.js';
import {verifyAppCheck} from './app-verification.js';
import {studentAccessEndpoint as serviceURL} from './student-access-configuration.js';
const sandboxAvailable = firebaseEnvironment?.mode === 'emulator' && firebaseEnvironment.studentAccess === true;
export const xenditTestAvailable = sandboxAvailable && firebaseEnvironment.xenditTest === true;

async function readPlan(teacherId) {
    const user = auth.currentUser;
    if (!user) throw Error('Sign in to view your plan.');
    const settings = await getDocFromServer(doc(db, 'learningSettings', 'teacherPlans'));
    const enabled = settings.data()?.enabled === true;
    const target = teacherId || user.uid;
    const [membership, subscription] = enabled ? await Promise.all([
        getDocFromServer(doc(db, 'teacherPlans', target)),
        sandboxAvailable&&!teacherId ? getDocFromServer(doc(db, 'teacherSandboxSubscriptions', target)) : null
    ]) : [];
    if (auth.currentUser !== user) throw Error('Your session changed. Sign in again.');
    return planSummary(enabled,membership?.data(),sandboxAvailable&&!teacherId?subscription?.data()??{state:'free',revision:0}:null);
}

function planSummary(enabled, plan, sandbox) {
    const pilotExpiresAt = plan?.expiresAt?.toMillis() ?? 0;
    const sandboxExpiry = ['active','ending'].includes(sandbox?.state) ? sandbox.periodEnd : 0;
    const expiresAt = Math.max(pilotExpiresAt,sandboxExpiry??0);
    const premium = expiresAt > Date.now();
    return {enabled, premium, expiresAt, revision:plan?.revision ?? 0, classLimit: premium ? 5 : 1, studentLimit: 50,
        sandbox, pilotExpiresAt, sandboxPremium:sandboxExpiry>Date.now()&&sandboxExpiry>=pilotExpiresAt,
        endedAt:premium?0:pilotExpiresAt||(plan?.revision>0?plan.updatedAt?.toMillis()??0:0),
        updatedAt:plan?.updatedAt?.toMillis() ?? 0};
}

export const loadTeacherPlan = () => readPlan();
export const loadManagedTeacherPlan = teacherId => readPlan(teacherId);

export function watchTeacherPlan(onChange) {
    const user=auth.currentUser;
    if(!user)return ()=>{};
    let plan, sandbox=sandboxAvailable?undefined:null;
    const publish=()=>{
        if(plan!==undefined&&sandbox!==undefined&&auth.currentUser===user)onChange(planSummary(true,plan,sandbox));
    };
    const listen=(name, assign)=>onSnapshot(doc(db,name,user.uid),{includeMetadataChanges:true},snapshot=>{
        if(snapshot.metadata.fromCache)return;
        assign(snapshot.data()??null);publish();
    },()=>{});
    const stopPlan=listen('teacherPlans',value=>plan=value);
    const stopSandbox=sandboxAvailable?listen('teacherSandboxSubscriptions',value=>sandbox=value??{state:'free',revision:0}):null;
    return ()=>{stopPlan();stopSandbox?.();};
}

export async function teacherPlanRequest(data) {
    const user = auth.currentUser;
    if (!user) throw Error('Sign in to manage your classes.');
    const emulator = firebaseEnvironment?.mode === 'emulator';
    if (!emulator) {
        const response = await fetch(serviceURL + '/teacher-plan-config', {signal: AbortSignal.timeout(60000)});
        if (!response.ok) throw Error('Could not verify classroom access. Try again shortly.');
        await verifyAppCheck((await response.json()).siteKey);
    }
    if (auth.currentUser !== user) throw Error('Your session changed. Sign in again.');
    const service = emulator ? functions : getFunctions(app, serviceURL);
    const hostedCheckout = data.action==='xenditTestBilling'&&data.operation==='start';
    const result = await httpsCallable(service, 'teacherClassroomPlan', {timeout: hostedCheckout?40000:20000})(data);
    if (auth.currentUser !== user) throw Error('Your session changed. Sign in again.');
    return result.data;
}
