import { firebaseEnvironment } from './firebase-environment.js';

export const studentAccessEndpoint = 'https://lakbaypanahon-assessment.onrender.com';
let configuration;

async function readConfiguration() {
    if (firebaseEnvironment?.mode === 'emulator') {
        return firebaseEnvironment.studentAccess === true ? { emulator: true, selfSignup: true } : null;
    }
    const response = await fetch(studentAccessEndpoint + '/student-access-config', { signal: AbortSignal.timeout(75000) });
    if (!response.ok) return null;
    const config = await response.json();
    return config.enabled === true && typeof config.siteKey === 'string' && config.siteKey
        ? { siteKey: config.siteKey, selfSignup: config.selfSignup === true, guardianMail: config.guardianMail === true } : null;
}

export function studentAccessConfiguration() {
    configuration ??= readConfiguration().catch(() => null).then(config => {
        if (!config) configuration = undefined;
        return config;
    });
    return configuration;
}

export async function studentAccessAvailable() {
    return Boolean(await studentAccessConfiguration());
}
