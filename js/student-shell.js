import "./student-audio-host.js";
import {openNameForm} from './student-names.js';
import {maintenanceActive, watchMaintenance} from './maintenance.js';
import {studentRouteForPage, shellUrlForPage} from './student-shell-route.js';
import {auth, db} from './firebase-config.js';
import {findStudentClass, joinStudentClass, leaveStudentClass, watchStudentClassRequest, cancelStudentClassRequest} from './student-class-client.js';
import {onAuthStateChanged, signOut} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js';
import {doc, getDocFromServer} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';

const frame = document.getElementById("studentRouteFrame");
const loading = document.getElementById("shellLoading");
const recovery = document.getElementById('shellRecovery');
const loadingMessage = document.getElementById('shellLoadingMessage');
const compass = document.getElementById('shellLoadingCompass');
const retry = document.getElementById('shellRetry');
const joinScreen = document.getElementById('studentJoinScreen');
const joinTitle = document.getElementById('studentJoinTitle');
const joinIntro = document.getElementById('studentJoinIntro');
const joinForm = document.getElementById('studentJoinForm');
const joinCode = document.getElementById('studentJoinCode');
const joinButton = joinForm.querySelector('button[type="submit"]');
const joinStatus = document.getElementById('studentJoinStatus');
const signOutButton = document.getElementById('studentJoinSignOut');
const leaveEndedClass = document.getElementById('studentLeaveEndedClass');
const cancelRequest = document.getElementById('studentCancelClassRequest');
let stopWatchingRequest;
let nameDialog;
let stopMaintenance;
let disposeJoinNotifications;
let loadTimer;
let accessCheck = 0;
let joinOwner;
let mayLoadRoute = false;
let titleObserver;
let languageRevision = 0;
async function updateShellLanguage(language) {
    const revision = ++languageRevision;
    if (language !== 'fil' && document.documentElement.lang !== 'fil') return;
    try {
        const {applyStudentInterface} = await import('./student-interface.js');
        if (revision !== languageRevision) return;
        document.body.dataset.role = 'student';
        applyStudentInterface(language === 'fil' ? 'fil' : 'en');
        frame.title = language === 'fil' ? 'Pahina ng mag-aaral sa LakbayPanahon' : 'LakbayPanahon student workspace';
    } catch {
        console.warn('Student translations unavailable. Using English.');
    }
}
function showRecovery() {
    loading.hidden = false;
    recovery.hidden = false;
    if (compass) compass.hidden = true;
    frame.inert = true;
    loadingMessage.textContent = 'We could not open this learning page.';
    if (document.activeElement === frame || document.activeElement === document.body) retry.focus();
}
function startLoading() {
    clearTimeout(loadTimer);
    loading.hidden = false;
    recovery.hidden = true;
    if (compass) compass.hidden = false;
    frame.inert = true;
    loadingMessage.textContent = 'Opening your learning journey…';
    loadTimer = setTimeout(showRecovery, 20000);
}
const pagesDirectory = new URL(".", window.location.href);
const requestedRoute = new URLSearchParams(window.location.search).get("route") || "student-dashboard.html";
const routeUrl = new URL(studentRouteForPage(requestedRoute, pagesDirectory) || 'student-dashboard.html', pagesDirectory);

function syncCurrentRoute() {
    try {
        const nextUrl = shellUrlForPage(window.location.href, frame.contentWindow.location.href);
        if (nextUrl && nextUrl !== window.location.href) {
            window.history.replaceState(window.history.state, '', nextUrl);
        }
    } catch { /* Ignore frames outside the supported same-origin student pages. */ }
}

frame.addEventListener("load", () => {
    if (!mayLoadRoute) return;
    clearTimeout(loadTimer);
    try {
        const page = new URL(frame.contentWindow.location.href);
        if (page.href === 'about:blank') {
            loadTimer = setTimeout(showRecovery,20000);
            return;
        }
        if (page.origin !== pagesDirectory.origin || !frame.contentDocument ||
            frame.contentDocument.body?.hasAttribute('data-student-route-missing')) {
            showRecovery();
            return;
        }
        loading.hidden = true;
        frame.inert = false;
        const child = frame.contentDocument;
        const syncTitle = () => {
            if (!mayLoadRoute || frame.contentDocument !== child) return;
            const title = child.title.trim();
            if (title) document.title = title.includes('LakbayPanahon') ? title : title + ' | LakbayPanahon';
        };
        titleObserver?.disconnect();
        syncTitle();
        // The language module can finish loading after the frame's load event.
        titleObserver = new MutationObserver(syncTitle);
        titleObserver.observe(child.querySelector('title') || child.head, {childList:true, subtree:true, characterData:true});
        child.addEventListener('lakbay:language-saved', event => {
            if (mayLoadRoute && frame.contentDocument === child && auth.currentUser?.uid === event.detail?.uid) {
                void updateShellLanguage(event.detail.language);
            }
        });
        syncCurrentRoute();
        frame.contentWindow.addEventListener('hashchange', syncCurrentRoute);
        frame.contentWindow.addEventListener('popstate', syncCurrentRoute);
    } catch { showRecovery(); }
});
frame.addEventListener('error', () => {
    if (mayLoadRoute) { clearTimeout(loadTimer); showRecovery(); }
});

