import {auth, db} from './firebase-config.js';
import {doc, runTransaction} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {onVerifiedStudentChange} from './auth-guard.js';
import {createStudentLanguage} from './student-language-core.js';

export {studentLanguages, defaultLanguage, translate} from './student-language-core.js';

// Read the verified profile already loaded on each page. Transactions fail
// offline rather than leaving a queued preference on a shared computer.
const preference = createStudentLanguage(async (uid, preferredLanguage) => {
    const profile = doc(db, 'users', uid);
    await runTransaction(db, async tx => {
        if (auth.currentUser?.uid !== uid) throw new Error('Student session changed');
        tx.update(profile, {preferredLanguage});
    });
});

onVerifiedStudentChange(preference.connect);

export const getStudentLanguage = preference.current;
export const saveStudentLanguage = preference.save;
export const onStudentLanguageChange = preference.subscribe;
export const studentText = preference.text;
