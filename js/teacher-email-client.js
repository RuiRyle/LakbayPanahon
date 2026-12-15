import {app,auth,functions} from './firebase-config.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-functions.js';
import {firebaseEnvironment} from './firebase-environment.js';
import {verifyAppCheck} from './app-verification.js';
import {studentAccessEndpoint} from './student-access-configuration.js';

async function teacherEmailService(requireVerificationMail=false){
    let service=functions;
    if(firebaseEnvironment?.mode!=='emulator'){
        const response=await fetch(studentAccessEndpoint+'/teacher-plan-config',{signal:AbortSignal.timeout(60000)});
        if(!response.ok)throw Error('Could not verify your account. Please try again.');
        const config=await response.json();
        if(requireVerificationMail&&!config.teacherVerificationEmail)return null;
        await verifyAppCheck(config.siteKey);
        service=getFunctions(app,studentAccessEndpoint);
    }
    return service;
}

export async function requestTeacherVerification(user){
    const service=await teacherEmailService(true);
    if(!service)return false;
    if(auth.currentUser!==user)throw Error('Your sign-in changed. Sign in again to continue.');
    await httpsCallable(service,'sendTeacherVerificationEmail')();
    return true;
}

export async function syncTeacherSignInEmail(user){
    const email=user.email;
    if(auth.currentUser!==user||!email||!user.emailVerified)throw Error('Sign in with your verified email to continue.');
    await user.getIdToken(true);
    if(auth.currentUser!==user||user.email!==email)throw Error('Your sign-in changed. Sign in again to continue.');
    const service=await teacherEmailService();
    if(auth.currentUser!==user||user.email!==email)throw Error('Your sign-in changed. Sign in again to continue.');
    const result=await httpsCallable(service,'syncTeacherSignInEmail')();
    if(auth.currentUser!==user||user.email!==email||result.data?.email!==email)throw Error('Your sign-in changed. Sign in again to continue.');
}
