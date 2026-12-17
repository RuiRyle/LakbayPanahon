import {app, auth, db, functions} from './firebase-config.js';
import {firebaseEnvironment} from './firebase-environment.js';
import {doc, getDocFromServer, onSnapshot} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {getFunctions, httpsCallable} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-functions.js';
import {verifyAppCheck} from './app-verification.js';
import {studentAccessEndpoint as serviceURL} from './student-access-configuration.js';
const sandboxAvailable = firebaseEnvironment?.mode === 'emulator' && firebaseEnvironment.studentAccess === true;
export const xenditTestAvailable = sandboxAvailable && firebaseEnvironment.xenditTest === true;
export let simulatedCheckout = false;
export let embeddedTestCheckout = xenditTestAvailable;

async function hostedTestAvailable(uid, publicTestEnabled, timeout) {
    const tester = await getDocFromServer(doc(db, 'teacherCheckoutTesters', uid));
    const designated=tester.data()?.enabled===true;
    if (!designated&&!publicTestEnabled) return false;
    const response=await fetch(serviceURL+'/teacher-plan-config',{signal:AbortSignal.timeout(timeout)});
    if(!response.ok)throw Error('Could not reach the checkout service.');
    const config=await response.json();
    if(typeof config?.testCheckoutEnabled!=='boolean')throw Error('Invalid checkout settings.');
    if(!config.testCheckoutEnabled)return false;
    simulatedCheckout=publicTestEnabled && config.publicTestCheckoutSupported===true && config.simulatedCheckout===true;
    embeddedTestCheckout=config.embeddedTestCheckout===true;
    if(publicTestEnabled && config.publicTestCheckoutSupported===true)return 'public';
    return designated?'designated':false;
}

async function readPlan(teacherId, checkoutTimeout=4000) {
    const user = auth.currentUser;
    if (!user) throw Error('Sign in to view your plan.');
    const settings = await getDocFromServer(doc(db, 'learningSettings', 'teacherPlans'));
    const enabled = settings.data()?.enabled;
    if (typeof enabled !== 'boolean') throw Error('Could not verify your plan. Open My Plan and try again.');
    const target = teacherId || user.uid;
    let hostedTest=false, checkoutCheckFailed=false;
    if(enabled&&!teacherId&&!sandboxAvailable){
        try {
            hostedTest=await hostedTestAvailable(user.uid,settings.data()?.publicTestCheckout===true,checkoutTimeout);
        } catch {
            checkoutCheckFailed=true;
        }
    }
    const testCheckout = !teacherId && (sandboxAvailable || hostedTest);
    const [membership, subscription] = enabled ? await Promise.all([
        getDocFromServer(doc(db, 'teacherPlans', target)),
        testCheckout ? getDocFromServer(doc(db, 'teacherSandboxSubscriptions', target)) : null
    ]) : [];
    if (auth.currentUser !== user) throw Error('Your session changed. Sign in again.');
    const record=subscription?.data();
    const billing=testCheckout?(hostedTest&&record?.provider!=='xendit'&&!(hostedTest==='public'&&record?.provider==='demo')?null:record)??{state:'free',revision:0}:null;
    return {...planSummary(enabled,membership?.data(),billing,hostedTest),checkoutCheckFailed};
}

function planSummary(enabled, plan, sandbox, hostedTest=false) {
    const pilotExpiresAt = plan?.expiresAt?.toMillis() ?? 0;
    const eligible = enabled && (!hostedTest || sandbox?.provider==='xendit' || (hostedTest==='public'&&sandbox?.provider==='demo'));
    const sandboxExpiry = eligible && ['active','ending'].includes(sandbox?.state) && Number.isFinite(sandbox.periodEnd)
        ? sandbox.periodEnd : 0;
    const expiresAt = Math.max(pilotExpiresAt,sandboxExpiry??0);
    const premium = expiresAt > Date.now();
    return {enabled, premium, expiresAt, revision:plan?.revision ?? 0, classLimit: premium ? 5 : 1, studentLimit: 50,
        sandbox, hostedTest, pilotExpiresAt, sandboxPremium:sandboxExpiry>Date.now()&&sandboxExpiry>=pilotExpiresAt,
        endedAt:premium?0:pilotExpiresAt||(plan?.revision>0?plan.updatedAt?.toMillis()??0:0),
        updatedAt:plan?.updatedAt?.toMillis() ?? 0};
}

export const loadTeacherPlan = (options={}) => readPlan(undefined,options.checkoutTimeout);
export const loadManagedTeacherPlan = teacherId => readPlan(teacherId);

export function watchTeacherPlan(onChange, {hostedTest=false,checkoutCheckFailed=false}={}) {
    const user=auth.currentUser;
    if(!user)return ()=>{};
    const testCheckout=sandboxAvailable||hostedTest;
    let plan, sandbox=testCheckout?undefined:null;
    const publish=()=>{
        if(plan!==undefined&&sandbox!==undefined&&auth.currentUser===user)onChange({...planSummary(true,plan,sandbox,hostedTest),checkoutCheckFailed});
    };
    const listen=(name, assign)=>onSnapshot(doc(db,name,user.uid),{includeMetadataChanges:true},snapshot=>{
        if(snapshot.metadata.fromCache)return;
        assign(snapshot.data()??null);publish();
    },()=>{});
    const stopPlan=listen('teacherPlans',value=>plan=value);
    const stopSandbox=testCheckout?listen('teacherSandboxSubscriptions',value=>{
        sandbox=(hostedTest&&value?.provider!=='xendit'&&!(hostedTest==='public'&&value?.provider==='demo')?null:value)??{state:'free',revision:0};
    }):null;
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
    const hostedCheckout = data.action==='xenditTestBilling'&&['start','startEmbedded'].includes(data.operation);
    const result = await httpsCallable(service, 'teacherClassroomPlan', {timeout: hostedCheckout?40000:20000})(data);
    if (auth.currentUser !== user) throw Error('Your session changed. Sign in again.');
    return result.data;
}
