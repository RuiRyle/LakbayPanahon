import { studentAccessConfiguration } from './student-access-configuration.js';
import { studentTabStorage } from './student-session-storage.js';

if (new URLSearchParams(location.search).get('mode') !== 'finish-setup') {
    void initializeUsernameSignup();
}

async function initializeUsernameSignup() {
    const byId = id => document.getElementById(id);
    const form = byId('studentRegisterForm');
    const submit = form.querySelector('button[type="submit"]');
    const email = byId('studentEmail');
    const username = byId('studentSignupUsername');
    const question = byId('studentRecoveryQuestion');
    const answer = byId('studentRecoveryAnswer');
    const answerToggle = byId('studentRecoveryAnswerToggle');
    const password = byId('studentPassword');
    const confirmation = byId('studentConfirmPassword');
    const notice = byId('studentRegisterMessage');
    const storageKey = 'lakbay:student-access-request:register';
    let registrationKey;

    byId('studentSignupFormDescription').textContent = 'Create a username and password to log in and join your class.';
    byId('studentSignupUsernameGroup').hidden = byId('studentRecoveryGroup').hidden = false;
    byId('studentSignupEmailGroup').querySelector('label').textContent = 'Parent or guardian email (optional)';
    byId('studentEmailHelp').textContent = 'Ask a parent or guardian before adding their email. We’ll send them a link to confirm.';
    email.placeholder = 'Enter their email address';
    email.autocomplete = 'section-guardian email';
    email.maxLength = 254;
    email.required = false;
    email.disabled = true;
    username.disabled = false;
    username.required = true;
    byId('studentSignupPrivacy').textContent =
        'We save your name, username and learning progress. Your teacher can see your class activity. We use your parent or guardian’s email, if you add it, to help you get back into your account. Keep your password and recovery answer private.';

    function hideAnswer() {
        answer.type = 'password';
        answerToggle.setAttribute('aria-label', 'Show recovery answer');
    }

    function syncRecovery() {
        const usesEmail = !email.disabled && Boolean(email.value.trim());
        byId('studentRecoveryQuestionGroup').hidden = usesEmail;
        byId('studentGuardianStatus').hidden = !usesEmail;
        question.required = answer.required = !usesEmail;
        question.disabled = usesEmail;
        answerToggle.disabled = answer.disabled = usesEmail || !question.value;
        if (usesEmail) question.value = '';
        if (answer.disabled) {
            answer.value = '';
            hideAnswer();
        }
    }
    email.addEventListener('input', syncRecovery);
    question.addEventListener('change', () => {
        answer.value = '';
        hideAnswer();
        syncRecovery();
    });
    form.addEventListener('reset', () => {
        hideAnswer();
        queueMicrotask(syncRecovery);
    });
    syncRecovery();

    function message(text, error = false) {
        notice.textContent = text;
        notice.classList.toggle('error', error);
    }
    message('Connecting to student signup…');
    const config = await studentAccessConfiguration();
    if (!config?.selfSignup) {
        message('Student signup is unavailable right now. Reload this page to try again.', true);
        return;
    }
    email.disabled = !config.guardianMail;
    if (!config.guardianMail) {
        byId('studentEmailHelp').textContent = 'Email recovery is unavailable right now. Choose a recovery question below.';
    }
    syncRecovery();
    message('');
    form.dataset.authReady = 'true';
    submit.disabled = false;

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (submit.disabled || !form.reportValidity()) return;
        if (password.value !== confirmation.value) {
            message('Your passwords don’t match.', true);
            confirmation.focus();
            return;
        }
        submit.disabled = true;
        message('Creating your account…');
        try {
            const { studentAccessRequest } = await import('./student-access-client.js');
            registrationKey ??= studentTabStorage.getItem(storageKey) || crypto.randomUUID();
            studentTabStorage.setItem(storageKey, registrationKey);
            await studentAccessRequest({
                action: 'register', registrationKey, username: username.value,
                firstName: byId('firstName').value, middleName: byId('middleName').value, lastName: byId('lastName').value,
                ...(byId('studentNameSuffix')?.value ? {nameSuffix:byId('studentNameSuffix').value} : {}),
                passphrase: password.value, guardianEmail: email.disabled ? '' : email.value,
                question: question.disabled ? '' : question.value, answer: answer.disabled ? '' : answer.value
            });
            studentTabStorage.removeItem(storageKey);
            form.reset();
            window.location.replace('login.html?reason=student-account-created');
        } catch (error) {
            const code = error.code?.split('/').at(-1);
            message(['already-exists', 'invalid-argument', 'failed-precondition', 'resource-exhausted'].includes(code)
                ? error.message : 'We couldn’t finish signup. Try again with the same username and password.', true);
            submit.disabled = false;
        }
    });
    window.addEventListener('pagehide', () => {
        form.reset();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
}
