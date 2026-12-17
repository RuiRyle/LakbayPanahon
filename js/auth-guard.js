// ==========================================
// LAKBAYPANAHON
// AUTHENTICATION AND ROLE GUARD
// ==========================================

import { mountStudentProfile, syncStudentProfileOwner } from "./student-profile.js";
import { findStudentClass } from "./student-class-client.js";
import { syncTeacherSignInEmail } from "./teacher-email-client.js";
import {maintenanceActive, mountMaintenanceControl, watchMaintenance} from './maintenance.js';
import {approvedTeacherName} from './teacher-application-policy.js?v=20261214-teacher-suffix';
import {
    auth,
    db
} from "./firebase-config.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js";

import {
    doc,
    getDocFromServer
} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js";


// ==========================================
// GET REQUIRED ROLE FROM PAGE
// ==========================================

const requiredRole =
    document.body.dataset.role;

function stopStudentShellAudio() {
    if (window.self === window.top) return;
    try { window.parent.LakbayStudentAudio?.stop(); } catch {}
}

// Keep student navigation inside a persistent shell so its audio player survives page changes.
const shouldUseStudentShell = requiredRole === "student" && window.self === window.top;
function redirectToStudentShell() {
    const currentFile = window.location.pathname.split("/").pop();
    const shellUrl = new URL("student-shell.html", window.location.href);
    shellUrl.searchParams.set("route", `${currentFile}${window.location.search}${window.location.hash}`);
    redirectPage(shellUrl.href);
}


// ==========================================
// CHECK AUTHENTICATION
// ==========================================

let guardGeneration = 0;
let guardSuspended = false;
let guardRedirecting = false;
let rejectingAccount = false;
let recoveryDialog;
let disposeWorkspaceNotifications;
let teacherIdentity;
function showTeacherIdentity(application, profile, isCurrent) {
    const header = document.querySelector('.teacher-topbar');
    if (!header) return;
    const name = approvedTeacherName(application, profile);
    const title = header.querySelector('.student-page-title-copy');
    if (title) title.dataset.teacherName = name;
    const link = document.createElement('a');
    link.className = 'teacher-identity';
    link.href = 'teacher-settings.html#account-profile';
    link.title = 'View profile · ' + name;
    link.setAttribute('aria-label', 'View profile for ' + name);
    link.innerHTML = '<span class="teacher-identity-avatar" aria-hidden="true"></span><span class="teacher-identity-copy"><strong></strong><small>Teacher</small></span>';
    link.querySelector('strong').textContent = name;
    const avatar = link.firstElementChild;
    avatar.textContent = Array.from(name.trim())[0]?.toUpperCase() || 'T';
    header.append(link);
    teacherIdentity = link;
    if (typeof profile.avatarId === 'string' && profile.avatarId && !profile.avatarId.includes('/')) {
        const initial = avatar.textContent;
        getDocFromServer(doc(db, 'avatars', profile.avatarId)).then(snapshot => {
            const item = snapshot.data();
            if (isCurrent() && avatar.textContent === initial && item?.status === 'active' &&
                item.kind === 'emoji' && typeof item.icon === 'string' && item.icon.length < 30) {
                avatar.textContent = item.icon;
            }
        }).catch(() => { /* The initial remains available offline. */ });
    }
}
let stopMaintenance;
let verifiedStudent = null;
let interfaceLanguage = document.body?.matches?.('.mission-quiz-web,.challenge-web-page') ? null : 'en';
let interfaceVersion = 0;

// Load the Filipino labels only for students who choose them. A slow import
// must never apply the previous student's preference to the next session.
async function showStudentLanguage(code) {
    const language = code === 'fil' ? 'fil' : 'en';
    document.documentElement.lang = language;
    if (language === interfaceLanguage) return;
    interfaceLanguage = language;
    const version = ++interfaceVersion;
    try {
        const {applyStudentInterface} = await import('./student-interface.js');
        if (interfaceVersion === version) applyStudentInterface(language);
    } catch {
        if (interfaceVersion === version) {
            interfaceLanguage = 'en';
            document.documentElement.lang = 'en';
        }
        console.warn('Student translations unavailable. Using English.');
    }
}
document.addEventListener('lakbay:language-saved', event => {
    if (verifiedStudent && verifiedStudent.user.uid === event.detail?.uid) {
        showStudentLanguage(event.detail.language);
    }
});
const studentAccessListeners = new Set();

