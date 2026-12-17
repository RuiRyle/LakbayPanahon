import { studentAccessConfiguration } from './student-access-configuration.js';

const copy = {
    question: ['Answer your recovery question', 'Enter the username you use to log in.', 'Reset password'],
    'guardian-request': ['Email your parent or guardian', 'Enter your username. Ask your parent or guardian to check their inbox for a link.', 'Send email'],
    'guardian-confirm': ['Confirm your recovery email', 'Confirm that you want to help this student get back into their account.', 'Confirm email'],
    'guardian-reset': ['Choose a new student password', 'Help the student choose a new password they can remember.', 'Save new password']
};

export const selfRecoveryModes = new Set(Object.keys(copy));

export async function initializeSelfRecovery(mode) {
    const el = id => document.getElementById(id);
    const [title, description, button] = copy[mode];
    const form = el('studentAccessForm');
    const { username, question, code, passphrase } = form.elements;
    const confirmation = el('studentAccessConfirmPassphrase');
    const submit = form.querySelector('button[type="submit"]');
    const askQuestion = mode === 'question';
    const requestEmail = mode === 'guardian-request';
    const confirmEmail = mode === 'guardian-confirm';
    const emailLink = confirmEmail || mode === 'guardian-reset';
    const changesPassword = askQuestion || mode === 'guardian-reset';
    const link = emailLink ? new URLSearchParams(location.hash.slice(1)) : null;
    const requestId = crypto.randomUUID();
    let active = true;
    let ready = false;
    let busy = false;
    let selectedQuestion;
    let ticket;
    let step = 1;
    const changeUsername = el('changeRecoveryUsername');
    const prompt = el('studentRecoveryPrompt');

    function showQuestion(id, verifiedTicket) {
        selectedQuestion = id;
        ticket = verifiedTicket;
        step = ticket ? 3 : id ? 2 : 1;
        username.readOnly = Boolean(id);
        username.closest('.form-group').hidden = step !== 1;
        form.dataset.recoveryStep = String(step);
        changeUsername.hidden = !id;
        code.value = '';
        code.closest('.form-group').hidden = code.disabled = step !== 2;
        for (const field of [passphrase, confirmation]) {
            field.value = '';
            field.closest('.form-group').hidden = field.disabled = step !== 3;
        }
        submit.textContent = step === 3 ? button : 'Continue';
        el('studentRecoveryProgress').hidden = false;
        el('studentRecoveryStepBar').value = step;
        el('studentRecoveryStepLabel').textContent = 'Step ' + step + ' of 3 · ' + ['Username', 'Recovery answer', 'New password'][step - 1];
        el('studentAccessDescription').textContent = step === 3
            ? 'Choose a new password for your account.'
            : step === 2 ? 'Enter your saved answer. After five tries, wait 15 minutes.' : description;
        prompt.hidden = step !== 2;
        prompt.textContent = id ? Array.from(question.options).find(option => option.value === id)?.textContent || '' : '';
    }

    document.title = title + ' | LakbayPanahon';
    el('studentAccessTitle').textContent = title;
    el('studentAccessDescription').textContent = description;
    el('studentAccessHelp').hidden = !askQuestion;
    submit.textContent = button;
    code.closest('.form-group').hidden = code.disabled = !askQuestion;
    if (askQuestion) {
        el('studentAccessCodeLabel').textContent = 'Your answer';
        code.type = 'password';
        code.autocomplete = 'off';
        code.setAttribute('aria-describedby', prompt.id);
        code.maxLength = 180;
    }
    if (emailLink) {
        history.replaceState(null, '', location.pathname + location.search);
        username.value = link.get('username') || '';
        username.readOnly = true;
    }
    for (const field of [passphrase, confirmation]) {
        field.closest('.form-group').hidden = field.disabled = !changesPassword;
    }
    if (askQuestion) showQuestion();
    changeUsername.addEventListener('click', () => {
        if (busy) return;
        showQuestion();
        message('');
        username.focus();
        username.select();
    });

    function message(text, warning = false) {
        el('studentAccessStatus').textContent = text;
        el('studentAccessStatus').classList.toggle('error', warning);
    }
    const availability = el('studentAccessAvailability');
    const retry = el('studentAccessRetry');
    const availabilityText = el('studentAccessAvailabilityText');
    async function check() {
        retry.disabled = true;
        availabilityText.textContent = 'Connecting to student account recovery…';
        const config = await studentAccessConfiguration();
        if (!active) return;
        const missingLink = emailLink && (!username.value || !link.get('code'));
        ready = Boolean(config?.selfSignup && (!requestEmail || config.guardianMail) && !missingLink);
        form.inert = submit.disabled = !ready;
        availability.hidden = ready;
        availability.dataset.state = ready ? 'ready' : 'unavailable';
        availabilityText.textContent = missingLink ? 'Open the full link from the email. If it expired, ask for a new email.'
            : requestEmail && config && !config.guardianMail ? 'Email recovery is unavailable in this preview.'
                : 'Student recovery is unavailable right now. Try again in a moment.';
        retry.hidden = ready || missingLink;
        retry.disabled = false;
    }
    retry.addEventListener('click', check);
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!ready || busy || !form.reportValidity()) return;
        if (changesPassword && (!askQuestion || step === 3) && passphrase.value !== confirmation.value) {
            message('Your passwords don’t match.', true);
            confirmation.focus();
            return;
        }
        busy = submit.disabled = true;
        message('Please wait…');
        try {
            const { studentAccessRequest } = await import('./student-access-client.js');
            if (askQuestion && step === 1) {
                const submitted = username.value.trim();
                const result = await studentAccessRequest({ action: 'question-prompt', username: submitted });
                if (!active) return;
                if (submitted !== username.value.trim()) {
                    message('Your username changed. Select Continue to check it again.', true);
                    return;
                }
                if (!result?.question || !Array.from(question.options).some(option => option.value === result.question)) {
                    throw new Error('Recovery question unavailable');
                }
                showQuestion(result.question);
                message('');
                code.focus();
                return;
            }
            if (askQuestion && step === 2) {
                const result = await studentAccessRequest({ action: 'question-verify', username: username.value,
                    question: selectedQuestion, code: code.value });
                if (!active) return;
                showQuestion(selectedQuestion, result.ticket);
                message('');
                passphrase.focus();
                return;
            }
            const data = { action: mode, ...Object.fromEntries(new FormData(form)) };
            if (askQuestion) data.ticket = ticket;
            if (emailLink) data.code = link.get('code');
            if (changesPassword) data.recoveryRequestId = requestId;
            await studentAccessRequest(data);
            if (!active) return;
            if (requestEmail) {
                message('If there’s a parent or guardian email on this account, they’ll get a link. Check the spam folder too. If they just confirmed their email, request a new link to reset the password.');
            } else if (confirmEmail) {
                link.delete('code');
                el('studentAccessDescription').textContent = 'Email confirmed. The student can now ask for a password reset link.';
                form.hidden = true;
            } else {
                link?.delete('code');
                form.reset();
                form.hidden = el('studentAccessHelp').hidden = true;
                el('studentRecoveryProgress').hidden = true;
                el('studentSelfRecoverySuccess').hidden = false;
                el('studentSelfRecoveryTitle').focus();
            }
        } catch (error) {
            if (!active) return;
            const status = error.code?.split('/').at(-1);
            if (askQuestion && step === 1 && ['permission-denied', 'invalid-argument'].includes(status)) {
                message('We couldn’t find a recovery question for that username. Check the spelling or try another way to reset your password.', true);
                username.focus();
                username.select();
                return;
            }
            message(['resource-exhausted', 'invalid-argument', 'failed-precondition'].includes(status) ? error.message
                : status === 'permission-denied' && askQuestion ? (step === 3
                    ? 'This reset step expired. Select Change username to start again.'
                    : 'Check your answer and try again.')
                    : status === 'permission-denied' && emailLink ? 'This link is invalid or expired. Ask for a new email.'
                        : 'We couldn’t finish. Try again in a moment.', true);
        } finally {
            if (active) busy = submit.disabled = false;
        }
    });
    window.addEventListener('pagehide', () => {
        active = false;
        ticket = undefined;
        link?.delete('code');
        form.reset();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
    await check();
}
