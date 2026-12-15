import {auth, db} from './firebase-config.js';
import {doc, collection, onSnapshot} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {studentAccessRequest} from './student-access-client.js';

export function studentFullName(person) {
    return [person.firstName, person.middleName, person.lastName, person.nameSuffix].filter(Boolean).join(' ');
}

export function enrollmentTime(joinedAt) {
    return joinedAt && {seconds:joinedAt.seconds, nanoseconds:joinedAt.nanoseconds};
}

export function nameErrorMessage(error, reviewing = false) {
    const code = error.code?.split('/').pop();
    if (code === 'unauthenticated') return 'Please sign in again.';
    if (code === 'permission-denied') return reviewing
        ? 'Only the current teacher of this class can review this request. Reload the roster.'
        : 'Please sign in again and check that you’re using your student account.';
    if (code === 'already-exists') return 'Your teacher already has a request from you. Close this form to check it.';
    if (code === 'failed-precondition') return reviewing
        ? 'The request or class membership changed. Reload the roster before trying again.'
        : 'Your class or request changed. Reload the page to check it.';
    if (code === 'invalid-argument' && !reviewing) return error.message;
    return reviewing ? 'Couldn’t confirm the decision. Check your connection and retry the same choice.'
        : 'We couldn’t confirm the save. Your edits are still here. Check your connection and try again.';
}

export function nameStatus(request) {
    if (!request) return '';
    if (request.status === 'approved') return 'Your teacher approved your request. Your name is now ' + studentFullName(request.name).replace(/\.$/,'') + '.';
    if (request.status === 'declined') return 'Your teacher kept your current name. Ask your teacher for help if it’s still wrong.';
    return 'Waiting for your teacher to check your name — ' + studentFullName(request.name);
}

function loadStyles() {
    if (document.getElementById('nameRequestStyles')) return;
    const link = document.createElement('link');
    link.id = 'nameRequestStyles';
    link.rel = 'stylesheet';
    link.href = new URL('../css/student-names.css', import.meta.url).href;
    document.head.append(link);
}

export function openNameForm(profile, classroom, current, saved) {
    loadStyles();
    const previousName = studentFullName(profile);
    let requestKey = crypto.randomUUID();
    const dialog = document.createElement('dialog');
    dialog.className = 'name-fix-dialog';
    dialog.setAttribute('aria-labelledby','nameFixHeading');
    dialog.innerHTML = `
        <form>
            <h2 id="nameFixHeading">Fix my name</h2>
            <p>${classroom ? 'Type your name the way it should look. Your teacher will check it before it changes.' : 'Check your name before you ask to join a class.'}</p>
            <div class="name-fix-fields">
                <label>First name<input name="firstName" required maxlength="100" autocomplete="given-name"></label>
                <label>Middle name (optional)<input name="middleName" maxlength="100" autocomplete="additional-name"></label>
                <label>Last name<input name="lastName" required maxlength="100" autocomplete="family-name"></label>
                <label>Suffix (optional)<select name="nameSuffix"><option value="">None</option>
                    <option>Jr.</option><option>Sr.</option><option>II</option><option>III</option><option>IV</option>
                    <option>V</option><option>VI</option><option>VII</option><option>VIII</option><option>IX</option><option>X</option>
                </select></label>
            </div>
            <p class="name-preview">Your name will look like this<br><strong></strong></p>
            ${classroom ? '<label>What needs fixing?<textarea name="reason" required maxlength="200" rows="2" placeholder="I missed a letter in my last name."></textarea></label>' : ''}
            <p role="status"></p>
            <footer><button type="button">Cancel</button><button type="submit">${classroom ? 'Send to my teacher' : 'Save my name'}</button></footer>
        </form>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form');
    const status = form.querySelector('[role=status]');
    const submit = form.querySelector('[type=submit]');
    const nameKeys = ['firstName','middleName','lastName','nameSuffix'];
    for (const key of nameKeys) form.elements[key].value = profile[key] || '';
    const fields = () => Object.fromEntries([...new FormData(form)].map(([key,value]) => [key,value.trim().normalize('NFC').replace(/ +/g,' ')]));
    function preview() {
        const values = fields();
        const name = studentFullName(values);
        status.textContent = '';
        requestKey = crypto.randomUUID();
        form.querySelector('strong').textContent = name || 'Enter your name above';
        submit.disabled = !name || nameKeys.every(key=>values[key] === (profile[key] || ''));
    }
    form.oninput = preview;
    preview();
    form.querySelector('[type=button]').onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    dialog.oncancel = event => { if (form.inert) event.preventDefault(); };
    form.onsubmit = async event => {
        event.preventDefault();
        if (!current() || form.inert || submit.disabled || !dialog.open) return;
        const values = fields();
        for (const key of ['firstName','middleName','lastName']) {
            if (key === 'middleName' && !values[key]) continue;
            if (!/^\p{L}[\p{L}\p{M}]*(?:[ '’\-]\p{L}[\p{L}\p{M}]*)*$/u.test(values[key])) {
                status.textContent = 'Check this name. Use letters, spaces, hyphens or apostrophes.';
                form.elements[key].focus();
                return;
            }
        }
        if (classroom && !values.reason) {
            status.textContent = 'Tell your teacher what needs fixing.';
            form.elements.reason.focus();
            return;
        }
        if (classroom && !classroom.joinedAt) {
            status.textContent = 'We couldn’t check your class. Reload the page and try again.';
            return;
        }
        form.inert = true;
        status.textContent = classroom ? 'Sending your request…' : 'Saving your name…';
        let result;
        try {
            result = await studentAccessRequest({...values, previousName, action:classroom ? 'request-student-name' : 'fix-name-before-joining',
                ...(classroom ? {classId:classroom.classId, joinedAt:enrollmentTime(classroom.joinedAt),requestKey} : {})});
        } catch (error) {
            form.inert = false;
            status.textContent = nameErrorMessage(error);
            return;
        }
        dialog.close();
        if (current()) saved(values,result);
    };
    dialog.showModal();
    return dialog;
}

export function watchStudentName(uid, classroom, change, failed) {
    return onSnapshot(doc(db,'studentNameRequests',uid),snapshot => {
        const item = snapshot.data();
        change(item && item.classId === classroom?.classId && item.joinedAt?.isEqual?.(classroom.joinedAt) ? item : null);
    }, failed);
}

// Alerts contain only routing information. Rules check current membership before returning a name.
export function watchTeacherNames(uid, change, failed) {
    const listeners = new Map();
    const requests = new Map();
    const stop = onSnapshot(collection(db,'studentNameAlerts',uid,'items'), snapshot => {
        for (const event of snapshot.docChanges()) {
            const id = event.doc.id;
            listeners.get(id)?.();
            listeners.delete(id);
            requests.delete(id);
            if (event.type === 'removed') continue;
            const marker = event.doc.data();
            listeners.set(id,onSnapshot(doc(db,'studentNameRequests',id), {includeMetadataChanges:true}, result => {
                if (result.metadata.fromCache || auth.currentUser?.uid !== uid) return;
                const request = result.data();
                if (request?.status === 'pending' && request.id === marker.id && request.teacherId === uid) requests.set(id,request);
                else requests.delete(id);
                change(requests);
            }, error => {
                requests.delete(id);
                change(requests);
                if (error.code !== 'permission-denied') failed();
            }));
        }
        change(requests);
    }, failed);
    return () => { stop(); for (const unsubscribe of listeners.values()) unsubscribe(); };
}
