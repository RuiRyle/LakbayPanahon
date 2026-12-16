import {app,auth,functions} from './firebase-config.js';
import {getFunctions} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-functions.js';
import {firebaseEnvironment} from './firebase-environment.js';
import {verifyAppCheck} from './app-verification.js';
import {studentAccessEndpoint} from './student-access-configuration.js';

export async function adminAccountService(){
    const user=auth.currentUser;
    if(!user)throw Error('Sign in again.');
    let service=functions;
    if(firebaseEnvironment?.mode!=='emulator'){
        const response=await fetch(studentAccessEndpoint+'/teacher-plan-config',{signal:AbortSignal.timeout(60000)});
        if(!response.ok)throw Error('Cannot verify the account service. Try again later.');
        await verifyAppCheck((await response.json()).siteKey);
        service=getFunctions(app,studentAccessEndpoint);
    }
    if(user!==auth.currentUser)throw Error('Your session changed. Sign in again.');
    return service;
}
