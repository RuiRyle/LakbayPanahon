import { app, auth, functions } from './firebase-config.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-functions.js';
import { verifyAppCheck } from './app-verification.js';
import { studentAccessConfiguration, studentAccessEndpoint } from './student-access-configuration.js';

export async function studentAccessRequest(data) {
    const session = auth.currentUser;
    const config = await studentAccessConfiguration();
    if (!config) throw new Error('Student account access is unavailable. Try again shortly.');
    if (config.siteKey) await verifyAppCheck(config.siteKey);
    if (auth.currentUser !== session) throw Object.assign(new Error('Please sign in again.'), {code:'unauthenticated'});
    const service = config.emulator ? functions : getFunctions(app, studentAccessEndpoint);
    const result = await httpsCallable(service, 'studentClassroomAccess', { timeout: 15000 })(data);
    return result.data;
}
