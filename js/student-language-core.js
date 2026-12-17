// Student interface text only. Use textContent when displaying the result.
export const studentLanguages = Object.freeze({en: 'English', fil: 'Filipino'});
export const defaultLanguage = 'en';

function supported(code) {
    return typeof code === 'string' && Object.hasOwn(studentLanguages, code);
}

const tokens = /\{([a-zA-Z][a-zA-Z0-9_]*)\}/g;
const placeholders = text => [...new Set(text.match(tokens))].sort().join(',');

// Each feature can load its own small dictionary. English is the source of
// truth. A translation may reorder placeholders but must preserve them all.
export function translate(messages, code, key, values = {}) {
    const entry = Object.hasOwn(messages, key) ? messages[key] : null;
    const english = entry?.en;
    if (typeof english !== 'string' || !english.trim()) throw new Error('Missing English text for ' + key);
    const local = supported(code) && entry[code];
    const text = typeof local === 'string' && local.trim() &&
        placeholders(local) === placeholders(english) ? local : english;
    return text.replace(tokens, (_, name) => {
        if (!Object.hasOwn(values, name) || values[name] == null) throw new Error('Missing value for ' + name);
        return String(values[name]);
    });
}

export function createStudentLanguage(persist) {
    let session = null;
    let language = defaultLanguage;
    const listeners = new Set();

    function notify() {
        for (const listener of listeners) {
            try { listener(language); }
            catch (error) { console.error('Student language display failed', error); }
        }
    }

    function connect(student) {
        const profile = student?.profile;
        const active = student?.user?.uid && profile?.role === 'student' && profile.status === 'active';
        session = active ? {uid: student.user.uid, saving: false} : null;
        language = active && supported(profile.preferredLanguage) ? profile.preferredLanguage : defaultLanguage;
        notify();
    }

    async function save(code) {
        if (!supported(code)) throw new RangeError('Unsupported student language');
        const owner = session;
        if (!owner) throw new Error('A verified student is required');
        if (owner.saving) throw new Error('Language save in progress');
        if (code === language) return;
        owner.saving = true;
        try {
            await persist(owner.uid, code);
            if (owner !== session) throw new Error('Student session changed');
            language = code;
            notify();
        } finally {
            owner.saving = false;
        }
    }

    return {connect, save, current: () => language,
        text: (messages, key, values) => translate(messages, language, key, values),
        subscribe(listener) {
            listener(language);
            listeners.add(listener);
            return () => listeners.delete(listener);
        }
    };
}