let pendingExit = null;
async function openStudentWorkspace(user) {
    if (user !== auth.currentUser) return;
    const request = ++accessCheck;
    ++languageRevision;
    titleObserver?.disconnect();
    nameDialog?.close();
    stopMaintenance?.();
    stopMaintenance = undefined;
    disposeJoinNotifications?.();
    disposeJoinNotifications = undefined;
    stopWatchingRequest?.();
    stopWatchingRequest = undefined;
    const current = () => request === accessCheck && auth.currentUser === user;
    mayLoadRoute = false;
    joinScreen.hidden = true;
    if (joinOwner !== user?.uid) joinCode.value = '';
    joinOwner = user?.uid;
    joinButton.disabled = false;
    joinCode.readOnly = false;
    cancelRequest.disabled = false;
    leaveEndedClass.disabled = false;
    joinStatus.textContent = '';
    joinStatus.dataset.state = 'notice';
    document.getElementById('joinFixName').hidden = true;
    cancelRequest.hidden = true;
    joinTitle.textContent = 'Join your class';
    joinIntro.textContent = 'Ask your teacher for your Grade 5 class code.';
    frame.hidden = true;
    frame.inert = true;
    frame.removeAttribute('src');
    if (!user) {
        window.location.replace(pendingExit || 'login.html');
        return;
    }
    pendingExit = null;
    startLoading();
    loadingMessage.textContent = 'Checking your class…';
    try {
        const account = (await getDocFromServer(doc(db, 'users', user.uid))).data();
        if (!current()) return;
        const endSession = async destination => {
            if (!current()) return;
            const ending = ++accessCheck;
            pendingExit = destination;
            clearTimeout(loadTimer);
            mayLoadRoute = false;
            frame.hidden = joinScreen.hidden = frame.inert = true;
            try { await signOut(auth); }
            catch {
                if (ending !== accessCheck) return;
                pendingExit = null;
                showRecovery();
                loadingMessage.textContent = 'Could not sign out. Please try again.';
                return;
            }
            if (ending === accessCheck && !auth.currentUser) window.location.replace(destination);
        };
        if (account?.role === 'teacher' && ['active','pending'].includes(account.status)) {
            window.location.replace(account.status === 'pending' ? 'teacher-application.html' : 'teacher-dashboard.html');
            return;
        }
        if (account?.role === 'admin' && account.status === 'active') {
            window.location.replace('admin-dashboard.html');
            return;
        }
        if (account?.role !== 'student' || account.status !== 'active') return endSession('login.html?reason=session-expired');
        // Use the verified account, never the previous student's browser preference.
        void updateShellLanguage(account.preferredLanguage);
        const maintenanceExit = () => endSession('login.html?reason=maintenance');
        const closed = await maintenanceActive();
        if (!current()) return;
        if (closed) return maintenanceExit();
        stopMaintenance = watchMaintenance(enabled => { if (enabled) void maintenanceExit(); });
        const classroom = await findStudentClass(user);
        if (!current()) return;
        if (!classroom?.active) {
            const initial = !classroom ? (await getDocFromServer(doc(db, 'classJoinRequests', user.uid))).data() : null;
            if (!current()) return;
            if (initial?.status === 'approved') {
                const approved = await findStudentClass(user);
                if (!current()) return;
                if (approved?.active) return openStudentWorkspace(user);
            }
            let lastStatus = initial?.status;
            const updateRequest = value => {
                const pending = value?.status === 'pending';
                joinForm.hidden = pending;
                const fix = document.getElementById('joinFixName');
                fix.hidden = pending;
                if (pending) nameDialog?.close();
                fix.onclick = () => {
                    nameDialog = openNameForm(account,null,current,values=>{
                        Object.assign(account,values);
                        joinStatus.textContent = 'Your name is saved. You can ask to join your class now.';
                    });
                };
                cancelRequest.hidden = !pending;
                joinTitle.textContent = pending ? 'Waiting for your teacher' : 'Join your class';
                joinIntro.textContent = pending ? 'Your class opens automatically when your teacher approves.' : 'Ask your teacher for your Grade 5 class code.';
                joinStatus.dataset.state = pending ? 'pending' : 'notice';
                joinStatus.textContent = pending ? 'Request sent'
                    : value?.status === 'declined' ? 'Your request was declined. Ask your teacher before trying again.' : '';
            };
            joinForm.hidden = Boolean(classroom);
            leaveEndedClass.hidden = !classroom;
            joinStatus.textContent = classroom ? 'Your previous class has ended. Leave it to join a new class. Your progress stays saved.' : '';
            leaveEndedClass.onclick = classroom ? async () => {
                leaveEndedClass.disabled = true;
                try {
                    await leaveStudentClass(classroom.classId);
                    if (current()) await openStudentWorkspace(user);
                } catch {
                    if (current()) joinStatus.textContent = 'Could not leave this class. Please try again.';
                } finally {
                    if (current()) leaveEndedClass.disabled = false;
                }
            } : null;
            if (!classroom) {
                updateRequest(initial);
                stopWatchingRequest = watchStudentClassRequest(user, value => {
                    if (!current()) return;
                    const previous = lastStatus;
                    lastStatus = value?.status;
                    if (lastStatus === 'approved' && previous !== 'approved') {
                        void openStudentWorkspace(user);
                    }
                    else updateRequest(value);
                }, () => { if (current()) joinStatus.textContent = 'Could not check your request. Reload this page to try again.'; });
            }
            clearTimeout(loadTimer);
            loading.hidden = true;
            joinScreen.hidden = false;
            void import('./student-notifications.js').then(({mountWorkspaceNotifications}) => {
                if (current()) disposeJoinNotifications = mountWorkspaceNotifications(joinScreen, current, 'student');
            }).catch(error => console.warn('Notifications unavailable', error.message));
            joinTitle.focus();
            return;
        }
        mayLoadRoute = true;
        frame.hidden = false;
        startLoading();
        const currentRoute = studentRouteForPage(new URLSearchParams(window.location.search).get('route') || '', pagesDirectory);
        frame.src = new URL(currentRoute || routeUrl.href, pagesDirectory).href;
    } catch {
        if (!current()) return;
        clearTimeout(loadTimer);
        showRecovery();
        loadingMessage.textContent = 'Could not check your class. Please try again.';
    }
}

joinForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (joinButton.disabled || joinScreen.hidden || joinForm.hidden || !auth.currentUser) return;
    const user = auth.currentUser;
    const version = accessCheck;
    joinButton.disabled = true;
    joinCode.readOnly = true;
    joinStatus.textContent = 'Checking your code…';
    try {
        await joinStudentClass(joinCode.value);
        if (auth.currentUser !== user || version !== accessCheck) return;
        joinCode.value = '';
        joinStatus.textContent = '';
        await openStudentWorkspace(user);
    } catch (error) {
        if (auth.currentUser !== user || version !== accessCheck) return;
        joinStatus.textContent = error.code === 'permission-denied'
            ? 'This code could not be used. Ask your teacher for the current code.'
            : error.code && error.code !== 'class/membership-unconfirmed'
                ? 'Could not join right now. Check your connection and try again.'
                : error.message;
    } finally {
        if (version === accessCheck) {
            joinButton.disabled = false;
            joinCode.readOnly = false;
        }
    }
});
cancelRequest.addEventListener('click', async () => {
    if (cancelRequest.disabled || cancelRequest.hidden || joinScreen.hidden || !auth.currentUser) return;
    const user = auth.currentUser, version = accessCheck;
    const current = () => user === auth.currentUser && version === accessCheck;
    cancelRequest.disabled = true;
    try { await cancelStudentClassRequest(); }
    catch { if (current() && !cancelRequest.hidden) joinStatus.textContent = 'Could not cancel your request. Please try again.'; }
    finally { if (current()) cancelRequest.disabled = false; }
});
signOutButton.addEventListener('click', async () => {
    signOutButton.disabled = true;
    try { await signOut(auth); }
    catch { joinStatus.textContent = 'Could not log out. Please try again.'; }
    finally { signOutButton.disabled = false; }
});
retry.addEventListener('click', () => openStudentWorkspace(auth.currentUser));
onAuthStateChanged(auth, openStudentWorkspace);
window.addEventListener('pageshow', event => {
    if (event.persisted) openStudentWorkspace(auth.currentUser);
});
