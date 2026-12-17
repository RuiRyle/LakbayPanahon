import { auth, db } from "./firebase-config.js";
import {openNameForm, nameStatus, studentFullName, watchStudentName} from './student-names.js';
import { saveStudentAppearance } from "./classmate-appearance.js";
import { collection, getDocs, getDocsFromServer, getDocFromServer, doc, onSnapshot, updateDoc, serverTimestamp, query, where }
    from "https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js";

export let studentAvatars = [];
let catalogPromise = null;
export function validAvatarImage(value) {
    return typeof value === "string" && /^\/assets\/avatars\/[a-z0-9][a-z0-9-]*\.(png|webp|jpg)$/.test(value);
}
export function renderAvatarPortrait(element, avatar, initial = "S") {
    element.textContent = avatar?.kind === "emoji" && avatar.status === "active" ? avatar.icon : initial;
    element.classList.remove("has-avatar-portrait");
    if (avatar?.kind !== "image" || !validAvatarImage(avatar.imageUrl)) return;
    const image = document.createElement("img");
    image.src = avatar.imageUrl;
    image.alt = "";
    image.decoding = "async";
    image.className = "student-avatar-portrait";
    image.addEventListener("error", () => {
        if (image.parentNode === element) {
            element.textContent = initial;
            element.classList.remove("has-avatar-portrait");
        }
    }, {once:true});
    element.textContent = "";
    element.append(image);
    element.classList.add("has-avatar-portrait");
}
export function normalizeAvatarCatalog(documents) {
    return documents.filter(avatar => typeof avatar.id === "string" && avatar.id && !avatar.id.includes("/") &&
        typeof avatar.name === "string" && avatar.name.trim() &&
        ["active", "inactive"].includes(avatar.status) &&
        (avatar.kind === "initials" || avatar.kind === "emoji" && typeof avatar.icon === "string" && avatar.icon.trim() ||
            avatar.kind === "image" && validAvatarImage(avatar.imageUrl)))
        .map(avatar => ({...avatar, name: avatar.name.trim()}))
        .sort((a,b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.id.localeCompare(b.id));
}
export function loadAvatarCatalog(retry = false) {
    if (!catalogPromise || retry) {
        catalogPromise = getDocsFromServer(collection(db, "avatars")).then(snapshot => {
            studentAvatars = normalizeAvatarCatalog(snapshot.docs.map(item => ({...item.data(), id:item.id})));
            return studentAvatars;
        });
    }
    return catalogPromise;
}


export function profileChanges(values, currentProfile = {}) {
    const changes = {};
    const selected = values.avatarId || currentProfile.avatarId;
    if (selected && selected !== currentProfile.avatarId) {
        if (!studentAvatars.some(avatar => avatar.id === selected && avatar.status === "active")) throw new Error("Choose an available avatar from the list.");
        changes.avatarId = selected;
    }
    return changes;
}

let latestIdentity = null;
let profileXpPerLevel = null;

function renderProfileLearningStats(profile) {
    if (!document.getElementById("profileLearningStats")) return;
    const xp = Number.isSafeInteger(profile.xp) && profile.xp >= 0 ? profile.xp : 0;
    const derivedLevel = profileXpPerLevel ? Math.floor(xp / profileXpPerLevel) + 1 : 1;
    const level = Number.isSafeInteger(profile.level) && profile.level > 0 ? profile.level : derivedLevel;
    const streak = Number.isSafeInteger(profile.learningStreak) && profile.learningStreak > 0 ? profile.learningStreak : 0;
    const xpValue = document.getElementById("profilePageXp");
    const levelValue = document.getElementById("profilePageLevel");
    const streakValue = document.getElementById("profilePageStreak");
    const label = document.getElementById("profileLevelProgressLabel");
    const fill = document.getElementById("profileLevelProgressFill");
    const track = fill?.parentElement;
    if (xpValue) xpValue.textContent = xp.toLocaleString();
    if (levelValue) levelValue.textContent = String(level);
    if (streakValue) streakValue.textContent = String(streak);
    if (profileXpPerLevel && label && fill && track) {
        const insideLevel = xp % profileXpPerLevel;
        const percent = Math.round(insideLevel / profileXpPerLevel * 100);
        label.textContent = `${insideLevel.toLocaleString()} / ${profileXpPerLevel.toLocaleString()} XP toward the next level`;
        fill.style.width = `${percent}%`;
        track.setAttribute("aria-valuenow", String(percent));
    } else if (label) {
        label.textContent = "Finish missions to earn XP and level up.";
    }
}

async function loadProfileLearningStats(uid, isCurrent = () => auth.currentUser?.uid === uid) {
    const status = document.getElementById("profileStatsStatus");
    if (!document.getElementById("profileLearningStats")) return;
    const [progressResult] = await Promise.allSettled([
        getDocs(query(collection(db, "studentProgress"), where("userId", "==", uid)))
    ]);
    if (!isCurrent()) return;
    if (progressResult.status === "fulfilled") {
        const count = progressResult.value.docs.filter(item => item.data().completed === true).length;
        const missions = document.getElementById("profilePageMissions");
        if (missions) missions.textContent = count.toLocaleString();
    }
    if (latestIdentity) renderProfileLearningStats(latestIdentity);
    if (status) status.textContent = progressResult.status === "fulfilled"
        ? ""
        : "Your profile is available, but mission progress could not load right now.";
}

function renderHeaderXpProgress(profile) {
    const label = document.getElementById("topXpNext");
    const meter = document.getElementById("topXpProgress");
    if (!label || !meter) return;
    const xp = Number(profile.xp);
    const valid = Boolean(profileXpPerLevel && Number.isSafeInteger(xp) && xp >= 0);
    label.hidden = meter.hidden = !valid;
    if (!valid) return;
    const insideLevel = xp % profileXpPerLevel;
    const nextLevel = Math.floor(xp / profileXpPerLevel) + 2;
    label.textContent = `${(profileXpPerLevel - insideLevel).toLocaleString()} XP to Lv. ${nextLevel.toLocaleString()}`;
    meter.max = profileXpPerLevel;
    meter.value = insideLevel;
}

async function loadStudentXpPolicy(isCurrent) {
    try {
        const snapshot = await getDocFromServer(doc(db, "learningSettings", "progression"));
        if (!isCurrent() || !snapshot.exists()) return;
        const perLevel = snapshot.data().xpPerLevel;
        if (!Number.isSafeInteger(perLevel) || perLevel <= 0) return;
        profileXpPerLevel = perLevel;
        if (latestIdentity) {
            renderHeaderXpProgress(latestIdentity);
            renderProfileLearningStats(latestIdentity);
        }
    } catch {
        // Total XP remains available when the level policy is unavailable.
    }
}

function applyStudentIdentity(profile) {
    const firstName = String(profile.firstName || profile.name || "Student");
    const avatar = studentAvatars.find(item => item.id === profile.avatarId);
    const createdAt = profile.createdAt?.toDate?.();
    const memberSince = createdAt && Number.isFinite(createdAt.getTime())
        ? createdAt.toLocaleDateString("en-PH", {month:"long", year:"numeric"}) : "Not available";
    const pageFields={profilePageName:[profile.firstName||profile.name,profile.middleName,profile.lastName,profile.nameSuffix].filter(Boolean).join(' ')||'Student',profilePageFirstName:profile.firstName||'Not provided',profilePageMiddleName:profile.middleName||'Not provided',profilePageLastName:profile.lastName||'Not provided',profilePageEmail:profile.email||'Not available',profilePageMemberSince:memberSince};
    for(const [id,value] of Object.entries(pageFields)){const element=document.getElementById(id);if(element)element.textContent=value||'Not provided';}
    const username=document.getElementById('profilePageUsername');
    if(username){
        username.textContent=profile.username||'';
        username.parentElement.hidden=!profile.username;
        const email=document.getElementById('profilePageEmail');
        email.parentElement.hidden=!profile.email;
        email.closest('section').querySelector('.profile-account-note').hidden=!profile.email;
    }
    const suffix = document.getElementById('profilePageSuffix');
    if (suffix) {
        suffix.textContent = profile.nameSuffix || '';
        suffix.parentElement.hidden = !profile.nameSuffix;
    }
    renderProfileLearningStats(profile);
    for (const id of ["topStudentName", "studentFirstName"]) {
        const element = document.getElementById(id);
        if (element) element.textContent = firstName;
    }
    const xp = Number(profile.xp);
    const topXp = document.getElementById("topXp");
    if (topXp && Number.isSafeInteger(xp) && xp >= 0) {
        topXp.textContent = `${xp.toLocaleString()} XP`;
    }
    renderHeaderXpProgress(profile);
    const level = Number(profile.level);
    const topLevel = document.getElementById("topStudentLevel");
    if (topLevel && Number.isSafeInteger(level) && level > 0) {
        topLevel.textContent = `Level ${level}`;
    }
    document.querySelectorAll("#profileAvatar, [data-student-avatar]:not(.student-profile-preview)").forEach(element => {
        renderAvatarPortrait(element, avatar, Array.from(firstName)[0].toUpperCase());
    });
}

export async function renderStudentIdentity(profile, isCurrent = () => true) {
    if (!isCurrent()) return;
    latestIdentity = profile;
    const uid = auth.currentUser?.uid;
    applyStudentIdentity(profile);
    try {
        await loadAvatarCatalog();
        if (isCurrent() && auth.currentUser?.uid === uid) applyStudentIdentity(latestIdentity);
    } catch (error) { console.warn("Avatar catalog unavailable:", error.message); }
}

export function needsProfileSetup(profile) {
    return !profile.profileSetupCompletedAt && !profile.profileSetupDismissedAt;
}

const studentPageTitles = {
    "student-dashboard.html": "Home",
    "my-journey.html": "My Journey",
    "chapters.html": "Chapter Map",
    "era.html": "Era Overview",
    "mission.html": "Mission Journey",
    "story.html": "Lesson",
    "quiz.html": "Mission Quiz",
    "practice.html": "Adaptive Practice",
    "chapter-challenge.html": "Chapter Challenge",
    "my-class.html": "My Class",
    "history-timeline.html": "Historical Timeline",
    "journey-finale.html": "Journey Finale",
    "achievements.html": "Discovery Museum",
    "my-profile.html": "My Profile",
    "bayani-ai.html": "Bayani AI",
    "settings.html": "Settings"
};

const studentNavigationTargets = {
    "journey-finale.html": "my-journey.html",
    "student-dashboard.html": "student-dashboard.html",
    "my-journey.html": "my-journey.html",
    "chapters.html": "chapters.html",
    "era.html": "chapters.html",
    "mission.html": "chapters.html",
    "story.html": "chapters.html",
    "quiz.html": "chapters.html",
    "practice.html": "my-journey.html",
    "chapter-challenge.html": "chapters.html",
    "my-class.html": "my-class.html",
    "history-timeline.html": "my-journey.html",
    "achievements.html": "achievements.html",
    "my-profile.html": "my-profile.html",
    "bayani-ai.html": "bayani-ai.html",
    "settings.html": "settings.html"
};

const studentNavigationIcons = {
    "history-timeline.html": '<path d="M5 3v18M5 6h14M5 12h10M5 18h14"/>',
    "student-dashboard.html": '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1Z"/>',
    "my-journey.html": '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5Z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h6"/>',
    "chapters.html": '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.1 4.9-4.9 2.1 2.1-4.9Z"/>',
    "my-class.html": '<path d="M3 20h18M5 20V8l7-4 7 4v12M9 20v-6h6v6M8 10h.01M12 10h.01M16 10h.01"/>',
    "bayani-ai.html": '<path d="M12 3 9.5 10.5 4 13l5.5 2.5L12 21l2.5-5.5L20 13l-5.5-2.5Z"/><path d="m19 3 .8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8Z"/>',
    "achievements.html": '<path d="M8 4h8v5a4 4 0 0 1-8 0ZM12 13v5m-4 3h8m-4-3a4 4 0 0 0 4 3M8 6H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4"/>',
    "my-profile.html": '<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
    "settings.html": '<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/><path d="m19.4 13.5 1.1.8-1.1 1.9-1.3-.5a7.8 7.8 0 0 1-1.5.9l-.2 1.4h-2.2l-.3-1.4a7.8 7.8 0 0 1-1.7 0l-.8 1.2-1.9-1.1.5-1.3a7.8 7.8 0 0 1-.9-1.5l-1.4-.2v-2.2l1.4-.3a7.8 7.8 0 0 1 0-1.7L7.9 8.7 9 6.8l1.3.5a7.8 7.8 0 0 1 1.5-.9l.2-1.4h2.2l.3 1.4a7.8 7.8 0 0 1 1.7 0l.8-1.2 1.9 1.1-.5 1.3a7.8 7.8 0 0 1 .9 1.5l1.4.2v2.2l-1.4.3a7.8 7.8 0 0 1 0 1.7Z"/>',
    logout: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>'
};

function renderStudentNavIcon(element, path) {
    if (!element || !path) return;
    element.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
    element.setAttribute("aria-hidden", "true");
}

function makeStudentXpPill() {
    const pill = document.createElement("div");
    pill.className = "xp-pill student-xp-pill";
    pill.setAttribute("role", "group");
    pill.setAttribute("aria-label", "Total experience points");

    const icon = document.createElement("span");
    icon.className = "student-xp-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = '<svg viewBox="0 0 24 24"><path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L2.9 9.4l6.3-.9L12 2.8Z"/></svg>';

    const copy = document.createElement("span");
    copy.className = "student-xp-copy";
    const value = document.createElement("strong");
    value.id = "topXp";
    value.textContent = "0 XP";
    const next = document.createElement("small");
    next.id = "topXpNext";
    next.hidden = true;
    const meter = document.createElement("progress");
    meter.id = "topXpProgress";
    meter.hidden = true;
    meter.setAttribute("aria-hidden", "true");
    copy.append(value, next, meter);
    pill.append(icon, copy);
    return pill;
}

function makeStudentProfileButton() {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "profileButton";
    button.className = "profile-button student-topbar-profile";

    const avatar = document.createElement("span");
    avatar.className = "profile-avatar";
    avatar.id = "profileAvatar";
    avatar.textContent = "S";

    const info = document.createElement("span");
    info.className = "profile-info";
    info.innerHTML = '<strong id="topStudentName">Student</strong><span id="topStudentLevel">Level 1</span>';

    const indicator = document.createElement("span");
    indicator.className = "student-profile-indicator";
    indicator.setAttribute("aria-hidden", "true");
    indicator.textContent = "⌄";
    button.append(avatar, info, indicator);
    return button;
}

function normalizeStudentTopbar(profile) {
    const topbar = document.querySelector(".topbar");
    if (!topbar) return;

    const page = window.location.pathname.split("/").pop();
    const pageTitle = studentPageTitles[page];
    const title = topbar.querySelector(".topbar-title");
    if (title && pageTitle) {
        const icon = document.createElement("span");
        icon.className = "student-page-title-icon";
        icon.setAttribute("aria-hidden", "true");
        const atlasIcon = studentNavigationIcons[page] || studentNavigationIcons[studentNavigationTargets[page]];
        renderStudentNavIcon(icon, atlasIcon || studentNavigationIcons["my-journey.html"]);
        const titleCopy = document.createElement("span");
        titleCopy.className = "student-page-title-copy";
        const kicker = document.createElement("small");
        kicker.textContent = "LEARNING SPACE";
        const heading = document.createElement("strong");
        heading.textContent = pageTitle;
        titleCopy.append(kicker, heading);
        title.replaceChildren(icon, titleCopy);
        title.classList.add("student-page-title");
    }

    let actions = topbar.querySelector(".topbar-actions");
    if (!actions) {
        actions = document.createElement("div");
        actions.className = "topbar-actions";
        topbar.append(actions);
    }
    const homeAction = Array.from(topbar.children).find(element =>
        element.matches('a.text-button[href="student-dashboard.html"]')
    );
    if (homeAction) actions.prepend(homeAction);

    let xpPill = actions.querySelector(".xp-pill");
    if (!xpPill) {
        xpPill = makeStudentXpPill();
        actions.prepend(xpPill);
    } else {
        const replacement = makeStudentXpPill();
        xpPill.replaceWith(replacement);
        xpPill = replacement;
    }
    xpPill.classList.add("student-xp-pill");
    xpPill.setAttribute("role", "group");
    xpPill.setAttribute("aria-label", "Total experience points");
    if (homeAction) xpPill.before(homeAction);

    const xpValue = xpPill.querySelector("#topXp");
    const xp = Number(profile?.xp);
    if (xpValue && Number.isSafeInteger(xp) && xp >= 0) {
        xpValue.textContent = `${xp.toLocaleString()} XP`;
    }

    let profileButton = topbar.querySelector("#profileButton");
    if (!profileButton) {
        profileButton = makeStudentProfileButton();
        actions.append(profileButton);
    } else if (!actions.contains(profileButton)) {
        actions.append(profileButton);
    }
    profileButton.classList.add("student-topbar-profile");
    profileButton.setAttribute("aria-haspopup", "dialog");
    profileButton.setAttribute("aria-label", "Edit my profile and avatar");

    let avatar = profileButton.querySelector("#profileAvatar");
    if (!avatar) {
        avatar = document.createElement("span");
        avatar.className = "profile-avatar";
        avatar.id = "profileAvatar";
        avatar.textContent = "S";
        profileButton.prepend(avatar);
    }
    let info = profileButton.querySelector(".profile-info");
    if (!info) {
        info = document.createElement("span");
        info.className = "profile-info";
        profileButton.append(info);
    }
    if (!info.querySelector("#topStudentName")) {
        const name = info.querySelector("strong") || document.createElement("strong");
        name.id = "topStudentName";
        if (!name.textContent.trim()) name.textContent = "Student";
        info.prepend(name);
    }
    if (!info.querySelector("#topStudentLevel")) {
        const level = info.querySelector("span") || document.createElement("span");
        level.id = "topStudentLevel";
        if (!level.textContent.trim()) level.textContent = "Level 1";
        info.append(level);
    }
    if (!profileButton.querySelector(".student-profile-indicator")) {
        const indicator = document.createElement("span");
        indicator.className = "student-profile-indicator";
        indicator.setAttribute("aria-hidden", "true");
        indicator.textContent = "⌄";
        profileButton.append(indicator);
    }
}

function normalizeStudentNavigation() {
    const sidebar = document.querySelector(".sidebar-nav");
    if (!sidebar) return;
    sidebar.setAttribute("aria-label", "Student navigation");

    let profileEntry = sidebar.querySelector(".student-profile-nav");
    if (!profileEntry) {
        profileEntry = document.createElement("a");
        profileEntry.href = "my-profile.html";
        profileEntry.className = "nav-link student-profile-nav";
        const icon = document.createElement("span");
        icon.className = "nav-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg>';
        const label = document.createElement("span");
        label.textContent = "My Profile";
        profileEntry.append(icon, label);
    }

    const currentPage = window.location.pathname.split("/").pop();
    const activeTarget = studentNavigationTargets[currentPage];
    const firstLayout = !sidebar.classList.contains("atlas-navigation");
    if (firstLayout) {
        sidebar.querySelector('a[href="history-timeline.html"]')?.remove();
        sidebar.append(profileEntry);
        const groups = [
            ["Explore History", ["student-dashboard.html", "chapters.html", "my-journey.html"]],
            ["Learning Support", ["bayani-ai.html", "my-class.html"]],
            ["My Account", ["achievements.html", "my-profile.html", "settings.html"]]
        ];
        const sections = document.createDocumentFragment();
        for (const [label, pages] of groups) {
            const group = document.createElement("div");
            group.className = "atlas-nav-group";
            group.setAttribute("role", "group");
            group.setAttribute("aria-label", label);
            const heading = document.createElement("span");
            heading.className = "atlas-nav-heading";
            heading.textContent = label;
            heading.setAttribute("aria-hidden", "true");
            group.append(heading);
            for (const page of pages) {
                const link = sidebar.querySelector('a[href="' + page + '"]');
                if (link) group.append(link);
            }
            if (group.childElementCount > 1) sections.append(group);
        }
        sidebar.prepend(sections);
        sidebar.classList.add("atlas-navigation");
    }

    const linksByPage = new Map();
    for (const link of sidebar.querySelectorAll("a.nav-link[href]")) {
        const target = new URL(link.href, window.location.href).pathname.split("/").pop();
        linksByPage.set(target, link);
        const isCurrent = target === activeTarget;
        renderStudentNavIcon(link.querySelector(".nav-icon"), studentNavigationIcons[target]);
        link.classList.toggle("active", isCurrent);
        if (isCurrent) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
    renderStudentNavIcon(sidebar.querySelector(".logout-button .nav-icon"), studentNavigationIcons.logout);
    if (!firstLayout || !linksByPage.has(activeTarget)) return;
    try {
        const key = "lakbay.student.sidebar-page";
        const previous = linksByPage.get(sessionStorage.getItem(key));
        sessionStorage.setItem(key, activeTarget);
        const active = linksByPage.get(activeTarget);
        if (previous && previous !== active) {
            const distance = previous.getBoundingClientRect().top - active.getBoundingClientRect().top;
            if (distance) {
                active.style.setProperty("--atlas-marker-origin", distance + "px");
                active.classList.add("atlas-marker-arriving");
            }
        }
    } catch {
        // The active link still works when session storage is unavailable.
    }
}

let profileSession = null;
// The access guard owns authentication. Invalidate here before it awaits a new account read.
export function syncStudentProfileOwner(uid) {
    if (!profileSession || profileSession.uid === uid) return;
    const previous = profileSession;
    profileSession = null;
    previous.dispose();
    latestIdentity = null;
    profileXpPerLevel = null;
    renderHeaderXpProgress({});
    for (const id of ['profilePageName','profilePageUsername','profilePageFirstName','profilePageMiddleName','profilePageLastName','profilePageEmail','profilePageMemberSince','profilePageXp','profilePageLevel','profilePageStreak','profilePageMissions','profileLevelProgressLabel','profileStatsStatus','topStudentName','studentFirstName','topXp','topStudentLevel']) {
        const element = document.getElementById(id);
        if (element) element.textContent = '';
    }
    document.querySelectorAll('#profileAvatar,[data-student-avatar]').forEach(element => {
        element.replaceChildren();
        element.classList.remove('has-avatar-portrait');
    });
    const fill = document.getElementById('profileLevelProgressFill');
    if (fill) { fill.style.width = '0%'; fill.parentElement?.removeAttribute('aria-valuenow'); }
    const setup = document.getElementById('studentProfileSetup');
    if (setup) setup.hidden = true;
}
export function mountStudentProfile(initialProfile, classroom) {
    if (document.body.dataset.role !== "student" || !auth.currentUser) return;
    const uid = auth.currentUser.uid;
    syncStudentProfileOwner(uid);
    if (profileSession) return;
    const session = {uid, dispose: () => {}};
    profileSession = session;
    const isCurrent = () => profileSession === session && auth.currentUser?.uid === uid;
    const events = new AbortController();
    const listen = (node, type, handler) => node?.addEventListener(type, handler, {signal:events.signal});
    let profile = initialProfile;
    normalizeStudentTopbar(profile);
    normalizeStudentNavigation();
    if (document.getElementById("topXpProgress") || document.getElementById("profileLearningStats")) loadStudentXpPolicy(isCurrent);
    if (document.getElementById("profileLearningStats")) loadProfileLearningStats(uid, isCurrent);
    let saving = false;
    let dismissing = false;
    const setupPrompt = document.getElementById("studentProfileSetup");
    const setupStatus = document.getElementById("studentSetupStatus");
    const dismissSetup = document.getElementById("dismissStudentSetup");
    function refreshSetupPrompt() {
        if (!isCurrent()) return;
        if (setupPrompt) setupPrompt.hidden = !needsProfileSetup(profile);
    }
    refreshSetupPrompt();
    const dialog = document.createElement("dialog");
    dialog.className = "student-profile-dialog";
    dialog.setAttribute("aria-labelledby", "studentProfileTitle");
    dialog.innerHTML = `
        <form id="studentProfileForm">
            <div class="student-profile-heading">
                <div class="student-profile-preview" data-student-avatar aria-hidden="true"></div>
                <div class="student-saved-name"><h2 id="studentProfileTitle">My Profile</h2><strong></strong>
                    <span class="profile-avatar-state" aria-live="polite"></span>
                </div>
                <button type="button" class="student-profile-close" aria-label="Close profile">&times;</button>
            </div>
            <div class="profile-editor-scroll">
            <fieldset class="student-profile-fields">
                <legend class="student-profile-sr-only">Account details</legend>
                <div class="profile-login"><span class="profile-login-label">Username</span><strong></strong></div>
                <button type="button" data-fix-name>Fix my name</button>
                <p role="status" data-name-status></p>
            </fieldset>
            <fieldset class="student-avatar-picker"><legend>Choose your avatar</legend><p class="student-profile-intro">Pick an avatar to try it out. Save it to use it across LakbayPanahon.</p><div class="student-avatar-grid"></div><p id="avatarCatalogStatus" aria-live="polite"></p><button type="button" id="retryAvatarCatalog" hidden>Try again</button></fieldset>
            </div>
            <p id="studentProfileStatus" class="student-profile-status" role="status" aria-live="polite"></p>
            <div class="student-profile-actions">
                <button type="button" class="student-profile-cancel">Cancel</button>
                <button type="submit">Save avatar</button>
            </div>
        </form>`;
    document.body.append(dialog);
    const savedDialog = document.createElement("dialog");
    savedDialog.className = "student-profile-saved-dialog";
    savedDialog.setAttribute("aria-labelledby", "studentProfileSavedTitle");
    savedDialog.innerHTML = `
        <div class="student-profile-saved-content" role="status" aria-live="polite">
            <span class="student-profile-saved-icon" aria-hidden="true">&#10003;</span>
            <p class="eyebrow">PROFILE UPDATED</p>
            <h2 id="studentProfileSavedTitle">Changes saved</h2>
            <p>Your profile and avatar are up to date. You are ready to continue your learning journey.</p>
            <button type="button" class="begin-mission-button">Continue</button>
        </div>`;
    document.body.append(savedDialog);
    const savedDone = savedDialog.querySelector("button");
    const form = dialog.querySelector("form");
    const account=document.getElementById('profileAccount');
    if(account){
        dialog.querySelector('.student-profile-fields').hidden=true;
        dialog.querySelector('[data-fix-name]').remove();
        const openDetails=()=>{
            if(location.hash==='#profileNameDetailsTitle'||location.hash==='#profileAccount'){
                account.open=true;
                account.scrollIntoView({block:'start'});
            }
        };
        listen(window,'hashchange',openDetails);openDetails();
        const awards=document.getElementById('profileAwardList');
        const showAwards=async()=>{
            if(!classroom?.classId){
                const title=document.createElement('strong');
                title.textContent='Your badges will appear here';
                const hint=document.createElement('p');
                hint.textContent='Join a class to receive badges from your teacher.';
                awards.replaceChildren(title,hint);
                return;
            }
            awards.textContent='Loading badges…';
            try{
                const [{renderRecognitionAwards},{loadStudentClassroomTeacherName}]=await Promise.all([
                    import('./student-feedback.js'),import('./student-class-client.js?v=20261214-approved-name')
                ]);
                if(!isCurrent())return;
                const teacherName=await loadStudentClassroomTeacherName({classId:classroom.classId});
                if(!isCurrent())return;
                awards.replaceChildren();
                renderRecognitionAwards(awards,{id:classroom.classId,teacherName},isCurrent);
            }catch{
                if(!isCurrent())return;
                const retry=document.createElement('button');retry.type='button';retry.textContent='Try loading badges again';
                retry.onclick=showAwards;awards.replaceChildren(retry);
            }
        };
        void showAwards();
    }
    const fixButtons = [dialog.querySelector('[data-fix-name]'), document.getElementById('profileFixName')].filter(Boolean);
    let nameDialog;
    function showNameStatus(text, pending) {
        for (const button of fixButtons) {
            button.hidden = pending;
            button.nextElementSibling.textContent = text;
        }
    }
    for (const button of fixButtons) listen(button, 'click', () => {
        nameDialog = openNameForm(profile, classroom, isCurrent, (values,result) => {
            if (result === 'pending') showNameStatus('Sent! Your teacher will check your name. Look for an update in Notifications.',true);
            else showNameStatus(nameStatus({status:result,name:values}),false);
        });
    });
    const stopName = watchStudentName(uid, classroom, request => {
        if (!isCurrent()) return;
        showNameStatus(nameStatus(request),request?.status === 'pending');
    }, () => showNameStatus('We couldn’t check your request. Reload the page to try again.',false));
    const status = dialog.querySelector("#studentProfileStatus");
    const grid = dialog.querySelector(".student-avatar-grid");
    const preview = dialog.querySelector(".student-profile-preview");
    const catalogStatus = dialog.querySelector("#avatarCatalogStatus");
    const retryCatalog = dialog.querySelector("#retryAvatarCatalog");
    let catalogReady = false;
    function selectedAvatarId() {
        return form.querySelector('input[name="avatarId"]:checked')?.value || profile.avatarId || "";
    }
    function refreshAvatarChoices() {
        const selection = selectedAvatarId();
        const active = studentAvatars.filter(avatar => avatar.status === "active");
        const current = studentAvatars.find(avatar => avatar.id === profile.avatarId);
        const choices = [...active];
        if (profile.avatarId && !active.some(avatar => avatar.id === profile.avatarId)) {
            choices.push(current?.kind === "emoji" ? {id:profile.avatarId, name:"Current initial", kind:"initials"} : current || {id:profile.avatarId, name:"Current avatar", kind:"initials"});
        }
        grid.replaceChildren();
        const defaultAvatar = active.find(avatar => avatar.isDefault === true);
        const selected = selection ? choices.some(avatar => avatar.id === selection) ? selection : profile.avatarId : defaultAvatar?.id;
        for (const avatar of choices) {
            const label = document.createElement("label");
            label.className = "student-avatar-choice";
            const radio = document.createElement("input");
            radio.type = "radio"; radio.name = "avatarId"; radio.value = avatar.id;
            radio.checked = avatar.id === selected;
            const icon = document.createElement("span");
            icon.className = "student-avatar-symbol"; icon.setAttribute("aria-hidden", "true");
            renderAvatarPortrait(icon, avatar, Array.from(profile.firstName || "Student")[0].toUpperCase());
            const name = document.createElement("span"); name.textContent = avatar.name;
            label.append(radio,icon,name); grid.append(label);
        }
        updatePreview();
    }
    async function refreshCatalog(retry = false) {
        catalogStatus.textContent = "Loading avatars...";
        retryCatalog.hidden = true;
        try {
            await loadAvatarCatalog(retry);
            if (!isCurrent()) return;
            catalogReady = true;
            refreshAvatarChoices();
            await renderStudentIdentity(profile, isCurrent);
            if (dialog.open) updatePreview();
            catalogStatus.textContent = studentAvatars.some(avatar => avatar.status === "active")
                ? "" : "No avatars are available. You can still ask to fix your name.";
        } catch (error) {
            if (!isCurrent()) return;
            catalogStatus.textContent = "Avatars could not load. You can still ask to fix your name.";
            retryCatalog.hidden = false;
        }
    }
    listen(retryCatalog, "click", () => refreshCatalog(true));
    const saveAvatar=form.querySelector('button[type=submit]');
    function updatePreview() {
        if (!isCurrent()) return;
        const avatar = studentAvatars.find(item => item.id === selectedAvatarId());
        renderAvatarPortrait(preview, avatar, Array.from(profile.firstName || "Student")[0].toUpperCase());
        const changed=Boolean(avatar && avatar.id!==profile.avatarId);
        const caption=form.querySelector('.profile-avatar-state');
        caption.textContent=changed?'Trying on · '+avatar.name:avatar?.name?'Current avatar · '+avatar.name:'';
        caption.dataset.preview=String(changed);
        saveAvatar.disabled=saving||!catalogReady||(!changed&&Boolean(profile.profileSetupCompletedAt));
        saveAvatar.textContent=saving?'Saving…':'Save avatar';
    }
    refreshCatalog();
    let profileOpener = null;
    let confirmingSave = false;
    function restoreProfileFocus() {
        if (!dialog.open && isCurrent() && profileOpener?.isConnected) profileOpener.focus({preventScroll:true});
    }
    listen(dialog, 'close', () => { if (!confirmingSave) restoreProfileFocus(); });
    listen(savedDone, "click", () => savedDialog.close());
    listen(savedDialog, "close", () => {
        confirmingSave = false;
        restoreProfileFocus();
    });
    function openProfile(event) {
        if (!isCurrent() || dialog.open) return;
        profileOpener = event?.currentTarget || document.activeElement;
        if (saving) { dialog.showModal(); return; }
        form.querySelector('.student-saved-name strong').textContent = studentFullName(profile);
        const login=form.querySelector('.profile-login');
        login.hidden=!(profile.email||profile.username);
        login.querySelector('strong').textContent=profile.email||profile.username||'';
        login.querySelector('.profile-login-label').textContent=profile.email?'Sign-in email':'Username';
        if (catalogReady) {
            grid.querySelectorAll("input").forEach(input => { input.checked = false; });
            refreshAvatarChoices();
        }
        status.textContent = "";
        updatePreview();
        dialog.showModal();
        form.querySelector('.profile-editor-scroll').scrollTop=0;
    }
    listen(document.getElementById("openStudentSetup"), "click", openProfile);
    document.querySelectorAll("[data-edit-profile]").forEach(button => listen(button, "click", openProfile));
    listen(dismissSetup, "click", async () => {
        if (dismissing || !needsProfileSetup(profile)) return;
        if (!isCurrent()) { setupStatus.textContent = "Sign in again to save this choice."; return; }
        dismissing = true; dismissSetup.disabled = true;
        setupStatus.textContent = "Saving your choice...";
        try {
            const timestamp = serverTimestamp();
            await updateDoc(doc(db,"users",uid), {profileSetupDismissedAt:timestamp,updatedAt:timestamp});
            if (!isCurrent()) return;
            profile = {...profile,profileSetupDismissedAt:timestamp};
            refreshSetupPrompt();
        } catch (error) {
            if (!isCurrent()) return;
            setupStatus.textContent = "We could not save this choice. Try again, or start your mission.";
        } finally { dismissing = false; if (isCurrent()) dismissSetup.disabled = false; }
    });
    listen(form, "input", updatePreview);
    dialog.querySelectorAll(".student-profile-close, .student-profile-cancel").forEach(button => {
        button.addEventListener("click", () => { dialog.close(); restoreProfileFocus(); });
    });
    listen(form, "submit", async event => {
        event.preventDefault();
        if (!isCurrent() || saving || saveAvatar.disabled || !form.reportValidity()) return;
        let changes;
        try {
            changes = profileChanges(Object.fromEntries(new FormData(form)), profile);
        } catch (error) { status.textContent = error.message; return; }
        saving = true;
        form.setAttribute('aria-busy','true');
        dialog.querySelectorAll("fieldset, button[type=submit]").forEach(element => { element.disabled = true; });
        saveAvatar.textContent='Saving…';
        status.textContent = "Saving your avatar...";
        try {
            const timestamp = serverTimestamp();
            const setup = profile.profileSetupCompletedAt ? {} : {profileSetupCompletedAt:timestamp};
            const savedProfile = { ...changes, ...setup, updatedAt: timestamp };
            if (changes.avatarId) await saveStudentAppearance(uid, "users", savedProfile);
            else await updateDoc(doc(db, "users", uid), savedProfile);
            if (!isCurrent()) return;
            profile = { ...profile, ...changes, ...setup };
            refreshSetupPrompt();
            renderStudentIdentity(profile, isCurrent);
            status.textContent = "";
            confirmingSave = true;
            dialog.close();
            savedDialog.showModal();
            savedDone.focus({ preventScroll: true });
        } catch (error) {
            if (!isCurrent()) return;
            console.error("Unable to save student profile:", error);
            status.textContent = error.code === "permission-denied"
                ? "Your profile could not be saved. Please ask for help and try again."
                : "We could not confirm that your changes were saved. Your edits are still here. Check your connection and try saving again.";
        } finally {
            saving = false;
            form.setAttribute('aria-busy','false');
            dialog.querySelectorAll("fieldset, button[type=submit]").forEach(element => { element.disabled = false; });
            updatePreview();
        }
    });
    let profileButton = document.getElementById("profileButton");
    if (!profileButton) {
        profileButton = document.createElement("button");
        profileButton.type = "button";
        profileButton.id = "profileButton";
        profileButton.className = "profile-button student-profile-entry";
        const avatar = document.createElement("span");
        avatar.className = "profile-avatar";
        avatar.dataset.studentAvatar = "";
        const text = document.createElement("span");
        text.textContent = "My Profile";
        profileButton.append(avatar, text);
        const container = document.querySelector(".topbar-actions, .topbar, .chapter-challenge-page");
        if (container) container.append(profileButton);
    }
    profileButton.setAttribute("aria-haspopup", "dialog");
    profileButton.setAttribute("aria-label", "Edit my profile and avatar");
    listen(profileButton, "click", openProfile);
    listen(document.getElementById("editProfileButton"), "click",openProfile);
    let disposeNotifications=()=>{};
    const route=location.pathname.split('/').pop();
    if(profileButton.closest('.topbar')&&!['quiz.html','chapter-challenge.html'].includes(route)){
        // Optional classroom updates must not delay profile or learning controls.
        void import('./student-notifications.js').then(({mountStudentNotifications})=>{
            if(isCurrent())disposeNotifications=mountStudentNotifications(profileButton,isCurrent,classroom);
        }).catch(error=>{if(isCurrent())console.warn('Class notifications unavailable:',error.message);});
    }
    renderStudentIdentity(profile, isCurrent);
    const stop = onSnapshot(doc(db, "users", uid), snapshot => {
        if (!snapshot.exists() || !isCurrent()) return;
        profile = snapshot.data();
        refreshSetupPrompt();
        // Keep an open form's draft intact while refreshing saved identity.
        renderStudentIdentity(profile, isCurrent);
        if (dialog.open) {
            form.querySelector('.student-saved-name strong').textContent = studentFullName(profile);
            updatePreview();
        }
    }, error => { if (isCurrent()) console.warn("Student profile refresh unavailable:", error); });
    session.dispose = () => {
        events.abort();
        stop();
        stopName();
        nameDialog?.close();
        if(account){account.open=false;document.getElementById('profileAwardList').replaceChildren();}
        disposeNotifications();
        for (const modal of [dialog, savedDialog]) {
            if (modal.open) modal.close();
            modal.querySelector('form')?.reset();
            modal.remove();
        }
        profile = {};
        profileOpener = null;
    };
}
