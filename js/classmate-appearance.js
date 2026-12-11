import { auth, db } from './firebase-config.js';
import { doc, runTransaction } from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';

const rosterEntry = (classId, uid) => doc(db, 'classes', classId, 'classmates', uid);

async function readAppearance(transaction, uid) {
    const profile = (await transaction.get(doc(db, 'users', uid))).data();
    const cosmetics = await transaction.get(doc(db, 'studentCosmetics', uid));
    return {
        level: Number.isSafeInteger(profile?.level) && profile.level > 0 ? Math.min(profile.level, 10000) : 1,
        displayName: [profile?.displayName, profile?.firstName, profile?.name]
            .find(name => typeof name === 'string' && name.trim())?.trim().slice(0, 60),
        avatarId: profile?.avatarId || '',
        frameId: cosmetics.data()?.frameId || 'none'
    };
}

const dayMilliseconds = 86400000;
const manilaOffset = 8 * 3600000;
export const weeklyRankingStride = 10001;

export function leaderboardWeek(now = Date.now()) {
    const localDay = Math.floor((now + manilaOffset) / dayMilliseconds);
    const monday = localDay - (localDay + 3) % 7;
    const start = monday * dayMilliseconds - manilaOffset;
    const end = start + 7 * dayMilliseconds;
    const key = monday * weeklyRankingStride;
    return { start, end, key };
}

// The week and mission count share an indexed field so the query can sort a single week's entries.
export async function syncLeaderboardEntry(classId, uid, week, sharingAllowed) {
    const key = new TextEncoder().encode(JSON.stringify([classId, uid]));
    const digest = await crypto.subtle.digest('SHA-256', key);
    const suffix = Array.from(new Uint8Array(digest).slice(0, 3), byte => byte.toString(16).padStart(2, '0')).join('');
    return runTransaction(db, async transaction => {
        const score = (await transaction.get(doc(db, 'studentLeaderboardScores', uid))).data();
        const state = { total: score?.week === week.key ? score.total : 0 };
        if (!sharingAllowed || !score?.verifiedRankingKey || score.week !== week.key) return state;
        const entry = rosterEntry(classId, uid);
        const existing = (await transaction.get(entry)).data();
        const { displayName, avatarId, frameId, level } = await readAppearance(transaction, uid);
        if (auth.currentUser?.uid !== uid) throw Error('The student session changed.');
        const next = {
            displayName: displayName || existing?.displayName || 'Player ' + suffix.toUpperCase(),
            avatarId,
            frameId,
            level,
            verifiedRankingKey: score.verifiedRankingKey
        };
        if (!existing || Object.entries(next).some(([key, value]) => existing[key] !== value)) transaction.set(entry, next);
        return state;
    });
}

export function saveStudentAppearance(uid, target, changes) {
    return runTransaction(db, async transaction => {
        const slot = await transaction.get(doc(db, 'studentClassSlots', uid));
        const classId = slot.data()?.classId;
        let sharedEntry;
        if (classId) {
            const membership = await transaction.get(doc(db, 'classMembers', uid + '_' + classId));
            if (membership.data()?.status === 'active') {
                sharedEntry = await transaction.get(rosterEntry(classId, uid));
            }
        }
        // Existing name-only shares stay name-only until the student shares their look.
        const shared = sharedEntry?.data();
        const appearance = shared && 'avatarId' in shared ? await readAppearance(transaction, uid) : null;
        if (auth.currentUser?.uid !== uid) throw Error('The student session changed.');

        if (target === 'users') transaction.update(doc(db, target, uid), changes);
        else transaction.set(doc(db, target, uid), changes);

        if (appearance) {
            transaction.update(sharedEntry.ref, {
                avatarId: changes.avatarId ?? appearance.avatarId,
                frameId: changes.frameId ?? appearance.frameId
            });
        }
    });
}