export function onVerifiedStudentChange(listener) {
    studentAccessListeners.add(listener);
    if (verifiedStudent) listener(verifiedStudent);
    return () => studentAccessListeners.delete(listener);
}

function setVerifiedStudent(value) {
    if (verifiedStudent === value) return;
    verifiedStudent = value;
    showStudentLanguage(value?.profile.preferredLanguage);
    for (const listener of studentAccessListeners) listener(value);
}

function lockProtectedPage() {
    document.querySelector('.student-page-title-copy[data-teacher-name]')?.removeAttribute('data-teacher-name');
    teacherIdentity?.remove();
    teacherIdentity = undefined;
    stopMaintenance?.();
    stopMaintenance = undefined;
    disposeWorkspaceNotifications?.();
    disposeWorkspaceNotifications = undefined;
    document.body.classList.remove("authenticated");
    document.querySelectorAll(".student-app, .chapter-challenge-page, .teacher-shell").forEach(root => { root.inert = true; });
    setVerifiedStudent(null);
}
function redirectPage(destination) {
    if (guardSuspended || guardRedirecting) return;
    guardRedirecting = true;
    syncStudentProfileOwner(null);
    ++guardGeneration;
    lockProtectedPage();
    hideGuardRecovery();
    if (window.LakbayPageTransition) {
        window.LakbayPageTransition(destination, { replace: true });
        return;
    }
    window.location.replace(destination);
}
function hideGuardRecovery() {
    if (recoveryDialog?.open) recoveryDialog.close();
}
function showGuardRecovery(code) {
    if (!recoveryDialog) {
        recoveryDialog = document.createElement("dialog");
        recoveryDialog.className = "student-auth-recovery";
        recoveryDialog.setAttribute("aria-labelledby", "studentAuthRecoveryTitle");
        recoveryDialog.innerHTML = '<h1 id="studentAuthRecoveryTitle">Unable to check your account</h1><p>Your session is still signed in. Check your connection and try again.</p><button type="button">Try Again</button><a href="login.html">Return to Sign In</a>';
        recoveryDialog.addEventListener("cancel", event => event.preventDefault());
        recoveryDialog.querySelector("button").addEventListener("click", () => checkPageAccess(auth.currentUser));
        document.body.append(recoveryDialog);
    }
    const accessDenied = code === "permission-denied";
    recoveryDialog.querySelector("h1").textContent = accessDenied ? "Unable to confirm account access" : "Unable to check your account";
    recoveryDialog.querySelector("p").textContent = accessDenied
        ? "Try signing in again from the official LakbayPanahon site. If the problem continues, contact an administrator."
        : "Your session is still signed in. Check your connection and try again.";
    if (!recoveryDialog.open) recoveryDialog.showModal();
}
async function rejectAccount(generation, destination = "login.html") {
    // Auth callbacks during sign-out must not start a competing access check.
    rejectingAccount = true;
    stopStudentShellAudio();
    try {
        await signOut(auth);
    } catch (error) {
        console.error("Authentication guard sign-out failed:", error.code || "unknown");
    }
    if (generation === guardGeneration && !guardSuspended) redirectPage(destination);
}
async function checkPageAccess(user) {
    syncStudentProfileOwner(user?.uid || null);
    if (guardSuspended || guardRedirecting || rejectingAccount) return;
    const generation = ++guardGeneration;
    const isCurrent = () => !guardSuspended && !guardRedirecting && !rejectingAccount &&
        generation === guardGeneration && auth.currentUser === user;
    lockProtectedPage();
    hideGuardRecovery();
    if (!user) {
        stopStudentShellAudio();
        redirectPage("login.html");
        return;
    }
    try {
        // A previously cached active profile cannot authorize a protected page.
        const snapshot = await getDocFromServer(doc(db, "users", user.uid));
        if (!isCurrent()) return;
        if (snapshot.data()?.role !== 'admin') {
            const closed = await maintenanceActive();
            if (!isCurrent()) return;
            if (closed) {
                await rejectAccount(generation, 'login.html?reason=maintenance');
                return;
            }
            stopMaintenance = watchMaintenance(enabled => {
                    if (!enabled || !isCurrent() || window.self !== window.top) return;
                    lockProtectedPage();
                    void rejectAccount(generation, 'login.html?reason=maintenance');
            }, undefined, true);
        }
        if (requiredRole === "teacher" && snapshot.exists() && snapshot.data().role === "teacher" &&
            ["active", "pending"].includes(snapshot.data().status)) {
            const profile=snapshot.data();
            if(profile.status!=='active'||!Number.isSafeInteger(profile.teacherVerifiedRevision)||profile.teacherVerifiedRevision<1||user.emailVerified!==true){redirectPage('teacher-application.html');return;}
            const application=await getDocFromServer(doc(db,'teacherApplications',user.uid));
            if(!isCurrent())return;
            const approval=application.data();
            if(approval?.status!=='approved'||approval.revision!==profile.teacherVerifiedRevision||
                approval.emailVerified!==true){redirectPage('teacher-application.html');return;}
            if(approval.email!==user.email||profile.email!==user.email){
                await syncTeacherSignInEmail(user);
                if(!isCurrent())return;
            }
            showTeacherIdentity(approval, profile, isCurrent);
        }
        if (!snapshot.exists() || snapshot.data().status !== "active") {
            await rejectAccount(generation);
            return;
        }
        const profile = snapshot.data();
        if (!requiredRole || profile.role !== requiredRole) {
            if (profile.role !== "student") stopStudentShellAudio();
            redirectToCorrectDashboard(profile.role);
            return;
        }
        let classroom;
        if (profile.role === 'student') {
            classroom = await findStudentClass(user);
            if (!isCurrent()) return;
            if (!classroom?.active) {
                window.top.location.replace(new URL('student-shell.html', window.location.href).href);
                return;
            }
        }
        if (profile.role === 'admin') stopMaintenance = mountMaintenanceControl(user, isCurrent);
        document.body.classList.add("authenticated");
        document.querySelectorAll(".student-app, .chapter-challenge-page, .teacher-shell").forEach(root => { root.inert = false; });
        if (profile.role === "student") {
            mountStudentProfile(profile, classroom);
            setVerifiedStudent({user, profile, classId: classroom.classId, classJoinedAt: classroom.joinedAt?.toMillis() ?? null});
        } else if (document.querySelector('.teacher-topbar')) {
            void import('./student-notifications.js').then(({mountWorkspaceNotifications}) => {
                if (isCurrent()) disposeWorkspaceNotifications = mountWorkspaceNotifications(
                    document.querySelector('.teacher-topbar'), isCurrent, profile.role
                );
            }).catch(error => console.warn('Notifications unavailable', error.message));
        }
    } catch (error) {
        if (!isCurrent()) return;
        if (["unauthenticated", "auth/user-token-expired", "auth/invalid-user-token", "auth/user-disabled"].includes(error.code)) {
            await rejectAccount(generation, "login.html?reason=session-expired");
            return;
        }
        if (requiredRole === "student" || requiredRole === "teacher" || requiredRole === "admin") {
            lockProtectedPage();
            showGuardRecovery(error.code);
        } else {
            await rejectAccount(generation);
        }
    }
}
// A restored document must never reuse its old authorization or an in-flight read.
window.addEventListener("pagehide", () => {
    syncStudentProfileOwner(null);
    guardSuspended = true;
    ++guardGeneration;
    lockProtectedPage();
    hideGuardRecovery();
});
window.addEventListener("pageshow", event => {
    if (!event.persisted && !guardSuspended) return;
    guardSuspended = false;
    guardRedirecting = false;
    rejectingAccount = false;
    if (shouldUseStudentShell) redirectToStudentShell();
    else checkPageAccess(auth.currentUser);
});
lockProtectedPage();
if (shouldUseStudentShell) redirectToStudentShell();
else onAuthStateChanged(auth, () => checkPageAccess(auth.currentUser));

// ==========================================
// REDIRECT USER TO CORRECT DASHBOARD
// ==========================================

function redirectToCorrectDashboard(role) {

    switch (role) {

        case "student":

            redirectPage(
                window.self === window.top ? "student-shell.html" : "student-dashboard.html"
            );

            break;


        case "teacher":

            redirectPage(
                "teacher-dashboard.html"
            );

            break;


        case "admin":

            redirectPage(
                "admin-dashboard.html"
            );

            break;


        default:

            redirectPage(
                "login.html"
            );

    }

}
