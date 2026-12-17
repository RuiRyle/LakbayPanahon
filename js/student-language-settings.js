import { onVerifiedStudentChange } from './auth-guard.js';
import { getStudentLanguage, saveStudentLanguage, studentLanguages, translate } from './student-language.js';

const messages = {
    heading: {en:'YOUR LANGUAGE', fil:'IYONG WIKA'},
    prompt: {en:'Which language would you like to use?', fil:'Anong wika ang gusto mong gamitin?'},
    help: {en:'Choose a language, then select Save language. Some lessons may still use English.', fil:'Pumili ng wika, tapos pindutin ang I-save ang wika. Maaaring Ingles pa rin ang ilang aralin.'},
    draft: {en:'Not saved yet', fil:'Hindi pa naka-save'},
    save: {en:'Save language', fil:'I-save ang wika'},
    saving: {en:'Saving…', fil:'Sine-save…'},
    current: {en:'Current language · {name}', fil:'Kasalukuyang wika · {name}'},
    saved: {en:'Language saved · {name}', fil:'Nai-save ang wika · {name}'},
    error: {en:'Couldn’t save. Check your connection and try again.', fil:'Hindi na-save. Suriin ang koneksyon at subukan ulit.'},
    retry: {en:'Try again', fil:'Subukan ulit'}
};

const form = document.getElementById('languageForm');
const fields = form.querySelector('fieldset');
const button = form.querySelector('button');
const status = document.getElementById('languageStatus');
let owner = null;
let saving = false;

function render(state = 'current') {
    const current = getStudentLanguage();
    const selected = form.elements.language.value;
    const words = key => translate(messages, current, key, {name:studentLanguages[current]});
    document.getElementById('languageEyebrow').textContent = words('heading');
    document.getElementById('languageEyebrow').lang = current;
    form.lang = current;
    document.getElementById('languagePrompt').textContent = words('prompt');
    document.getElementById('languageHelp').textContent = words('help');
    status.dataset.state = state;
    const draft = !saving && selected !== current;
    status.textContent = words(draft && state === 'current' ? 'draft' : state);
    document.querySelector('[data-view="language"]')?.classList.toggle('has-draft', draft);
    button.textContent = words(saving ? 'saving' : state === 'error' ? 'retry' : 'save');
    button.disabled = saving || selected === current;
    fields.disabled = !owner || saving;
    form.setAttribute('aria-busy', String(saving));
}

onVerifiedStudentChange(student => {
    owner = student;
    saving = false;
    form.elements.language.value = getStudentLanguage();
    render();
});

form.addEventListener('change', () => render());
form.addEventListener('submit', async event => {
    event.preventDefault();
    const choice = form.elements.language.value;
    if (!owner || saving || choice === getStudentLanguage()) return;
    const session = owner;
    saving = true;
    render('saving');
    let state;
    try {
        await saveStudentLanguage(choice);
        if (owner === session) document.dispatchEvent(new CustomEvent('lakbay:language-saved', {
            detail: {uid: session.user.uid, language: choice}
        }));
        state = 'saved';
    } catch {
        state = 'error';
    }
    if (owner !== session) return;
    saving = false;
    render(state);
    if (form.closest('[hidden]')) return;
    if (state === 'error') button.focus({preventScroll:true});
    else form.querySelector('input:checked').focus({preventScroll:true});
});

// Keep the original section URLs usable from bookmarks and browser history.
const settingsLinks = document.querySelector('.settings-section-links');
if (settingsLinks) {
    const views = {
        language: ['#language-settings'],
        device: ['.settings-storage-badge', '.settings-primary-column', '.settings-device-footer'],
        account: ['.settings-account-group', '#account-data-help']
    };
    function showSettingsView(navigated) {
        const target = document.getElementById(location.hash.slice(1));
        const selected = Object.keys(views).find(key => target?.closest(views[key].join(','))) || 'language';
        for (const [key,selectors] of Object.entries(views)) {
            for (const node of document.querySelectorAll(selectors.join(','))) node.hidden = key !== selected;
            const link = settingsLinks.querySelector('[data-view="'+key+'"]');
            if (key === selected) link.setAttribute('aria-current','location');
            else link.removeAttribute('aria-current');
        }
        document.querySelector('.settings-layout').hidden = selected === 'account';
        if (navigated || target) {
            const deep = target?.closest('#reading-settings,#account-data-help');
            (deep || settingsLinks).scrollIntoView({block:'start',behavior:'instant'});
            if (navigated && !deep) settingsLinks.querySelector('[aria-current]').focus({preventScroll:true});
        }
    }
    showSettingsView(false);
    window.addEventListener('hashchange', () => showSettingsView(true));
    settingsLinks.addEventListener('click', event => {
        const link = event.target.closest('a');
        if (link && link.hash === location.hash) {
            event.preventDefault();
            showSettingsView(true);
        }
    });
}
