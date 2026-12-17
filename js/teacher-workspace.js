import {mountDeadlineCalendar} from './lakbay-calendar.js';
import {appAlert,appConfirm} from './app-dialog.js?v=20261215-class-limit';
import { reloadPage } from './route-navigation.js';
import { chapterArtworkFor } from './chapter-artwork.js';
async function confirmAdditionalReview(duplicates){return (await appConfirm(new Set(duplicates.map(row=>row.userId)).size+' selected student(s) already have a published review for this mission. Passing practice does not close a review. Create an additional review round? Existing reviews and explanations will be kept.'));}
import {auth} from './firebase-config.js';
import {watchTeacherNames,studentFullName,enrollmentTime,nameErrorMessage} from './student-names.js';
import {renderTeacherHelp,renderTeacherReflectionQueue} from './student-feedback.js?v=20261215-classroom-tool-checks';
import {loadAvatarCatalog,renderAvatarPortrait} from './student-profile.js';
import {EmailAuthProvider,onAuthStateChanged,reauthenticateWithCredential,sendPasswordResetEmail,verifyBeforeUpdateEmail} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js';
import {syncTeacherSignInEmail} from './teacher-email-client.js';
import {recognitionBadges,recognitionIcon,assignmentDueInput, assignmentProgressState, assignmentLifecycle, publishedDetails, assignmentDueMillis,publicationVersion,reviewLearningStages,reviewInterventionSummary,gradeFiveClassName,gradeFiveSectionFromName,gradeFiveSectionLimit} from './teacher-class-policy.js';
import {studentCheckIn,followupQuizEvidence,quizSupportSignals,quizSupportLabel,quizEvidenceByMission,mostRecentDatedEvidence,quizReviewTopics} from './teacher-support-policy.js?v=20261215-report-flow';
import {summarizeQuizTopics} from './teacher-quiz-insights.js';
import {quizReward,missionRewardSummary,learningEvidenceGuide,learningReportRows,classroomReportRows,classReportScope,missionProgressSummary,downloadLearningReport,printLearningReport} from './teacher-report-export.js?v=20261216-rewards';
import {approvedTeacherName,teacherNameCorrectionDetails} from './teacher-application-policy.js?v=20261214-teacher-suffix';
import {teacherRecognition,loadTeacherAccountSettings,saveTeacherAccountAvatar,requestTeacherNameCorrection,newTeacherPublicationId,loadTeacherDashboard,loadTeacherClasses, newTeacherClassId, createTeacherClass, editTeacherClass, setTeacherClassStatus, rotateTeacherCode, loadTeacherClass,loadTeacherClassRoster,loadStudentCheckIns,loadTeacherStudentBatch,loadTeacherMissionProgressBatch, loadTeacherStudent, loadTeacherRosterNames, loadTeacherSharedAppearances, loadTeacherMissions, loadTeacherActivityProgressContext, loadTeacherAssignmentProgress, watchTeacherAssignmentProgress, saveTeacherPublication,createTeacherReviews,loadTeacherReadiness, loadTeacherFeedback, loadFeedbackRequests, sendTeacherFeedback, loadTeacherSupportNotes, saveTeacherSupportNote, removeTeacherClassMember, loadTeacherJoinRequests, watchTeacherJoinRequests, reviewTeacherJoinRequest} from './teacher-class-client.js?v=sidebar-counts-1';

async function showTeacherStudentPortraits(classId, portraits) {
    if (!classId || !portraits.length) return;
    const generation = epoch, user = auth.currentUser;
    const entries=portraits.map(portrait=>({...portrait,initial:portrait.element.textContent}));
    const sharedRead=loadTeacherSharedAppearances(classId,entries.map(({userId})=>userId)).catch(()=>new Map());
    const catalogRead=entries.some(({avatarId})=>avatarId)?loadAvatarCatalog().catch(()=>[]):null;
    const appearances=await sharedRead;
    if (generation !== epoch || auth.currentUser !== user) return;
    // A loaded profile is authoritative, including when the student chose initials.
    const avatarFor=entry=>entry.avatarId===undefined?appearances.get(entry.userId)?.avatarId:entry.avatarId;
    const catalog=await (catalogRead||(entries.some(avatarFor)?loadAvatarCatalog().catch(()=>[]):[]));
    if (generation !== epoch || auth.currentUser !== user) return;
    const avatars = new Map(catalog.map(avatar=>[avatar.id,avatar]));
    for (const entry of entries) {
        const {element,initial,userId}=entry;
        if (!element.isConnected) continue;
        renderAvatarPortrait(element,avatars.get(avatarFor(entry)),initial);
        const frameId=appearances.get(userId)?.frameId;
        if (['none','bamboo','sunburst','guardian','compass','navigator'].includes(frameId))element.dataset.levelFrame=frameId;
    }
}

const $ = id => document.getElementById(id);
function clearStudentReport(){const report=$('studentReport');report.replaceChildren();document.body.classList.remove('student-report-focused');delete report.dataset.userId;for(const row of document.querySelectorAll('#teacherRoster tr[data-user-id]')){row.dataset.reportOpen='false';row.querySelector('button[data-report-open]')?.setAttribute('aria-expanded','false');}}
const teacherRoutes = {overview:'teacher-dashboard.html',classes:'teacher-classes.html',students:'teacher-students.html',announcements:'teacher-announcements.html',assignments:'teacher-assignments.html',settings:'teacher-settings.html'};
const routeName = document.body.dataset.teacherPage || 'overview';
const routeParameters = new URLSearchParams(location.search);
const lessonLibraryPage=routeName==='assignments'&&routeParameters.get('view')==='library';
const lessonLibraryURL='teacher-assignments.html?view=library';
if(lessonLibraryPage)document.body.classList.add('teacher-library-page');
const classroomDetailPage=location.pathname.endsWith('/teacher-classroom.html');
const joinRequestsPage = classroomDetailPage && routeParameters.get('view') === 'join-requests';
const classroomHome = classroomDetailPage && !joinRequestsPage;
const hasAnnouncementBoard = routeName === 'announcements' || classroomHome;
const hasAssignmentBoard = routeName === 'assignments' && !lessonLibraryPage || classroomHome;
if (classroomHome) {
    document.body.classList.add('classroom-home-page');
    const intro = document.querySelector('.teacher-intro');
    const banner = node('div', null, null, 'classroom-banner-copy');
    banner.append(...intro.querySelectorAll(':scope > .eyebrow, :scope > h1, :scope > p'));
    intro.prepend(banner);
}
const joinRequestsInbox = joinRequestsPage && !routeParameters.has('class');
const followupKind = ['help','explanation'].includes(routeParameters.get('followup')) ? routeParameters.get('followup') : null;
function classroomToolView() {
    const params = new URL(location.href).searchParams;
    if (['help', 'explanation'].includes(params.get('followup'))) return 'support';
    const tool = params.get('tool');
    return ['assignments', 'announcements'].includes(tool) ? tool : 'overview';
}
if(classroomDetailPage)document.body.classList.add('classroom-detail-page');
else if(routeName==='classes')document.body.classList.add('classroom-directory-page');
if (joinRequestsPage) document.body.classList.add('teacher-join-requests-page');
function classroomURL(id){const url=new URL('teacher-classroom.html',location.href);url.searchParams.set('class',id);return url.href;}
function classroomSupportURL(classId,kind,requestId){
    const url=new URL(classroomURL(classId));
    url.searchParams.set('followup',kind);
    if(requestId)url.searchParams.set('request',requestId);
    return url.href;
}
function classroomToolURL(classId, view) {
    if (view === 'support') return classroomSupportURL(classId, 'help');
    const url = new URL(classroomURL(classId));
    if (view !== 'overview') url.searchParams.set('tool', view);
    return url.href;
}
function joinRequestsURL(id) {
    const url = new URL('teacher-classroom.html', location.href);
    if (id) url.searchParams.set('class', id);
    url.searchParams.set('view', 'join-requests');
    return url.href;
}
function goToClassroom(id) {
    const link = document.createElement('a');
    link.href = classroomURL(id);
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
}
function teacherRouteURL(name, parameters = {}) {
    const destination = new URL(teacherRoutes[name], location.href);
    if (selected && !['overview','settings'].includes(name)) destination.searchParams.set('class', selected);
    if(name==='students'&&selected){if(rosterQuery)destination.searchParams.set('search',rosterQuery);if(rosterPage)destination.searchParams.set('rosterPage',String(rosterPage));}
    for (const [key, value] of Object.entries(parameters)) if (value) destination.searchParams.set(key, value);
    return destination.href;
}
async function navigateTeacherPage(name, parameters) {
    if (!(await allowDiscard())) return;
    rememberEdits();
    const link = document.createElement('a'); link.href = teacherRouteURL(name, parameters);
    link.hidden = true; document.body.append(link); link.click(); link.remove();
}
const classNavigation = document.querySelector('.teacher-tabs');
$('yourClassesTitle').before(classNavigation);
// Navigation stays in the sidebar; class selection belongs to the page toolbar.
const classPicker = document.createElement('details');
classPicker.id = 'teacherClassPicker'; classPicker.className = 'teacher-class-picker';
const pickerHeading = document.createElement('summary'); pickerHeading.id = 'teacherClassPickerLabel';
pickerHeading.textContent = 'Choose or create a class'; classPicker.append(pickerHeading);
const sidebar = $('teacherSidebar');
sidebar.removeAttribute('aria-labelledby');
classNavigation.setAttribute('aria-label','Teacher workspace');
// A fixed sidebar must not descend from the animated main element. CSS
// transforms create a containing block and otherwise shift it over the page.
document.body.prepend(sidebar);
for (const child of [...sidebar.children]) if (!child.matches('.teacher-brand, .teacher-tabs')) classPicker.append(child);
document.querySelector('.teacher-layout').before(classPicker);
if (lessonLibraryPage) $('refreshTeacher')?.closest('.teacher-actions')?.remove();
const refreshButton = $('refreshTeacher');
if (refreshButton) {
    const refreshControl = refreshButton.closest('.teacher-actions');
    refreshControl.classList.add('teacher-refresh');
    document.querySelector('.teacher-topbar').append(refreshControl);
}
const sidebarNote = document.createElement('p'); sidebarNote.className = 'teacher-sidebar-note';
const classManagement = document.createElement('section');
classManagement.id = 'teacher-classes'; classManagement.hidden = true;
const classManagementTitle = document.createElement('h3'); classManagementTitle.textContent = 'Manage this class';
classManagement.append(classManagementTitle, $('activeClassTools'), $('archiveClass').closest('.teacher-actions'));
const classOverview = node('section',null,null,'teacher-class-overview');
classManagementTitle.after(classOverview);
const classSettings=classManagement.querySelector('.teacher-settings');classManagement.append(classSettings);
const classSafety=node('details',null,classManagement,'teacher-class-safety');node('summary','Class status and archiving',classSafety);node('p','Archiving closes this class to new activity. Students keep their own learning progress and rewards.',classSafety,'teacher-note');classSafety.append(classManagement.querySelector('#archiveClass').closest('.teacher-actions'));
const classCreation=$('createClassForm').closest('details');classCreation.classList.add('teacher-class-creation');classCreation.querySelector('summary').textContent='Create a new classroom';
classPicker.querySelector('h2').textContent='Your classroom collection';
if(routeName==='classes'){
    document.body.classList.add('classrooms-clean-layout');classPicker.classList.add('classroom-collection-refined');
    classPicker.querySelector('p.teacher-note').textContent='Open a classroom to manage its students, learning activities, and invitations.';
    $('teacherClasses').after(classCreation);
    const workspace=node('section',null,classManagement,'classroom-workspace');workspace.hidden=true;workspace.setAttribute('aria-label','Selected classroom');workspace.append(classOverview,classManagement.querySelector('#activeClassTools'),classSettings,classSafety);
    if (!classroomHome) {
        classSettings.classList.add('class-management-control');
        classSafety.classList.add('class-management-control');
    }
    const editIntro=node('p','Update the name and description students see in My Class. Your students and learning activities stay in this classroom.',null,'class-control-description');classSettings.querySelector('summary').after(editIntro);
    classSettings.querySelector('#editClassDescription').closest('label').firstChild.textContent='Description (optional)';
    const editForm=classSettings.querySelector('#editClassForm'),editActions=node('div',null,editForm,'teacher-actions class-edit-actions');editActions.append(editForm.querySelector('button[type=submit]'));editActions.firstChild.textContent='Save class details';
    const cancelEdit=node('button','Cancel changes',editActions);cancelEdit.type='button';cancelEdit.addEventListener('click',()=>{if(!detail)return;$('editClassName').value=gradeFiveSectionFromName(detail.classroom.name)??detail.classroom.name;$('editClassDescription').value=detail.classroom.description||'';rememberEdits(['editClassForm']);classSettings.open=false;});
    classSafety.querySelector('summary').textContent='Archive or restore classroom';
    const consequences=node('ul',null,classSafety,'class-archive-effects');for(const text of ['New students cannot join an archived classroom.','Publishing and classroom activity are paused.','Student learning progress and rewards are preserved.','You can restore the classroom later.'])node('li',text,consequences);classSafety.querySelector('.teacher-actions').before(consequences);
    const inviteTools=workspace.querySelector('#activeClassTools');workspace.after(inviteTools);inviteTools.classList.add('separate-class-invitation');
    const invitation=inviteTools.querySelector('.teacher-invitation'),inviteSummary=invitation.querySelector('summary');
    const invitationIntro=invitation.querySelector('h3+p');invitationIntro.textContent='Create a class code and share it with your students. They join from My Class using their own student account.';invitationIntro.classList.add('invite-introduction');
    const codePanel=node('section',null,invitation,'invite-code-panel');codePanel.setAttribute('aria-label','Class invitation code');
    const codeHeading=node('div',null,codePanel,'invite-code-heading');node('span','CLASS INVITATION',codeHeading,'eyebrow');node('span','',codeHeading,'invite-class-name');
    codePanel.append(invitation.querySelector('#teacherJoinCode'),invitation.querySelector('#teacherCodeExpiry'));
    const oldActions=invitation.querySelector('.teacher-actions'),shareActions=node('div',null,codePanel,'teacher-actions invite-share-actions');shareActions.append(oldActions.querySelector('#rotateTeacherCode'),oldActions.querySelector('#copyTeacherCode'));
    const howTo=node('section',null,invitation,'invite-how-to');node('h4','How students join',howTo);const steps=node('ol',null,howTo);
    for(const [title,copy] of [['Share the code','Copy and send it to your students. Codes last seven days.'],['Students request to join','They enter the code in My Class.'],['Review requests','Open Join Requests in the sidebar to approve students.']]){const step=node('li',null,steps);node('strong',title,step);node('p',copy,step);}
    const settings=node('details',null,invitation,'invite-access-settings');node('summary','Manage invitation access',settings);node('p','Replacing or revoking a code stops new requests using the old code. Students who already joined stay in the class.',settings,'teacher-note');
    const accessActions=node('div',null,settings,'teacher-actions invite-access-actions');accessActions.append(oldActions.querySelector('#revokeTeacherCode'));oldActions.remove();
    for(const paragraph of [...invitation.children].filter(child=>child.tagName==='P'&&child!==invitationIntro))paragraph.remove();
    const layout=node('div',null,invitation,'invite-sharing-layout');layout.append(codePanel,howTo);invitationIntro.after(layout);invitation.append(settings);
    const trigger=classCreation.querySelector('summary');trigger.replaceChildren();node('span','',trigger,'create-class-icon').setAttribute('aria-hidden','true');const copy=node('span',null,trigger,'create-class-trigger-copy');node('strong','Create a new classroom',copy);node('span','Set up a class and invite your students.',copy);node('span','',trigger,'create-class-chevron').setAttribute('aria-hidden','true');
    const createForm=$('createClassForm');
    createForm.querySelector('[type="submit"],button').textContent='Create classroom';
    button('Close form',createForm,()=>{classCreation.open=false;if(routeName==='classes'&&!classroomDetailPage)$('directoryCreateClassroom')?.focus();else trigger.focus();}).classList.add('create-class-close');
}
const newSectionInput = $('newClassName');
newSectionInput.closest('label').firstChild.textContent = 'Section name';
newSectionInput.placeholder = 'Example: Sampaguita';
newSectionInput.maxLength = gradeFiveSectionLimit;
$('newClassDescription').closest('label').remove();
const fixedGrade = node('p', 'Grade 5', null, 'create-class-grade');
fixedGrade.id = 'createClassGrade';
$('createClassForm').prepend(fixedGrade);
newSectionInput.setAttribute('aria-describedby', fixedGrade.id);
const invitationSummary=classManagement.querySelector('.teacher-invitation>summary');invitationSummary.textContent='Invite students to this class';
if(routeName==='classes'){const copy=node('span',null,invitationSummary,'invite-title-copy');invitationSummary.firstChild.remove();node('span','GROW YOUR CLASSROOM',copy,'eyebrow');node('strong','Invite students to this class',copy);node('span','',invitationSummary,'invite-panel-chevron').setAttribute('aria-hidden','true');}
$('teacher-overview').after(classManagement);
const classroomSettingsPanel = classroomDetailPage ? node(classroomHome ? 'details' : 'section', null, classManagement, 'classroom-settings-panel') : null;
if (classroomSettingsPanel) {
    classroomSettingsPanel.append(classSettings, classSafety);
}
const classroomManagementGroup = classroomHome ? node('section', null, classManagement, 'classroom-management-group') : null;
if (classroomManagementGroup) {
    const heading = node('h2', 'Classroom management', classroomManagementGroup);
    heading.id = 'classroomManagementHeading';
    classroomManagementGroup.setAttribute('aria-labelledby', heading.id);
    classroomManagementGroup.append($('activeClassTools'), classroomSettingsPanel);
}
const classroomToolLabels = {assignments: 'Learning activities', announcements: 'Announcements', support: 'Student support'};
const classroomSupportHost = classroomHome ? node('div', null, null, 'classroom-inline-support') : null;
let classroomSupportState = null;
let classroomCatalogLoad = null;
let classroomCatalogReady = false;
let activityCatalogRenderPending = false;
if (classroomHome) {
    classroomSupportHost.hidden = true;
    classManagement.after(classroomSupportHost);
    window.addEventListener('popstate', () => {
        if (detail) renderClassroomTool(true);
    });
}
const dashboardFeed = document.createElement('div'); dashboardFeed.id = 'teacherDashboardFeed'; dashboardFeed.className = 'teacher-dashboard-feed';
$('teacher-overview').append(dashboardFeed);
const assignmentShortcut = button('Write Announcement', document.querySelector('.teacher-intro'), async () => {
    if (!detail) { (await tab('classes')); return; }
    (await tab('announcements')); $('announcementForm').querySelector('input').focus();
}, false);
assignmentShortcut.classList.add('teacher-heading-action'); assignmentShortcut.hidden = true;
$('teacher-overview').prepend($('teacherClassSummary'));
const logoutControl = document.querySelector('.logout-button');
const logoutIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');
logoutIcon.setAttribute('viewBox','0 0 24 24');
logoutIcon.setAttribute('aria-hidden','true');
const logoutPath=document.createElementNS('http://www.w3.org/2000/svg','path');
logoutPath.setAttribute('d','M9 4H4v16h5M13 7l5 5-5 5M8 12h13');
logoutIcon.append(logoutPath);
logoutControl.prepend(logoutIcon);
sidebarNote.append(logoutControl); sidebar.append(sidebarNote);
const sidebarTab = name => classNavigation.querySelector(`[data-teacher-tab="${name}"]`);
const myPlanURL = 'teacher-settings.html#teacher-plan';
const planLink = node('a', 'My Plan', classNavigation);
planLink.className = 'teacher-plan-link';
planLink.dataset.teacherTab = 'plan';
planLink.href = myPlanURL;
planLink.hidden = true;
const planBadge=node('span',null,planLink,'teacher-sidebar-plan');
planBadge.hidden=true;
let teacherPlan = null;
function updateSidebarPlan(){
    planBadge.hidden=!teacherPlan?.enabled;
    if(planBadge.hidden){planBadge.textContent='';return;}
    const plus=hasPremiumTools();
    planBadge.dataset.plan=plus?'plus':'free';
    planBadge.textContent=plus?'Plus':'Free';
}
let stopTeacherPlanWatch, planNoticeTimer;
let planRequestInProgress = false;
function hasPremiumTools(plan=teacherPlan) {
    return Boolean(plan && (!plan.enabled || (plan.premium && plan.expiresAt > Date.now())));
}
function planLimitReached() {
    if (!teacherPlan?.enabled) return false;
    const limit = hasPremiumTools() ? teacherPlan.classLimit : 1;
    return classes.filter(classroom => classroom.status === 'active').length >= limit;
}
async function checkReportAccess(preview = false) {
    const {loadTeacherPlan} = await import('./teacher-plan-client.js');
    const latest = await loadTeacherPlan({checkoutTimeout:60000});
    if (latest?.checkoutCheckFailed && !hasPremiumTools(latest)) {
        throw Error('We couldn’t verify your Plus access. Please try again in a moment.');
    }
    if (!hasPremiumTools(latest)) throw Error(preview
        ? 'Quick previews are included in Teacher Lakbay Plus. Open the class to see the student list.'
        : 'CSV and printable reports are available on Teacher Lakbay Plus. You can still view learning progress here.');
}
const joinRequestsLink = node('a', 'Join Requests', classNavigation);
joinRequestsLink.dataset.teacherTab = 'join-requests';
joinRequestsLink.href = joinRequestsURL();
const joinRequestsBadge = node('span', '', joinRequestsLink, 'teacher-join-badge');
joinRequestsBadge.hidden = true;
joinRequestsBadge.setAttribute('aria-hidden', 'true');
const lessonLibraryLink=node('a','Lesson Library',classNavigation);
lessonLibraryLink.href=lessonLibraryURL;
lessonLibraryLink.dataset.teacherTab='library';
for(const [label,links] of [
    ['Workspace',[sidebarTab('overview'),lessonLibraryLink]],
    ['Classroom',[sidebarTab('classes'),joinRequestsLink,sidebarTab('students')]],
    ['Account',[planLink,sidebarTab('settings')]]
]){
    const group=node('div',null,classNavigation,'teacher-sidebar-group');
    const heading=node('p',label,group,'teacher-navigation-group');
    heading.id='teacher-navigation-'+label.toLowerCase();
    group.setAttribute('role','group');
    group.setAttribute('aria-labelledby',heading.id);
    group.append(...links);
}
const navigationIcons = {settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v2m0 14v2M3 12h2m14 0h2M6 6l1.5 1.5m9 9L18 18M6 18l1.5-1.5m9-9L18 6',overview:'M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10',students:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17 4a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-4',announcements:'M4 10h4l12-6v16l-12-6H4v-4ZM8 14l2 7H6l-2-7',assignments:'M4 3h13a3 3 0 0 1 3 3v15H6a2 2 0 0 1-2-2V3Zm0 14h16M8 7h8M8 11h6'};
if (classroomHome) {
    classroomDisclosure(classroomSettingsPanel, 'Classroom settings', 'Edit class details or manage classroom status', navigationIcons.settings).id = 'classroomSettingsTitle';
    const settingsBody = node('div', null, classroomSettingsPanel, 'classroom-settings-body');
    settingsBody.append(classSettings, classSafety);
    const editHeader = classSettings.querySelector('summary');
    editHeader.replaceChildren();
    const editIcon = node('span', null, editHeader, 'classroom-settings-icon');
    editIcon.setAttribute('aria-hidden', 'true');
    addAccountIcon(editIcon, 'M4 20h4L20 8l-4-4L4 16v4Zm10-14 4 4');
    node('span', 'Class details', editHeader, 'classroom-settings-title');
    classSettings.querySelector('.class-control-description').textContent = 'Update the name and description students see in My Class.';
    const description = $('editClassDescription');
    description.rows = 3;
    const count = node('small', '', description.closest('label'), 'classroom-settings-description-count');
    count.id = 'classroomSettingsDescriptionCount';
    description.setAttribute('aria-describedby', count.id);
    description.addEventListener('input', updateClassroomDescriptionCount);
    classSettings.querySelector('.class-edit-actions button[type="button"]').addEventListener('click', () => {
        $('editClassName').setCustomValidity('');
        updateClassroomDescriptionCount();
        editHeader.focus({preventScroll:true});
    });
    $('editClassName').addEventListener('input', event => event.target.setCustomValidity(''));

    const statusHeader = classSafety.querySelector('summary');
    statusHeader.replaceChildren();
    const statusIcon = node('span', null, statusHeader, 'classroom-settings-icon');
    statusIcon.setAttribute('aria-hidden', 'true');
    addAccountIcon(statusIcon, 'M4 9h16v11H4zM3 4h18v5H3zM10 13h4');
    node('span', 'Classroom status', statusHeader, 'classroom-settings-title');
    node('span', '', statusHeader, 'classroom-settings-status').id = 'classroomSettingsStatus';
    classSafety.querySelector(':scope > .teacher-note').id = 'classroomSettingsStatusDescription';
    const effects = classSafety.querySelector('.class-archive-effects');
    const effectsPanel = node('div', null, null, 'classroom-settings-effects');
    effectsPanel.id = 'classroomArchiveEffects';
    effects.before(effectsPanel);
    node('strong', 'What archiving does', effectsPanel);
    effectsPanel.append(effects);
    effects.replaceChildren();
    for (const text of [
        'Pauses new join requests.',
        'Pauses classroom publishing.',
        'Students keep their progress and rewards.',
        'You can restore this classroom later.'
    ]) node('li', text, effects);
    const invitation = $('activeClassTools').querySelector('.teacher-invitation');
    invitation.querySelector('summary').remove();
    const invitationHeading = classroomDisclosure(invitation, 'Class invitation', 'Share a join code with students', 'M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-5.5-5.5l-2 2m1.5 5a4 4 0 0 0-6-.5l-4 4a4 4 0 0 0 5.5 5.5l2-2');
    invitationHeading.querySelector('small').id = 'classroomInvitationSummary';
    const codePanel = invitation.querySelector('.invite-code-panel');
    const codeHeading = codePanel.querySelector('.invite-code-heading');
    codeHeading.replaceChildren();
    node('h3', 'Join code', codeHeading);
    node('span', '', codeHeading, 'classroom-invitation-status').id = 'classroomInvitationStatus';
    codeHeading.after(invitation.querySelector('.invite-introduction'));
    const feedback = node('p', '', codePanel, 'classroom-invitation-feedback');
    feedback.id = 'classroomInvitationFeedback';
    feedback.setAttribute('role', 'status');
    const guide = invitation.querySelector('.invite-how-to');
    const steps = guide.querySelectorAll('li');
    steps[0].querySelector('p').textContent = 'Send the code to the students you want to invite.';
    steps[1].querySelector('p').textContent = 'Students enter the code in My Class and send a join request.';
    steps[2].querySelector('strong').textContent = 'Approve requests';
    steps[2].querySelector('p').textContent = 'Students join the class after you approve them.';
    const requests = node('a', 'Open Join Requests', guide, 'classroom-roster-progress');
    requests.id = 'classroomInvitationRequests';
    invitation.querySelector('.invite-access-settings > summary').textContent = 'Replace or revoke code';
}
for (const control of classNavigation.querySelectorAll('[data-teacher-tab]')) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
    const shape = document.createElementNS('http://www.w3.org/2000/svg','path'); shape.setAttribute('d', control.dataset.teacherTab === 'classes' ? 'M3 21h18M5 21V9l7-6 7 6v12M9 21v-6h6v6M9 10h6' : navigationIcons[control.dataset.teacherTab]);
    if (control === joinRequestsLink) shape.setAttribute('d', 'M3 5h18v14H3zM3 13h5l2 2h4l2-2h5');
    if (control === planLink) shape.setAttribute('d', 'M4 5h16v14H4zM4 10h16M8 15h4');
    if (control === lessonLibraryLink) shape.setAttribute('d','M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14');
    svg.append(shape); control.prepend(svg);
}
const joinInbox = joinRequestsInbox ? node('section', null, null, 'teacher-join-inbox') : null;
if (joinInbox) {
    joinInbox.setAttribute('aria-label', 'Class join requests');
    document.querySelector('.teacher-intro').after(joinInbox);
}
let joinCounts = new Map();
const joinWatches=new Map();
function resetJoinCounts(activeClasses=[]){
    for(const stop of joinWatches.values())stop();
    joinWatches.clear();
    joinCounts=new Map(activeClasses.map(c=>[c.id,null]));
    updateJoinBadge();
}
const teacherMenuToggle=$('teacherMenuToggle');
const teacherMenuIcon=teacherMenuToggle.textContent;
const teacherMenuBackdrop=node('div',null,null,'teacher-menu-backdrop');
teacherMenuBackdrop.hidden=true;
teacherMenuBackdrop.setAttribute('aria-hidden','true');
sidebar.after(teacherMenuBackdrop);
const teacherMobileMenu=matchMedia('(max-width: 900px)');
teacherMenuToggle.setAttribute('aria-label','Open teacher menu');
function closeTeacherMenu(restoreFocus=false) {
    if(!sidebar.classList.contains('is-open'))return;
    setAccountMenu(false);
    sidebar.classList.remove('is-open');
    teacherMenuBackdrop.hidden=true;
    teacherMenuToggle.setAttribute('aria-expanded','false');
    teacherMenuToggle.setAttribute('aria-label','Open teacher menu');
    teacherMenuToggle.textContent=teacherMenuIcon;
    if(restoreFocus)teacherMenuToggle.focus();
}
teacherMenuToggle.addEventListener('click',()=>{
    if(!teacherMobileMenu.matches)return;
    if(sidebar.classList.contains('is-open')){closeTeacherMenu(true);return;}
    sidebar.classList.add('is-open');
    teacherMenuBackdrop.hidden=false;
    teacherMenuToggle.setAttribute('aria-expanded','true');
    teacherMenuToggle.setAttribute('aria-label','Close teacher menu');
    teacherMenuToggle.textContent='×';
    (classNavigation.querySelector('[aria-current]')??sidebarTab('overview')).focus();
});
teacherMenuBackdrop.addEventListener('click',()=>closeTeacherMenu(true));
teacherMobileMenu.addEventListener('change',()=>closeTeacherMenu());
document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(!accountNav.hidden){setAccountMenu(false);accountToggle.focus();}
    else closeTeacherMenu(true);
});
document.addEventListener('focusin',event=>{
    if(event.target!==teacherMenuToggle&&!sidebar.contains(event.target))closeTeacherMenu();
});
let classes = [], selected = null, detail = null, missions = [], epoch = 0, busy = false;
let activeTab = routeName, workspaceReady = false;
let classListLoaded = false;
let sectionAnimation = null;
const sectionNames = ['overview', 'classes', 'students', 'announcements', 'assignments','settings'];
const accountSettings=node('section',null,$('teacher-overview').parentElement,'teacher-account-settings');accountSettings.id='teacher-settings';accountSettings.hidden=true;

let teacherAccountData=null,accountNameBaseline='';
let accountDetailsLoading=false,avatarSaving=false,accountAvatarBaseline='';
const accountLocation=node('div',null,accountSettings,'account-section-location');
node('span','Account settings',accountLocation,'account-location-parent');
node('span',null,accountLocation,'account-location-divider').setAttribute('aria-hidden','true');
const accountLocationCurrent=node('span','Profile',accountLocation,'account-location-current');
accountLocationCurrent.setAttribute('aria-current','location');
const accountProfileSummary=node('header',null,null,'account-profile-summary');
const accountProfileCover=node('div',null,accountProfileSummary,'account-profile-cover');
const accountSummaryTitle=node('h1','Teacher profile',accountProfileCover);
accountSummaryTitle.id='accountSummaryTitle';
accountProfileSummary.setAttribute('aria-labelledby',accountSummaryTitle.id);
const accountProfileBar=node('div',null,accountProfileSummary,'account-profile-bar');
const accountHeaderIdentity=node('div',null,accountProfileBar,'account-header-identity');
const accountAvatar=node('span','T',accountHeaderIdentity,'account-profile-avatar');
accountAvatar.setAttribute('aria-hidden','true');
const accountHeaderIdentityCopy=node('div',null,accountHeaderIdentity);
const accountHeroName=node('span','Your teaching account',accountHeaderIdentityCopy,'account-header-name');
const accountHeroBadge=node('span','Teacher account',accountHeaderIdentityCopy,'account-identity-badge');
const profileEditButton=button('',accountProfileBar,async()=>{
    if(avatarSaving||correctionSubmitting)return;
    const editing=!accountProfileEditors.hidden;
    if(editing&&(hasProfileDraft()||hasNameCorrectionDraft())&&!(await appConfirm(
        'You have unsaved changes to your profile. Choose OK to discard them, or Cancel to keep editing.',
        {title:'Discard profile changes?'}
    )))return;
    setProfileEditing(!editing,true);
},false);
addAccountIcon(profileEditButton,'M4 16v4h4l11-11-4-4L4 16Zm9-9 4 4');
const profileEditLabel=node('span','Edit profile',profileEditButton);
profileEditButton.classList.add('account-profile-edit-button');
profileEditButton.setAttribute('aria-controls','teacherProfileEditor');
profileEditButton.setAttribute('aria-expanded','false');
const accountProfileDetails=node('aside',null,null,'account-profile-details');
const accountDetailsTitle=node('h2','Account & preferences',accountProfileDetails);
addAccountIcon(accountDetailsTitle,'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v2m0 14v2M3 12h2m14 0h2M6 6l1.5 1.5m9 9L18 18M6 18l1.5-1.5m9-9L18 6');
accountDetailsTitle.id='teacherProfileDetails';
accountProfileDetails.setAttribute('aria-labelledby',accountDetailsTitle.id);
const accountSummaryDetails=node('dl',null,accountProfileDetails,'account-summary-details');
function profileDetailLabel(label,row,icon){
    const term=node('dt',null,row);
    addAccountIcon(term,icon);
    return node('span',label,term);
}
const accountSummaryContact=node('div',null,accountSummaryDetails);
accountSummaryContact.className='account-summary-security';
profileDetailLabel('Sign-in email',accountSummaryContact,'M3 5h18v14H3zM3 6l9 7 9-7');
const accountSummaryContactValue=node('dd',null,accountSummaryContact,'account-profile-detail-value');
const accountSummaryEmail=node('span',null,accountSummaryContactValue);
const accountEmailStatus=node('span',null,accountSummaryContactValue,'account-email-status');
accountEmailStatus.hidden=true;
const accountEmailLink=node('a','Manage sign-in',accountSummaryContactValue,'account-profile-detail-link');
const accountSummaryApproved=node('div',null,accountSummaryDetails);
accountSummaryApproved.className='account-summary-verification';
profileDetailLabel('Teacher verification',accountSummaryApproved,'M12 3 3 7v6c0 5 9 8 9 8s9-3 9-8V7l-9-4Zm-4 9 3 3 5-6');
const accountSummaryVerificationValue=node('dd',null,accountSummaryApproved,'account-profile-detail-value');
const accountVerificationNote=node('span','Review the details on your approved teacher application.',accountSummaryVerificationValue,'account-profile-detail-note');
accountVerificationNote.hidden=true;
const accountVerificationLink=node('a','View teacher verification',accountSummaryVerificationValue,'account-profile-detail-link');
const accountSummaryAppearance=node('div',null,accountSummaryDetails);
accountSummaryAppearance.className='account-summary-appearance';
profileDetailLabel('Appearance',accountSummaryAppearance,'M3 4h18v12H3zM8 21h8m-4-5v5');
const accountSummaryAppearanceValue=node('dd',null,accountSummaryAppearance,'account-profile-detail-value');
node('span','Reading surface, text size, contrast, and motion.',accountSummaryAppearanceValue,'account-profile-detail-note');
const accountAppearanceLink=node('a','Manage appearance',accountSummaryAppearanceValue,'account-profile-detail-link');
const accountPersonalDetails=node('section',null,null,'account-personal-details');
const accountPersonalTitle=node('h2','Personal information',accountPersonalDetails);
addAccountIcon(accountPersonalTitle,'M4 5h16v14H4zM8 15a2 2 0 1 1 4 0m-2-3a1.5 1.5 0 1 0 0-3 1.5 1.5 0 1 0 0 3m5-2h2m-2 4h2');
accountPersonalTitle.id='teacherProfilePersonalTitle';
accountPersonalDetails.setAttribute('aria-labelledby',accountPersonalTitle.id);
const accountPersonalFacts=node('dl',null,accountPersonalDetails,'account-profile-facts');
const accountFullNameRow=node('div',null,accountPersonalFacts);
profileDetailLabel('Approved name',accountFullNameRow,'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8');
const accountFullName=node('dd',null,accountFullNameRow);
const accountMemberSinceRow=node('div',null,accountPersonalFacts);
profileDetailLabel('Member since',accountMemberSinceRow,'M4 6h16v14H4zM8 3v6m8-6v6M4 11h16');
const accountMemberSince=node('dd',null,accountMemberSinceRow);
function syncPersonalDetails(){
    accountFullNameRow.hidden=!accountFullName.textContent;
    accountMemberSinceRow.hidden=!accountMemberSince.textContent;
    accountPersonalDetails.hidden=!accountProfileEditors.hidden||(accountFullNameRow.hidden&&accountMemberSinceRow.hidden);
}
const accountToggle=sidebarTab('settings');
const accountNav=node('nav',null,null,'account-sidebar-submenu');
accountNav.id='teacher-account-menu';
accountNav.hidden=true;
accountNav.inert=true;
const accountMenuHeading=node('div',null,accountNav,'account-menu-heading');
const accountMenuLogo=node('img',null,accountMenuHeading,'account-menu-logo');
accountMenuLogo.src='../assets/brand/lakbay-sun.svg';
accountMenuLogo.alt='LakbayPanahon';
accountMenuLogo.width=32;
accountMenuLogo.height=32;
const accountMenuTitle=node('span','Account settings',accountMenuHeading);
accountMenuTitle.id='teacher-account-menu-title';
accountNav.setAttribute('aria-labelledby',accountMenuTitle.id);
accountToggle.after(accountNav);
accountToggle.setAttribute('role','button');
accountToggle.setAttribute('aria-controls',accountNav.id);
accountToggle.setAttribute('aria-expanded','false');
accountToggle.addEventListener('click',event=>{
    if(event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
    event.preventDefault();
    if(workspaceReady&&!busy)setAccountMenu(accountNav.hidden);
});
accountToggle.addEventListener('keydown',event=>{
    if(event.key===' '){event.preventDefault();accountToggle.click();}
});
function positionAccountMenu(){
    if(accountNav.hidden||teacherMobileMenu.matches)return;
    const anchor=accountToggle.getBoundingClientRect();
    const bottomGap=auth.emulatorConfig?36:8;
    accountNav.style.setProperty('--account-menu-bottom-gap',bottomGap+'px');
    accountNav.style.setProperty('--account-menu-left',sidebar.getBoundingClientRect().right+8+'px');
    accountNav.style.setProperty('--account-menu-top',Math.max(8,Math.min(anchor.top,innerHeight-accountNav.offsetHeight-bottomGap))+'px');
}
function setAccountMenu(open){
    accountNav.inert=!open;
    accountNav.hidden=!open;
    accountToggle.setAttribute('aria-expanded',String(open));
    if(open){
        positionAccountMenu();
        if(teacherMobileMenu.matches)accountNav.scrollIntoView({block:'nearest'});
    }
}
for(const event of ['pointerdown','focusin']){
    document.addEventListener(event,({target})=>{
        if(!accountNav.hidden&&!accountNav.contains(target)&&!accountToggle.contains(target))setAccountMenu(false);
    });
}
sidebar.addEventListener('scroll',positionAccountMenu,{passive:true});
window.addEventListener('resize',positionAccountMenu);
teacherMobileMenu.addEventListener('change',()=>setAccountMenu(false));
function accountPanel(id,label,title,copy){const panel=node('section',null,accountSettings,'teacher-panel account-settings-card');panel.id=id;node('span',label,panel,'eyebrow');node('h2',title,panel);node('p',copy,panel,'teacher-note');return panel;}
const accountCard=accountPanel('account-profile','YOUR PROFILE','Make it yours','Manage your account name and profile avatar.');
function accountFeedback(element,message,state=''){
    element.textContent=message;
    element.dataset.state=state;
}
function renderApprovedAccountName(){
    accountHeroName.textContent=accountNameBaseline||'Your teaching account';
    accountFullName.textContent=accountNameBaseline;
    approvedNameDisplay.textContent=accountNameBaseline||'Loading approved name...';
    $('teacherAccountname').textContent=accountNameBaseline||'Loading approved name...';
    syncPersonalDetails();
}
const avatarLabel=node('label','Profile avatar',accountCard,'account-backing-control');
const avatarSelect=node('select',null,avatarLabel);
avatarSelect.id='teacherAvatarChoice';
avatarSelect.disabled=true;
const avatarSave=button('Save avatar',accountCard,async()=>{
    const user=auth.currentUser,id=avatarSelect.value;
    if(!user||!teacherAccountData||!id||avatarSave.disabled)return;
    const generation=epoch, restoreFocus=document.activeElement===avatarSave;
    let saved=false;
    avatarSaving=true;
    syncAvatarGrid();
    accountFeedback(avatarStatus,'Saving your avatar...','pending');
    try{
        await saveTeacherAccountAvatar(id);
        if(auth.currentUser!==user||generation!==epoch)return;
        accountAvatarBaseline=teacherAccountData.profile.avatarId=id;
        saved=true;
        accountFeedback(avatarStatus,'');
    }catch{
        if(auth.currentUser===user&&generation===epoch)accountFeedback(avatarStatus,'Your avatar could not be saved. Your selection is ready to retry.','error');
    }finally{
        if(generation===epoch){
            avatarSaving=false;
            syncAvatarGrid();
            if(restoreFocus&&!accountProfileEditors.hidden&&document.activeElement===document.body){
                (avatarSave.disabled?avatarGrid.querySelector('[aria-pressed="true"]'):avatarSave)?.focus({preventScroll:true});
            }
        }
    }
    if(saved)void appAlert('Your new avatar is now visible on your profile banner.',{title:'Avatar saved',success:true});
},false);
avatarSave.disabled=true;
const avatarStatus=node('p','Loading avatar choices...',accountCard,'teacher-note account-feedback');
avatarStatus.setAttribute('role','status');
const securityCard=node('section',null,accountSettings,'teacher-panel account-settings-card account-security-card');
securityCard.id='account-security';
const securityHeader=node('header',null,securityCard,'account-security-header');
const securityEmblem=node('span',null,securityHeader,'account-security-icon');
addAccountIcon(securityEmblem,'M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9Zm-3-10 2 2 4-4');
const securityHeaderCopy=node('div',null,securityHeader);
node('h1','Sign-in & security',securityHeaderCopy);
node('p','Check your sign-in email or request a new password.',securityHeaderCopy,'teacher-note');
const securityOptions=node('div',null,securityCard,'account-security-options');
const securityIdentity=node('section',null,securityOptions,'account-security-option account-security-identity');
const securityEmailIcon=node('span',null,securityIdentity,'account-security-row-icon');
addAccountIcon(securityEmailIcon,'M3 5h18v14H3zM3 6l9 7 9-7');
const securityEmailDetails=node('div',null,securityIdentity,'account-security-details');
node('h2','Sign-in email',securityEmailDetails);
const identityList=node('dl',null,securityEmailDetails,'teacher-account-identity');
for(const [key,label] of [['name','Account name'],['email','Email address'],['role','Account role'],['verified','Email verification']]){
    const entry=node('div',null,identityList);
    entry.hidden=key==='name'||key==='role';
    node('dt',label,entry);
    node('dd','Loading…',entry).id='teacherAccount'+key;
}
node('p','Password reset links are sent to this address.',securityEmailDetails,'teacher-note');
const emailChange=node('details',null,securityIdentity,'account-email-change');
emailChange.hidden=true;
const emailChangeSummary=node('summary',null,emailChange,'account-email-change-summary');
const emailChangeIcon=node('span',null,emailChangeSummary,'account-security-row-icon');
addAccountIcon(emailChangeIcon,'M3 5h15v13H3zM3 6l7.5 6L18 6m-1 13 3 3m0 0 3-3m-3 3v-7');
const emailChangeHeading=node('span',null,emailChangeSummary,'account-email-change-heading');
node('strong','Change sign-in email',emailChangeHeading);
node('span','Use a different email to sign in.',emailChangeHeading);
node('span',null,emailChangeSummary,'account-email-change-chevron').setAttribute('aria-hidden','true');
const emailChangeForm=node('form',null,emailChange,'account-email-change-form');
const emailChangeNotice=node('p','Your current email stays active until you confirm the new address.',emailChangeForm,'account-email-change-notice');
addAccountIcon(emailChangeNotice,'M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9Zm-3-10 2 2 4-4');
const emailChangeFields=node('div',null,emailChangeForm,'account-email-change-fields');
const emailChangeAddressField=node('div',null,emailChangeFields,'account-email-change-field');
const emailChangeAddressLabel=node('label','New email address',emailChangeAddressField);
const emailChangeAddressControl=node('div',null,emailChangeAddressField,'account-email-change-control');
addAccountIcon(emailChangeAddressControl,'M3 5h18v14H3zM3 6l9 7 9-7');
const newSignInEmail=node('input',null,emailChangeAddressControl);
newSignInEmail.id='teacherNewSignInEmail';
emailChangeAddressLabel.htmlFor=newSignInEmail.id;
newSignInEmail.type='email';newSignInEmail.required=true;newSignInEmail.autocomplete='email';newSignInEmail.maxLength=254;
const emailChangeAddressError=node('p',null,emailChangeAddressField,'account-email-change-error');
emailChangeAddressError.id='teacherNewSignInEmailError';
const emailChangePasswordField=node('div',null,emailChangeFields,'account-email-change-field');
const emailChangePasswordLabel=node('label','Current password',emailChangePasswordField);
const emailChangePasswordControl=node('div',null,emailChangePasswordField,'account-email-change-control account-email-password-control');
addAccountIcon(emailChangePasswordControl,'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3');
const currentSignInPassword=node('input',null,emailChangePasswordControl);
currentSignInPassword.id='teacherCurrentSignInPassword';
emailChangePasswordLabel.htmlFor=currentSignInPassword.id;
currentSignInPassword.type='password';currentSignInPassword.required=true;currentSignInPassword.autocomplete='current-password';
const toggleSignInPassword=button('Show',emailChangePasswordControl,()=>setSignInPasswordVisible(currentSignInPassword.type==='password'));
toggleSignInPassword.setAttribute('aria-controls',currentSignInPassword.id);
const emailChangePasswordError=node('p',null,emailChangePasswordField,'account-email-change-error');
emailChangePasswordError.id='teacherCurrentSignInPasswordError';
function setSignInPasswordVisible(visible){
    currentSignInPassword.type=visible?'text':'password';
    toggleSignInPassword.textContent=visible?'Hide':'Show';
    toggleSignInPassword.setAttribute('aria-label',visible?'Hide current password':'Show current password');
}
setSignInPasswordVisible(false);
const emailChangeActions=node('div',null,emailChangeForm,'account-email-change-actions');
const sendEmailChange=node('button',null,emailChangeActions);
sendEmailChange.type='submit';
const sendEmailChangeLabel=node('span','Send verification link',sendEmailChange);
addAccountIcon(sendEmailChange,'M3 5l18 7-18 7 3-7-3-7Zm3 7h15');
const emailChangeStatus=node('div',null,emailChangeActions,'account-email-change-status');
emailChangeStatus.setAttribute('role','status');
emailChangeStatus.dataset.state='';
const emailChangeStatusTitle=node('strong',null,emailChangeStatus);
const emailChangeStatusMessage=node('p',null,emailChangeStatus);
function showEmailChangeStatus(title='',message='',state=''){
    emailChangeStatusTitle.textContent=title;
    emailChangeStatusMessage.textContent=message;
    emailChangeStatus.dataset.state=state;
}
function showEmailChangeError(input,indicator,message=''){
    if(message)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
    indicator.textContent=message;
}
for(const [input,indicator] of [[newSignInEmail,emailChangeAddressError],[currentSignInPassword,emailChangePasswordError]]){
    input.setAttribute('aria-describedby',indicator.id);
    indicator.setAttribute('aria-live','polite');
    input.addEventListener('input',()=>{
        showEmailChangeError(input,indicator);
        if(emailChangeStatus.dataset.state==='error')showEmailChangeStatus();
    });
}
emailChange.addEventListener('toggle',()=>{
    if(!emailChange.open){
        currentSignInPassword.value='';
        setSignInPasswordVisible(false);
        showEmailChangeError(currentSignInPassword,emailChangePasswordError);
    }
});
emailChangeForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const user=auth.currentUser, generation=epoch;
    if(!user?.email||!user.emailVerified||sendEmailChange.disabled||emailChange.hidden)return;
    const address=newSignInEmail.value.trim();
    showEmailChangeError(newSignInEmail,emailChangeAddressError);
    showEmailChangeError(currentSignInPassword,emailChangePasswordError);
    showEmailChangeStatus();
    if(address.toLowerCase()===user.email.toLowerCase()){
        showEmailChangeError(newSignInEmail,emailChangeAddressError,'Enter an address different from your current sign-in email.');
        newSignInEmail.focus();
        return;
    }
    const canContinue=()=>auth.currentUser===user&&generation===epoch;
    newSignInEmail.readOnly=currentSignInPassword.readOnly=sendEmailChange.disabled=toggleSignInPassword.disabled=true;
    sendEmailChangeLabel.textContent='Sending link…';
    showEmailChangeStatus('Checking your sign-in…','','pending');
    try{
        const credential=EmailAuthProvider.credential(user.email,currentSignInPassword.value);
        currentSignInPassword.value='';
        setSignInPasswordVisible(false);
        await reauthenticateWithCredential(user,credential);
        if(!canContinue())return;
        await syncTeacherSignInEmail(user);
        if(!canContinue())return;
        await verifyBeforeUpdateEmail(user,address,auth.emulatorConfig?undefined:{url:'https://lakbaypanahon.web.app/pages/login.html'});
        if(!canContinue())return;
        emailChangeForm.reset();
        showEmailChangeStatus(auth.emulatorConfig?'Verification link ready':'Check your new inbox',auth.emulatorConfig
            ? `Open the Firebase emulator link for ${address} to confirm the change.`
            : `We sent a link to ${address}. Check Spam if you don’t see it. After confirming, sign in with your new email.`,'success');
    }catch(error){
        if(!canContinue())return;
        const message={
            'auth/wrong-password':'The current password is incorrect. Enter it again and retry.',
            'auth/invalid-credential':'The current password could not be confirmed. Enter it again and retry.',
            'auth/email-already-in-use':'This email is already in use. Enter another address.',
            'auth/invalid-email':'Enter a valid email address.',
            'auth/requires-recent-login':'Your session needs to be refreshed. Sign in again and retry.',
            'auth/too-many-requests':'Too many attempts. Wait a few minutes, then retry.'
        }[error.code]||'The verification link could not be sent. Try again while signed in with your current email.';
        if(['auth/wrong-password','auth/invalid-credential'].includes(error.code)){
            showEmailChangeError(currentSignInPassword,emailChangePasswordError,message);
            showEmailChangeStatus();
            if(emailChange.open)currentSignInPassword.focus();
        }else if(['auth/email-already-in-use','auth/invalid-email'].includes(error.code)){
            showEmailChangeError(newSignInEmail,emailChangeAddressError,message);
            showEmailChangeStatus();
            if(emailChange.open)newSignInEmail.focus();
        }else{
            showEmailChangeStatus('Couldn’t send verification link',message,'error');
        }
    }finally{
        if(canContinue()){
            newSignInEmail.readOnly=currentSignInPassword.readOnly=sendEmailChange.disabled=toggleSignInPassword.disabled=false;
            sendEmailChangeLabel.textContent='Send verification link';
        }
    }
});
const securityPassword=node('section',null,securityOptions,'account-security-option account-security-password');
const securityPasswordIcon=node('span',null,securityPassword,'account-security-row-icon');
addAccountIcon(securityPasswordIcon,'M15 3a6 6 0 0 0-5.3 8.8L3 18.5V21h3l2-2v-2h2l2-2a6 6 0 1 0 3-12Zm2 4h.01');
const securityPasswordDetails=node('div',null,securityPassword,'account-security-details');
node('h2','Reset your password',securityPasswordDetails);
node('p','Send a reset link to your sign-in email to choose a new password.',securityPasswordDetails,'teacher-note');
let teacherResetTimer;
const resetPassword = button('', securityPasswordDetails, async () => {
    const user = auth.currentUser;
    if (!user?.email || resetPassword.disabled) return;
    const generation=epoch;
    resetPassword.disabled = true;
    resetPasswordLabel.textContent='Sending email…';
    showPasswordResetStatus('pending','Sending your reset link','This should only take a moment.');
    const emulator = Boolean(auth.emulatorConfig);
    try {
        await sendPasswordResetEmail(auth, user.email, emulator ? undefined : { url: 'https://lakbaypanahon.web.app/pages/login.html' });
        if(auth.currentUser!==user||generation!==epoch)return;
        resetPassword.dataset.sent='true';
        showPasswordResetStatus('success',emulator?'Reset link generated':'Password reset email sent',emulator
            ? 'Open the link in the Firebase emulator log to finish.'
            : 'Open the link to choose a new password. Check Spam or Junk if it hasn’t arrived.',user.email);
        const resendAt=Date.now()+60000;
        function updateCooldown(){
            if(auth.currentUser!==user||generation!==epoch)return;
            const seconds=Math.max(0,Math.ceil((resendAt-Date.now())/1000));
            resetPasswordLabel.textContent=seconds?`Resend in ${seconds}s`:'Resend password reset email';
            resetPassword.disabled=seconds>0;
            if(seconds)teacherResetTimer=setTimeout(updateCooldown,1000);
        }
        updateCooldown();
    } catch (error) {
        if(auth.currentUser!==user||generation!==epoch)return;
        const limited=['auth/too-many-requests','auth/quota-exceeded'].includes(error.code);
        showPasswordResetStatus('error',limited?'Too many reset requests':'Couldn’t send the reset email',limited
            ? 'Wait a few minutes before trying again.'
            : 'The reset email could not be sent. Check your connection and try again.');
        resetPasswordLabel.textContent='Try sending again';
        resetPassword.disabled=false;
    }
},false);
resetPassword.id='teacherPasswordReset';
const resetPasswordLabel=node('span','Send password reset email',resetPassword);
addAccountIcon(resetPassword,'M3 5l18 7-18 7 3-7-3-7Zm3 7h15');
const accountSecurityStatus=node('div',null,securityPasswordDetails,'account-password-reset-status');
accountSecurityStatus.id='teacherAccountSecurityStatus';
accountSecurityStatus.setAttribute('role','status');
accountSecurityStatus.setAttribute('aria-atomic','true');
const resetStatusIcon=node('span',null,accountSecurityStatus,'account-password-reset-status-icon');
addAccountIcon(resetStatusIcon,'M20 12a8 8 0 1 1-8-8');
const resetStatusCopy=node('div',null,accountSecurityStatus,'account-password-reset-status-copy');
const resetStatusTitle=node('strong',null,resetStatusCopy);
const resetStatusRecipient=node('span',null,resetStatusCopy,'account-password-reset-recipient');
const resetStatusMessage=node('p',null,resetStatusCopy);
const resetStatusGlyphs={pending:'M20 12a8 8 0 1 1-8-8',success:'M4 12l5 5L20 6',error:'M12 5v9m0 4h.01'};
function showPasswordResetStatus(state='',title='',message='',recipient=''){
    accountSecurityStatus.dataset.state=state;
    resetStatusTitle.textContent=title;
    resetStatusMessage.textContent=message;
    resetStatusRecipient.textContent=recipient;
    resetStatusRecipient.hidden=!recipient;
    if(state)resetStatusIcon.querySelector('path').setAttribute('d',resetStatusGlyphs[state]);
}
showPasswordResetStatus();
const displayPanel=node('section',null,accountSettings,'account-appearance-layout');
displayPanel.id='account-display';
const appearanceHeader=node('header',null,displayPanel,'account-appearance-header');
const appearanceIcon=node('span',null,appearanceHeader,'account-security-icon');
addAccountIcon(appearanceIcon,'M3 4h18v12H3zM8 21h8m-4-5v5');
const appearanceHeaderCopy=node('div',null,appearanceHeader);
node('h1','Workspace appearance',appearanceHeaderCopy);
node('p','Preview your preferences, then save them for this browser.',appearanceHeaderCopy,'teacher-note');
const appearanceControls=node('div',null,displayPanel,'account-appearance-controls');
const appearanceDisplay=node('section',null,appearanceControls,'account-appearance-card account-appearance-display');
const appearanceDisplayTitle=node('h2','Display',appearanceDisplay);
addAccountIcon(appearanceDisplayTitle,'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3.5 5.5-2 5-5 2 2-5 5-2Z');
const appearanceSurface=node('div',null,appearanceDisplay,'account-appearance-setting');
const surfaceHeading=node('h3','Reading surface',appearanceSurface);
surfaceHeading.id='teacher-surface-heading';
const surfaceCards=node('div',null,appearanceSurface,'account-surface-options');
surfaceCards.setAttribute('role','group');
surfaceCards.setAttribute('aria-labelledby',surfaceHeading.id);
const appearanceText=node('div',null,appearanceDisplay,'account-appearance-setting');
const sizeHeading=node('h3','Text size',appearanceText);
sizeHeading.id='teacher-text-size-heading';
const sizeChoices=node('div',null,appearanceText,'account-appearance-size-options');
sizeChoices.setAttribute('role','group');
sizeChoices.setAttribute('aria-labelledby',sizeHeading.id);
const appearancePreview=node('section',null,displayPanel,'account-appearance-card account-appearance-preview');
const appearancePreviewHeader=node('header',null,appearancePreview,'account-appearance-preview-header');
const appearancePreviewTitle=node('h2','Live preview',appearancePreviewHeader);
addAccountIcon(appearancePreviewTitle,'M3 6h6l3 2 3-2h6v12h-6l-3 2-3-2H3zM12 8v12');
const appearancePreviewState=node('span',null,appearancePreviewHeader,'account-appearance-preview-state');
const sample=node('div',null,appearancePreview,'account-reading-preview');
const sampleMode=node('div',null,sample,'account-reading-preview-mode');
const sampleSurface=node('span',null,sampleMode,'account-reading-preview-surface');
const sampleSize=node('span',null,sampleMode,'account-reading-preview-size');
const sampleArtwork=node('span',null,sample,'account-reading-preview-art');
sampleArtwork.setAttribute('aria-hidden','true');
const sampleBoat=node('img',null,sampleArtwork);
sampleBoat.src='../assets/artifacts/balangay.png';
sampleBoat.alt='';
sampleBoat.width=480;
sampleBoat.height=240;
const sampleCopy=node('div',null,sample,'account-reading-preview-copy');
node('strong','Trade and travel by balangay',sampleCopy);
node('p','See how early Philippine communities traveled and traded by boat.',sampleCopy);
const systemReducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let sampleAnimation;
const appearanceAccessibility=node('section',null,appearanceControls,'account-appearance-card account-appearance-accessibility');
const appearanceAccessibilityTitle=node('h2','Accessibility',appearanceAccessibility);
addAccountIcon(appearanceAccessibilityTitle,'M12 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM5 9l7 2 7-2m-7 2v4m0 0-3 5m3-5 3 5');
const accessibilityOptions=node('div',null,appearanceAccessibility,'account-appearance-accessibility-options');
const appearanceFooter=node('footer',null,appearancePreview,'account-appearance-footer');
const preferenceStatus=node('p',null,appearanceFooter,'account-appearance-status');
preferenceStatus.setAttribute('role','status');
preferenceStatus.tabIndex=-1;
const appearanceActions=node('div',null,appearanceFooter,'account-appearance-actions');
button('Restore defaults',appearanceActions,()=>{
    appearanceDraft={...appearanceDefaults};
    renderAppearanceDraft();
});
const discardAppearance=button('Discard changes',appearanceActions,()=>{
    appearanceDraft={...appliedAppearance};
    renderAppearanceDraft('Changes discarded.');
});
const saveAppearance=button('Save changes',appearanceActions,()=>{
    if(saveAppearance.disabled)return;
    const detail={preferences:{...appearanceDraft},applied:false,saved:false};
    document.dispatchEvent(new CustomEvent('lakbay:save-teacher-appearance',{detail}));
    if(!detail.applied){
        renderAppearanceDraft('Preferences could not be applied. Refresh and try again.');
        return;
    }
    appliedAppearance={...appearanceDraft};
    renderAppearanceDraft(detail.saved?'Appearance saved in this browser.':'Appearance applied for this visit. This browser could not save all preferences.');
},false);

function savedAppearance(key){
    try{return localStorage.getItem(key);}catch{return null;}
}
function updateAppearanceChoices(group,value){
    for(const choice of group.querySelectorAll('button'))choice.setAttribute('aria-pressed',String(choice.value===value));
}
const appearanceDefaults={surface:'paper',size:'standard',contrast:false,motion:false};
const readingSizes=[['standard','Standard'],['large','Large'],['larger','Extra large']];
const savedSize=savedAppearance('lakbay-reading-size');
let appliedAppearance={
    surface:savedAppearance('lakbay.reading-surface')==='dark'?'dark':'paper',
    size:readingSizes.some(([value])=>value===savedSize)?savedSize:appearanceDefaults.size,
    contrast:savedAppearance('lakbay-high-contrast')==='on',
    motion:savedAppearance('lakbay-reduce-motion')==='on'
};
let appearanceDraft={...appliedAppearance};
const appearanceSwitches=new Map();
function renderAppearanceDraft(status){
    const previewChanged=sample.dataset.surface&&(
        sample.dataset.surface!==appearanceDraft.surface||
        sample.dataset.textSize!==appearanceDraft.size||
        sample.dataset.highContrast!==String(appearanceDraft.contrast)||
        sample.dataset.reducedMotion!==String(appearanceDraft.motion)
    );
    sampleAnimation?.cancel();
    updateAppearanceChoices(surfaceCards,appearanceDraft.surface);
    updateAppearanceChoices(sizeChoices,appearanceDraft.size);
    for(const [key,control] of appearanceSwitches){
        control.setAttribute('aria-checked',String(appearanceDraft[key]));
        control.querySelector('.account-accessibility-switch-value').textContent=appearanceDraft[key]?'On':'Off';
    }
    sample.dataset.surface=appearanceDraft.surface;
    sample.dataset.textSize=appearanceDraft.size;
    sample.dataset.highContrast=String(appearanceDraft.contrast);
    sample.dataset.reducedMotion=String(appearanceDraft.motion);
    sampleSurface.textContent=appearanceDraft.surface==='dark'?'Deep navy':'Soft navy';
    sampleSize.textContent=readingSizes.find(([value])=>value===appearanceDraft.size)[1]+' text';
    if(previewChanged&&!appearanceDraft.motion&&!systemReducedMotion.matches){
        sampleAnimation=sample.animate([{opacity:.8,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'});
    }
    const dirty=Object.keys(appearanceDraft).some(key=>appearanceDraft[key]!==appliedAppearance[key]);
    appearanceFooter.dataset.dirty=String(dirty);
    appearancePreviewState.dataset.dirty=String(dirty);
    appearancePreviewState.textContent=dirty?'Unsaved preview':'Saved appearance';
    const actionFocused=document.activeElement===saveAppearance||document.activeElement===discardAppearance;
    saveAppearance.hidden=discardAppearance.hidden=!dirty;
    saveAppearance.disabled=discardAppearance.disabled=!dirty;
    preferenceStatus.textContent=status??(dirty?'Unsaved changes':'');
    if(!dirty&&actionFocused)preferenceStatus.focus({preventScroll:true});
}
for(const [value,title] of [['dark','Deep navy'],['paper','Soft navy']]){
    const control=button('',surfaceCards,()=>{
        if(appearanceDraft.surface===value)return;
        appearanceDraft.surface=value;
        renderAppearanceDraft();
    });
    control.value=control.dataset.surface=value;
    const preview=node('span',null,control,'account-surface-sample');
    preview.setAttribute('aria-hidden','true');
    node('span',null,preview,'account-surface-sample-bar');
    node('span',null,preview,'account-surface-sample-rail');
    const lines=node('span',null,preview,'account-surface-sample-lines');
    for(let line=0;line<3;line++)node('i',null,lines);
    node('strong',title,control,'account-surface-label');
    node('span',null,control,'account-display-selection').setAttribute('aria-hidden','true');
}
for(const [value,label] of readingSizes){
    const control=button('',sizeChoices,()=>{
        if(appearanceDraft.size===value)return;
        appearanceDraft.size=value;
        renderAppearanceDraft();
    });
    control.value=value;
    node('span','Aa',control,'account-size-sample').setAttribute('aria-hidden','true');
    node('strong',label,control);
    node('span',null,control,'account-display-selection').setAttribute('aria-hidden','true');
}
for(const [key,title,copy,path] of [
    ['contrast','Higher contrast','Make borders and controls easier to distinguish.','M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 3v12'],
    ['motion','Reduce motion','Use fewer animations and calmer transitions.','M3 7h5l2 10 4-10 2 10h5']
]){
    const row=node('div',null,accessibilityOptions,'account-preference-row');
    row.dataset.appearancePreference=key;
    const icon=node('span',null,row,'account-security-row-icon');
    addAccountIcon(icon,path);
    const copyBox=node('div',null,row);
    node('strong',title,copyBox);
    const description=node('p',copy,copyBox,'teacher-note');
    description.id=`teacher-appearance-${key}-help`;
    const control=button('',row,()=>{
        appearanceDraft[key]=!appearanceDraft[key];
        renderAppearanceDraft();
    });
    appearanceSwitches.set(key,control);
    control.setAttribute('role','switch');
    control.setAttribute('aria-label',title);
    control.setAttribute('aria-describedby',description.id);
    node('span',null,control,'account-accessibility-switch-track').setAttribute('aria-hidden','true');
    node('span',null,control,'account-accessibility-switch-value').setAttribute('aria-hidden','true');
}
renderAppearanceDraft();
const verificationShield='M12 3 3 7v6c0 5 9 8 9 8s9-3 9-8V7l-9-4Z';
const verifiedShield=verificationShield+'m-4 9 3 3 5-6';
const verificationPanel=node('section',null,accountSettings,'account-settings-card account-verification-panel');
verificationPanel.id='account-verification';
const verificationCredential=node('div',null,verificationPanel,'account-verification-credential');
const verificationBanner=node('header',null,verificationCredential,'account-verification-banner');
const verificationCopy=node('div',null,verificationBanner,'account-verification-copy');
node('h1','Teacher verification',verificationCopy);
const verificationStatus=node('p','Checking your application...',verificationCopy,'account-verification-status');
verificationStatus.setAttribute('role','status');
const verificationSeal=node('div',null,null,'account-verification-seal');
verificationSeal.setAttribute('aria-hidden','true');
verificationBanner.prepend(verificationSeal);
addAccountIcon(node('div',null,verificationSeal,'account-verification-seal-approved'),verifiedShield);
addAccountIcon(node('div',null,verificationSeal,'account-verification-seal-neutral'),verificationShield);
const verificationSummary=node('div',null,verificationCredential,'account-verification-summary');
const verificationDetails=node('dl',null,verificationSummary,'account-verification-facts');
const applicationLink=node('a',null,verificationSummary,'account-verification-record');
applicationLink.href='teacher-application.html?view=record';
addAccountIcon(node('span',null,applicationLink,'account-verification-record-icon'),'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6');
const verificationRecordCopy=node('span',null,applicationLink,'account-verification-record-copy');
node('strong','View teacher application',verificationRecordCopy);
node('span','Your submission and the reviewer’s decision',verificationRecordCopy);
addAccountIcon(node('span',null,applicationLink,'account-verification-record-arrow'),'M4 12h15m-6-6 6 6-6 6');
const nameCorrection=node('details',null,null,'account-name-correction');
nameCorrection.hidden=true;
const nameCorrectionToggle=node('summary',null,nameCorrection,'account-correction-summary');
const correctionIcon=node('span',null,nameCorrectionToggle,'account-correction-icon');
addAccountIcon(correctionIcon,'M4 16v4h4l11-11-4-4L4 16Zm9-9 4 4');
const correctionSummaryCopy=node('span',null,nameCorrectionToggle,'account-correction-summary-copy');
const correctionTitle=node('strong','Request a name correction',correctionSummaryCopy);
const correctionSubtitle=node('span','Fix a spelling mistake or update your approved name.',correctionSummaryCopy);
const correctionChevron=node('span',null,nameCorrectionToggle,'account-correction-chevron');
correctionChevron.setAttribute('aria-hidden','true');
let correctionSubmitting=false,lastNameCorrection;
const correctionBody=node('div',null,nameCorrection,'account-correction-body');
const correctionNotice=node('div',null,null,'account-correction-notice');
correctionNotice.hidden=true;
correctionNotice.setAttribute('role','status');
const correctionNoticeTitle=node('strong','Administrator review',correctionNotice);
const nameCorrectionStatus=node('p',null,correctionNotice);
const refreshCorrection=button('Refresh request status',correctionBody,()=>loadAccountDetails());
refreshCorrection.classList.add('account-correction-retry');
refreshCorrection.hidden=true;
const nameCorrectionForm=node('form',null,correctionBody,'account-correction-form');
nameCorrectionForm.hidden=true;
nameCorrectionForm.noValidate=true;
const correctionNameField=node('div',null,nameCorrectionForm,'account-correction-field');
const correctionNameLabel=node('label','Corrected full name',correctionNameField);
addAccountIcon(correctionNameLabel,'M4 6h16v12H4zM8 14a2 2 0 0 1 4 0m-2-2a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3m5-2h2m-2 4h2');
const correctionName=node('input',null,correctionNameField);
correctionName.id='teacherCorrectedName';
correctionNameLabel.htmlFor=correctionName.id;
correctionName.required=true;correctionName.maxLength=100;correctionName.autocomplete='name';
const correctionNameHint=node('p','Enter your full name and include your suffix if you use one, such as Jr. or III.',correctionNameField,'account-correction-hint');
correctionNameHint.id='teacherNameCorrectionNameHint';
const correctionNameError=node('p',null,correctionNameField,'account-correction-field-error');
correctionNameError.id='teacherNameCorrectionNameError';
const correctionReasonField=node('div',null,nameCorrectionForm,'account-correction-field');
const correctionReasonLabel=node('label','Reason for the correction',correctionReasonField);
addAccountIcon(correctionReasonLabel,'M6 4h9l3 3v13H6zM14 4v4h4M9 12h6m-6 4h6');
const correctionReason=node('textarea',null,correctionReasonField);
correctionReason.id='teacherCorrectionReason';
correctionReasonLabel.htmlFor=correctionReason.id;
correctionReason.required=true;correctionReason.minLength=5;correctionReason.maxLength=500;correctionReason.rows=3;
const correctionReasonHelp=node('div',null,correctionReasonField,'account-correction-field-help');
const correctionReasonHint=node('p','Describe what needs correcting.',correctionReasonHelp,'account-correction-hint');
correctionReasonHint.id='teacherNameCorrectionReasonHint';
const correctionReasonCount=node('span','0 / 500',correctionReasonHelp,'account-correction-count');
correctionReasonCount.setAttribute('aria-hidden','true');
const correctionReasonError=node('p',null,correctionReasonField,'account-correction-field-error');
correctionReasonError.id='teacherNameCorrectionReasonError';
const correctionActions=node('div',null,nameCorrectionForm,'teacher-actions account-correction-actions');
const requestNameButton=node('button',null,correctionActions);
requestNameButton.type='submit';
const requestNameLabel=node('span','Send correction request',requestNameButton);
addAccountIcon(requestNameButton,'M5 12h13m-6-6 6 6-6 6');
const correctionFeedback=node('p',null,correctionBody,'teacher-note account-feedback');
correctionFeedback.id='teacherNameCorrectionFeedback';
correctionFeedback.setAttribute('role','status');
for(const [input,hint,error] of [[correctionName,correctionNameHint,correctionNameError],[correctionReason,correctionReasonHint,correctionReasonError]]){
    input.setAttribute('aria-describedby',`${hint.id} ${error.id}`);
    error.setAttribute('aria-live','polite');
    input.addEventListener('input',()=>{
        input.removeAttribute('aria-invalid');
        error.textContent='';
        accountFeedback(correctionFeedback,'');
    });
}
correctionReason.addEventListener('input',()=>{
    correctionReasonCount.textContent=`${correctionReason.value.length} / ${correctionReason.maxLength}`;
});
function resetNameCorrectionForm(){
    nameCorrectionForm.reset();
    correctionName.removeAttribute('aria-invalid');
    correctionReason.removeAttribute('aria-invalid');
    correctionNameError.textContent='';
    correctionReasonError.textContent='';
    correctionReasonCount.textContent=`0 / ${correctionReason.maxLength}`;
    accountFeedback(correctionFeedback,'');
}
function setCorrectionSubmitting(saving){
    correctionSubmitting=saving;
    profileEditButton.disabled=saving||avatarSaving;
    correctionName.readOnly=correctionReason.readOnly=saving;
    requestNameButton.disabled=saving||accountDetailsLoading;
    requestNameLabel.textContent=saving?'Sending request…':'Send correction request';
    refreshCorrection.disabled=saving||accountDetailsLoading||avatarSaving;
}
function renderTeacherNameRequest(request,verified){
    lastNameCorrection=request;
    nameCorrection.hidden=!verified;
    correctionNotice.hidden=!verified;
    const pending=request?.status==='pending';
    const unavailable=request===undefined;
    correctionTitle.textContent=pending?'Name correction in review':'Request a name correction';
    correctionSubtitle.textContent=pending?'View your requested name and review status.':'Fix a spelling mistake or update your approved name.';
    nameCorrectionForm.hidden=unavailable||pending;
    refreshCorrection.hidden=!unavailable&&!pending;
    correctionNotice.dataset.state=unavailable?'error':request?.status||'review';
    correctionNoticeTitle.textContent=unavailable?'Request status unavailable'
        :pending?'Awaiting administrator review'
        :request?.status==='approved'?'Previous request approved'
        :request?.status==='declined'?'Previous request declined'
        :'Administrator review';
    nameCorrectionStatus.textContent=unavailable?'Refresh the status to check whether you can send a request.'
        :pending?`Requested name: ${request.name}. Your current name stays in place until approval.`
        :request?.status==='approved'?'Your current approved name reflects the correction.'
        :request?.status==='declined'?'Contact your administrator if you need help with the decision.'
        :'Your current name stays on your profile and in classrooms until an administrator approves the change.';
}
nameCorrectionForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(correctionSubmitting||accountDetailsLoading||nameCorrectionForm.hidden)return;
    const generation=epoch, user=auth.currentUser;
    let values;
    try{
        values=teacherNameCorrectionDetails(correctionName.value,correctionReason.value);
        if(values.name===accountNameBaseline)throw Object.assign(Error('Enter a name different from your current approved name.'),{field:'name'});
    }catch(error){
        const [input,indicator]=error.field==='reason'?[correctionReason,correctionReasonError]:[correctionName,correctionNameError];
        input.setAttribute('aria-invalid','true');
        indicator.textContent=error.message;
        input.focus();
        return;
    }
    correctionName.removeAttribute('aria-invalid');
    correctionReason.removeAttribute('aria-invalid');
    correctionNameError.textContent='';
    correctionReasonError.textContent='';
    setCorrectionSubmitting(true);
    accountFeedback(correctionFeedback,'Sending your request...','pending');
    try{
        const request=await requestTeacherNameCorrection(values.name,values.reason,lastNameCorrection);
        if(generation!==epoch||auth.currentUser!==user)return;
        renderTeacherNameRequest(request,true);
        nameCorrectionToggle.focus();
        if(request.status==='pending'&&request.name===values.name&&request.reason===values.reason){
            resetNameCorrectionForm();
        }else{
            accountFeedback(correctionFeedback,request.status==='pending'
                ?'Your draft is kept here. You can send it after the pending request is reviewed.'
                :'An administrator reviewed the previous request. Check the latest approved name before sending this draft.','pending');
        }
    }catch(error){
        if(generation===epoch&&auth.currentUser===user){
            const code=String(error.code||'').split('/').pop();
            const text=code==='permission-denied'?'This account cannot send a correction right now. Refresh the request status to check your access.'
                :error.code?'We could not confirm that your request was sent. Your draft is still here. Refresh the request status or try again.':error.message;
            if(error.code)refreshCorrection.hidden=false;
            accountFeedback(correctionFeedback,text,'error');
        }
    }finally{
        if(generation===epoch){
            setCorrectionSubmitting(false);
            if(lastNameCorrection?.status==='approved')void loadAccountDetails();
        }
    }
});
const planPanel=node('section',null,accountSettings);
planPanel.id='teacher-plan';
planPanel.hidden=true;
const planHero=node('header',null,planPanel,'teacher-plan-hero');
const planHeroCopy=node('div',null,planHero,'teacher-plan-hero-copy');
const backToSettings=node('a','Account settings',planHeroCopy,'teacher-plan-back');
backToSettings.href=teacherRoutes.settings+'#account-profile';
const planTitle=node('h1','My Plan',planHeroCopy);
planTitle.id='teacherPlanTitle';
planPanel.setAttribute('aria-labelledby',planTitle.id);
node('p','Manage classroom capacity and review your subscription.',planHeroCopy);
node('span',null,planHero,'teacher-plan-hero-mark').setAttribute('aria-hidden','true');
const planOverviewDetails=node('div',null,planPanel,'teacher-plan-overview-details');
const planDetails=node('div',null,planPanel,'teacher-plan-details');
let displayedPlanCapacity;
const dashboardPlanNotice=node('aside',null,null,'teacher-plan-notice teacher-plan-dashboard-notice');
dashboardPlanNotice.hidden=true;
dashboardPlanNotice.setAttribute('aria-live','polite');
document.querySelector('.teacher-intro').after(dashboardPlanNotice);
const planNoticeWindow=7*86400000;
const planDate=ms=>new Intl.DateTimeFormat('en-PH',{dateStyle:'long',timeZone:'Asia/Manila'}).format(ms);

function currentPlanNotice() {
    if(!teacherPlan?.enabled||teacherPlan.sandboxPremium)return null;
    const now=Date.now();
    const {pilotExpiresAt:expiresAt,updatedAt}=teacherPlan;
    if(expiresAt>now){
        if(expiresAt-now<=planNoticeWindow)return {state:'ending',title:`Teacher Lakbay Plus pilot ends on ${planDate(expiresAt)}`,dashboard:true,
            message:'Your classes and student progress stay available. After your pilot ends, the Teacher Lakbay Free limit applies to new classes and report exports end.'};
        return {state:'active',title:'Teacher Lakbay Plus pilot is active',dashboard:now-updatedAt<=planNoticeWindow,
            message:`You have access through ${planDate(expiresAt)} (Philippine time).`};
    }
    const endedAt=teacherPlan.endedAt||expiresAt;
    if(endedAt)return {state:'ended',title:`Teacher Lakbay Plus pilot ended on ${planDate(endedAt)}`,dashboard:now-endedAt<=planNoticeWindow,
        message:'Your classes and student progress are still available on Teacher Lakbay Free.'};
    return null;
}
function writePlanNotice(target, notice, dashboard=false){
    target.replaceChildren();target.dataset.state=notice.state;
    const copy=node('div',null,target,'teacher-plan-notice-copy');
    node('h2',notice.title,copy);
    if(!dashboard)node('p',notice.message,copy);
    if(dashboard)node('a','View My Plan',target,'teacher-plan-class-link').href=myPlanURL;
}
function renderDashboardPlanNotice(){
    const notice=routeName==='overview'?currentPlanNotice():null;
    dashboardPlanNotice.hidden=!notice?.dashboard;
    if(dashboardPlanNotice.hidden)dashboardPlanNotice.replaceChildren();
    else writePlanNotice(dashboardPlanNotice,notice,true);
}
function syncPlanControls(){
    updateSidebarPlan();
    renderDashboardPlanNotice();
    if(!workspaceReady)return;
    if(routeName==='classes')applyArchiveState();
    if(routeName==='students'&&!selected)renderAllClassRoster();
    if(routeName==='settings'&&location.hash==='#teacher-plan'&&!planRequestInProgress)void renderMyPlan();
}
function schedulePlanNotice(){
    updateSidebarPlan();
    clearTimeout(planNoticeTimer);
    const now=Date.now(), remaining=(teacherPlan?.expiresAt??0)-now;
    if(remaining<=0)return;
    const untilChange=remaining>planNoticeWindow?remaining-planNoticeWindow:remaining;
    planNoticeTimer=setTimeout(()=>{
        syncPlanControls();
        schedulePlanNotice();
    },Math.min(untilChange+20,2147000000));
}
function cardCheckout(parent,label,continuePayment,renderDetails,onComplete) {
    const dialog=node('dialog',null,parent,'teacher-payment-dialog');
    const header=node('header',null,dialog,'teacher-payment-header');
    const branding=node('div',null,header,'teacher-payment-brand');
    node('span',null,branding,'teacher-payment-brand-mark').setAttribute('aria-hidden','true');
    const headerCopy=node('div',null,branding);
    const heading=node('h3','Subscription checkout',headerCopy);
    heading.id='teacherPaymentHeading';
    heading.tabIndex=-1;
    dialog.setAttribute('aria-labelledby',heading.id);
    const close=button('×',header,dismissCheckout);
    close.setAttribute('aria-label','Close checkout');
    const layout=node('div',null,dialog,'teacher-payment-layout');
    const summary=node('section',null,layout,'teacher-payment-order');
    summary.setAttribute('aria-labelledby','teacherPaymentPlanName');
    const plan=node('div',null,summary,'teacher-payment-order-hero');
    node('h4','Teacher Lakbay Plus',plan,'teacher-payment-plan-name').id='teacherPaymentPlanName';
    const price=node('p',null,plan,'teacher-payment-price');
    node('strong','₱199.00',price);
    node('span','per month',price);
    const planTerms=node('div',null,summary,'teacher-payment-order-body');
    const benefits=node('ul',null,planTerms,'teacher-payment-benefits');
    node('li','Up to 5 active classes',benefits);
    node('li','CSV downloads and printable reports',benefits);
    const checkout=node('div',null,layout,'teacher-payment-checkout');
    const paymentHeader=node('div',null,checkout,'teacher-payment-card-header');
    node('span',null,paymentHeader,'teacher-payment-card-icon').setAttribute('aria-hidden','true');
    node('h4','Payment method',paymentHeader);
    const networks=node('ul',null,paymentHeader,'teacher-payment-networks');
    networks.setAttribute('aria-label','Card networks');
    for(const network of ['Visa','Mastercard','JCB']){
        const item=node('li',null,networks);
        const logo=node('img',null,item);
        logo.alt=network;
        logo.width=120;
        logo.height=80;
        logo.src=`../assets/payment/${network.toLowerCase()}.svg`;
        logo.addEventListener('error',()=>item.replaceChildren(network),{once:true});
    }
    const paymentDetails=node('div',null,checkout,'teacher-payment-details');
    const receipt=node('section',null,dialog,'teacher-payment-receipt');
    receipt.hidden=true;
    const syncPaymentForm=renderDetails(paymentDetails,async()=>{
        close.disabled=true;
        try {
            const plan=await continuePayment();
            if(!plan?.sandboxPremium)throw Object.assign(Error('Payment is still unconfirmed.'),{code:'payment-unconfirmed'});
            layout.hidden=true;
            receipt.hidden=false;
            const resultHeader=node('div',null,receipt,'teacher-payment-receipt-header');
            const mark=node('span','✓',resultHeader,'teacher-payment-success-mark');
            mark.setAttribute('aria-hidden','true');
            const title=node('h4','Teacher Lakbay Plus is active',resultHeader);
            title.tabIndex=-1;
            node('p','You can now manage up to five active classes and download reports. You weren’t charged.',resultHeader);
            const renewal=new Intl.DateTimeFormat('en-PH',{dateStyle:'long',timeZone:'Asia/Manila'}).format(plan.sandbox.periodEnd);
            const receiptDetails=node('dl',null,receipt,'teacher-payment-receipt-details');
            node('dt','Plus access through',receiptDetails);
            node('dd',renewal,receiptDetails);
            button('Done',receipt,dismissCheckout,false).classList.add('teacher-payment-receipt-done');
            dialog.scrollTop=0;
            title.focus();
        } finally {close.disabled=false;}
    });
    async function dismissCheckout() {
        if(!dialog.open||close.disabled||dialog.hasAttribute('data-closing'))return;
        dialog.setAttribute('data-closing','');
        const exit=dialog.getAnimations?.().find(animation=>animation.animationName==='teacher-payment-close');
        if(exit){
            layout.inert=true;
            receipt.inert=true;
            let timeout;
            try {
                await Promise.race([exit.finished,new Promise(resolve=>{timeout=setTimeout(resolve,250);})]);
            } catch {} finally {clearTimeout(timeout);}
        }
        dialog.removeAttribute('data-closing');
        layout.inert=false;
        receipt.inert=false;
        if(dialog.open){
            dialog.close();
            restoreCheckoutFocus();
        }
    }
    dialog.addEventListener('cancel',event=>{
        event.preventDefault();
        void dismissCheckout();
    });
    const upgrade=button(label,parent,()=>{
        if(dialog.open)return;
        dialog.showModal();
        syncPaymentForm?.();
        dialog.scrollTop=0;
        heading.focus({preventScroll:true});
    },false);
    upgrade.classList.add('teacher-plan-upgrade-button');
    function restoreCheckoutFocus() {
        if(!dialog.open&&receipt.hidden&&upgrade.isConnected&&!upgrade.disabled)upgrade.focus({preventScroll:true});
    }
    dialog.addEventListener('close',()=>{
        if(!receipt.hidden||dialog.dataset.embedded)onComplete?.();
        else {
            restoreCheckoutFocus();
            requestAnimationFrame(()=>{
                if(document.activeElement===document.body)restoreCheckoutFocus();
            });
        }
    });
    parent.prepend(upgrade);
    return upgrade;
}
async function renderMyPlan(generation = epoch, focusTarget = null) {
    if(planPanel.querySelector('.teacher-payment-dialog[open]'))return;
    planOverviewDetails.replaceChildren();
    planDetails.replaceChildren();
    if (!teacherPlan?.enabled) {
        const note=node('p',teacherPlan ? 'Teacher plans are not available yet.' : 'Your plan could not load. Check your connection and try again.',planDetails,'teacher-note');
        note.setAttribute('role','status');
        if(!teacherPlan){
            const retry=button('Try again',planDetails,async()=>{
                if(retry.disabled||generation!==epoch)return;
                retry.disabled=true;
                note.textContent='Checking your plan…';
                await initializeTeacherPlan(auth.currentUser,generation);
                if(generation!==epoch||!retry.isConnected)return;
                if(teacherPlan)await renderMyPlan(generation);
                else {
                    note.textContent='We still couldn’t load your plan. Check your connection and try again.';
                    retry.disabled=false;
                    retry.focus();
                }
            });
        }
        return;
    }
    const premium = hasPremiumTools(), limit = premium ? teacherPlan.classLimit : 1;
    const billing=teacherPlan.sandbox;
    const summary=node('div',null,planOverviewDetails,'teacher-plan-summary');
    summary.dataset.plan=premium?'premium':'free';
    const identity=node('section',null,summary,'teacher-plan-identity');
    const identityHeader=node('div',null,identity,'teacher-plan-identity-header');
    const planName=node('div',null,identityHeader,'teacher-plan-name');
    const sandboxPremium=premium&&teacherPlan.sandboxPremium;
    node('span',premium&&!sandboxPremium?'Current Plan · Pilot Access':'Current Plan',planName,'teacher-plan-status-tag');
    const currentPlanTitle=node('h2',premium?'Teacher Lakbay Plus':'Teacher Lakbay Free',planName);
    currentPlanTitle.id='teacherCurrentPlanTitle';
    identity.setAttribute('aria-labelledby',currentPlanTitle.id);
    node('p',premium?'Manage multiple classes and export learning reports.':'Teach and track progress for one active Grade 5 class.',planName,'teacher-plan-identity-copy');
    const planFact=node('dl',null,planName,'teacher-plan-fact');
    if(premium){
        const pilot=!sandboxPremium;
        const renewing=!pilot&&!['demo','xendit'].includes(billing?.provider)&&billing?.state==='active';
        const endsAt=pilot?teacherPlan.pilotExpiresAt||teacherPlan.expiresAt:billing?.periodEnd||teacherPlan.expiresAt;
        node('dt',pilot?'Pilot access ends':renewing?'Next renewal':'Plus access through',planFact);
        const dateValue=node('dd',null,planFact);
        node('time',planDate(endsAt),dateValue).dateTime=new Date(endsAt).toISOString();
    }else{
        node('dt','Subscription',planFact);
        node('dd','No subscription fee',planFact);
    }
    node('span',null,identityHeader,'teacher-plan-identity-art').setAttribute('aria-hidden','true');
    const planNotice=currentPlanNotice();
    if(planNotice&&planNotice.state!=='active'){
        const notice=node('section',null,planDetails,'teacher-plan-notice');
        notice.setAttribute('aria-live','polite');
        writePlanNotice(notice,planNotice.state==='ending'?{...planNotice,title:'After your pilot ends'}:planNotice);
    }
    const capacity=node('section',null,summary,'teacher-plan-capacity');
    const capacityHeader=node('div',null,capacity,'teacher-plan-capacity-header');
    const capacityIcon=node('span',null,capacityHeader,'teacher-plan-capacity-icon');
    capacityIcon.setAttribute('aria-hidden','true');
    const classroomIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');
    classroomIcon.setAttribute('viewBox','0 0 24 24');
    const classroomPath=document.createElementNS('http://www.w3.org/2000/svg','path');
    classroomPath.setAttribute('d','M3 5h18v13H3zM8 22l2-4m6 4-2-4M7 9h7m-7 4h10');
    classroomIcon.append(classroomPath);
    capacityIcon.append(classroomIcon);
    const capacityTitle=node('h2','Active Classes',capacityHeader);
    capacityTitle.id='teacherPlanCapacityTitle';
    capacity.setAttribute('aria-labelledby',capacityTitle.id);
    const usage=node('p','Checking class usage…',capacity,'teacher-plan-usage');
    usage.setAttribute('role','status');
    const capacityVisual=node('div',null,capacity,'teacher-plan-capacity-visual');
    capacityVisual.setAttribute('aria-hidden','true');
    capacityVisual.hidden=true;
    const countLine=node('div',null,capacityVisual,'teacher-plan-count');
    const countLabel=node('p',null,countLine,'teacher-plan-count-label');
    const countValue=node('strong',null,countLabel);
    node('span',`of ${limit} used`,countLabel);
    const capacityStatus=node('span',null,countLine,'teacher-plan-capacity-status');
    const slotBar=node('div',null,capacityVisual,'teacher-plan-slot-bar');
    const slots=Array.from({length:limit},()=>node('span',null,slotBar,'teacher-plan-slot'));
    const availability=node('p',null,capacity,'teacher-plan-capacity-help');
    availability.hidden=true;
    const classDisclosure=node('details',null,capacity,'teacher-plan-active-list');
    classDisclosure.hidden=true;
    node('summary','View active classes',classDisclosure);
    const classList=node('ul',null,classDisclosure);
    const classListNote=node('p',null,classDisclosure);
    classListNote.hidden=true;
    const retryUsage=button('Retry Class Usage',capacity,refreshUsage);
    retryUsage.classList.add('teacher-plan-retry');
    retryUsage.hidden=true;
    const capacityActions=node('div',null,capacity,'teacher-plan-capacity-actions');
    const classAction=node('a','Manage Classes',capacityActions,'teacher-plan-class-link');
    classAction.href=teacherRoutes.classes;
    const billingClient=billing&&await import('./teacher-plan-client.js');
    const simulated=teacherPlan.hostedTest==='public' && billingClient?.simulatedCheckout;
    const xendit=!simulated && (billingClient?.xenditTestAvailable||teacherPlan.hostedTest);
    const billingView=await import('./teacher-plan-sandbox-view.js?v=20261213-card-marks');
    const sandbox=billing&&!xendit?billingView:null;
    if(generation!==epoch||!summary.isConnected)return;
    const billingState=sandbox?.sandboxBillingState(billing);
    const canPay=(simulated && ['pending','past_due'].includes(billingState)) || ['free','expired','checkout','initial_failed'].includes(billingState);
    const showBilling=sandbox&&!simulated&&!canPay;
    async function updateBilling(operation,expectedRevision,{deferRender=false}={}){
        if(planRequestInProgress||generation!==epoch)return;
        planRequestInProgress=true;
        try{
            const client=await import('./teacher-plan-client.js');
            try{
                if(deferRender){
                    const current=await client.loadTeacherPlan();
                    expectedRevision=current.sandbox.revision;
                    if(current.sandboxPremium){
                        teacherPlan=current; schedulePlanNotice();
                        return current;
                    }
                    if(!simulated&&['free','expired'].includes(sandbox.sandboxBillingState(current.sandbox))){
                        const checkout=await client.teacherPlanRequest({action:'sandboxBilling',operation:'start',expectedRevision});
                        expectedRevision=checkout.revision;
                    }
                }
                await client.teacherPlanRequest(simulated?{action:'simulatePayment',expectedRevision}:{action:'sandboxBilling',operation,expectedRevision});
            }
            catch(error){if(error.code!=='functions/aborted')throw error;}
            const latest=await client.loadTeacherPlan();
            if(generation!==epoch||!summary.isConnected)return;
            teacherPlan=latest; schedulePlanNotice();
            if(!deferRender){
                void renderMyPlan(generation,'sandbox');
            }
            return latest;
        } finally {if(generation===epoch)planRequestInProgress=false;}
    }
    if(showBilling||(!simulated&&billingState==='initial_failed')){
        const sandboxHost=node('div',null,planDetails);
        const heading=sandbox.renderSandboxBilling(sandboxHost,billing,updateBilling);
        if(focusTarget==='sandbox')heading.focus();
    }
    const planOptions=node('section',null,planDetails,'teacher-plan-options');
    const optionsHeader=node('header',null,planOptions,'teacher-plan-options-header');
    const comparisonHeading=node('h2','Available Plans',optionsHeader,'teacher-plan-comparison-title');
    comparisonHeading.id='teacherPlanComparisonTitle';
    node('p','Both plans include the full learning journey. Compare class limits and reporting tools below.',optionsHeader);
    planOptions.setAttribute('aria-labelledby',comparisonHeading.id);
    const comparison=node('div',null,planOptions,'teacher-plan-comparison');
    const planFeatures=[
        ['Learning content','All eras and chapters','All eras and chapters'],
        ['Active classes','1 class','Up to 5 classes'],
        ['Student list preview','Unavailable','Included'],
        ['Class and student CSV downloads','Unavailable','Included'],
        ['Printable individual reports','Unavailable','Included']
    ];
    const card=(key,name,description,price)=>{
        const isPremium=key==='premium';
        const article=node('article',null,comparison,'teacher-plan-card');
        article.dataset.plan=key;
        const cardHeader=node('header',null,article,'teacher-plan-card-header');
        const emblem=node('span',null,cardHeader,'teacher-plan-card-emblem');
        emblem.setAttribute('aria-hidden','true');
        const heading=node('div',null,cardHeader,'teacher-plan-card-heading');
        node('h3',name,heading);
        node('p',description,cardHeader,'teacher-plan-card-description');
        const actions=node('div',null,article,'teacher-plan-card-actions');
        if(premium===isPremium){
            node('p',isPremium&&!sandboxPremium?'Your plan through pilot access':'Your current plan',actions,'teacher-plan-current');
        }
        if(price){
            const line=node('p',null,article,'teacher-plan-price');
            node('strong',price,line);
            node('span','per month',line);
        }
        const benefits=node('dl',null,article,'teacher-plan-benefits');
        for(const [label,freeValue,premiumValue] of planFeatures){
            const row=node('div',null,benefits);
            node('dt',label,row);
            const value=isPremium?premiumValue:freeValue;
            const featureValue=node('dd',value,row);
            if(value==='Included'||value==='Unavailable')featureValue.dataset.availability=value.toLowerCase();
        }
        return actions;
    };
    card('free','Teacher Lakbay Free','Teach and track progress in one active class.','₱0');
    const premiumActions=card('premium','Teacher Lakbay Plus','Manage more classes and export learning reports.',billing?'₱199.00':null);
    const shared=node('section',null,planOptions,'teacher-plan-shared');
    node('h3','Included in Both Plans',shared).id='teacherSharedFeaturesTitle';
    shared.setAttribute('aria-labelledby','teacherSharedFeaturesTitle');
    const sharedFeatures=node('ul',null,shared,'teacher-plan-shared-features');
    for(const [icon,title,description] of [
        ['compass','All eras and chapters','Students can explore every published era and chapter, with story missions and quizzes unlocking as they progress. Teachers can preview lessons from the catalog.'],
        ['book-open','Class activities and personal reviews','Assign a learning goal to your class or give selected students practice on a specific topic.'],
        ['scroll-text','Student progress and feedback','View saved learning progress and quiz results, respond to student questions, and share private feedback.'],
        ['mail','Classroom invitations and announcements',`Invite up to ${teacherPlan.studentLimit} approved students per class and share updates with them in My Class.`]
    ]){
        const item=node('li',null,sharedFeatures);
        const emblem=node('span',null,item,'teacher-plan-feature-icon');
        emblem.setAttribute('aria-hidden','true');
        emblem.style.setProperty('--feature-icon',`url('../assets/icons/lucide/${icon}.svg')`);
        const copy=node('div',null,item,'teacher-plan-feature-copy');
        node('h4',title,copy);
        node('p',description,copy);
    }
    if(xendit){
        const order=billing.provider==='xendit'?billing:null;
        const state=order?.state??'free';
        const details={
            checkout:['Checkout in progress','Continue your subscription checkout below.'],
            pending:['Confirming payment','Your plan will update here when Xendit confirms your payment.'],
            active:['Teacher Lakbay Plus is active','You can now create up to five active classes and download CSV reports.'],
            initial_failed:['Payment failed','Try again with another card.'],
            past_due:['Renewal payment failed','Your classes and student progress are still available. Start a new checkout to restore Lakbay Plus.'],
            expired:['Subscription ended','You can subscribe again anytime.']
        };
        let feedback;
        if(details[state]){
            const notice=node('section',null,null,'teacher-plan-notice teacher-plan-checkout-notice');
            notice.dataset.state=state==='active'?'active':['initial_failed','past_due'].includes(state)?'declined':'pending';
            notice.setAttribute('role','status');
            const copy=node('div',null,notice,'teacher-plan-notice-copy');
            node('h2',details[state][0],copy);
            feedback=node('p',details[state][1],copy);
            planDetails.prepend(notice);
        }
        const retryPayment=['initial_failed','past_due'].includes(state);
        const legacyCheckout=state==='checkout'&&order.sessionId&&!order.embedded;
        if(legacyCheckout){
            feedback.textContent='Your earlier checkout is still open. Wait for it to expire before starting a new payment.';
        }else if(!premium&&!billingClient.embeddedTestCheckout&&['free','expired','initial_failed','past_due','checkout'].includes(state)){
            node('p','Checkout is being updated. Refresh My Plan in a few minutes.',premiumActions,'teacher-plan-request-status');
        }else if(!premium&&(!order||state==='expired'||retryPayment||state==='checkout')){
            const {embeddedCardForm}=await import('./teacher-xendit-checkout.js');
            if(generation!==epoch||!summary.isConnected)return;
            const request=operation=>billingClient.teacherPlanRequest({action:'xenditTestBilling',operation});
            const label='Subscribe to Plus';
            cardCheckout(premiumActions,label,async()=>{
                let result=await request('status');
                for(let attempt=0;attempt<4&&['checkout','pending'].includes(result.state);attempt++){
                    await new Promise(resolve=>setTimeout(resolve,2000));
                    if(generation!==epoch||!summary.isConnected)return;
                    result=await request('status');
                }
                const latest=await billingClient.loadTeacherPlan({checkoutTimeout:60000});
                if(generation!==epoch||!summary.isConnected)return;
                teacherPlan=latest; schedulePlanNotice();
                return latest;
            },embeddedCardForm(()=>request('startEmbedded')),()=>{
                if(generation===epoch&&summary.isConnected)syncPlanControls();
            });
            premiumActions.querySelector('dialog').dataset.embedded='true';
        }else if(state==='pending'){
            node('p','Confirming your payment…',premiumActions,'teacher-plan-request-status');
        }
        if(order?.sessionId&&feedback){
            const keepChecking=['checkout','pending','active','past_due'].includes(state);
            const check=async()=>{
                if(!feedback?.isConnected||generation!==epoch||location.hash!=='#teacher-plan')return;
                if(premiumActions.querySelector('dialog[open]'))return;
                try {
                    await billingClient.teacherPlanRequest({action:'xenditTestBilling',operation:'status'});
                    feedback.textContent=details[state][1];
                }
                catch{
                    feedback.textContent=keepChecking?'Could not check payment status. We’ll try again shortly.'
                        :'Could not refresh Xendit payments. Reopen My Plan to try again.';
                }
                if(keepChecking)setTimeout(check,state==='active'?60000:5000);
            };
            void check();
        }
    }else if(canPay&&!premium){
        const label='Subscribe to Plus';
        const upgrade=cardCheckout(premiumActions,label,
            ()=>updateBilling('pay',billing.revision,{deferRender:true}),simulated?sandbox.renderSimulatedPaymentDetails:sandbox.renderSandboxPaymentDetails,()=>{
                if(generation!==epoch)return;
                void renderMyPlan(generation,'sandbox');
                schedulePlanNotice();
            });
        if(focusTarget==='sandbox'&&!billing?.history?.length)upgrade.focus();
    }else if(!premium&&teacherPlan.checkoutCheckFailed){
        const status=node('p','Checking subscription availability…',premiumActions,'teacher-plan-request-status');
        status.setAttribute('role','status');
        const retry=button('Try again',premiumActions,checkCheckout);
        async function checkCheckout(){
            if(retry.disabled||generation!==epoch||!summary.isConnected)return;
            retry.disabled=true;
            retry.hidden=true;
            status.textContent='Connecting to checkout. This may take a minute…';
            const refreshed=await initializeTeacherPlan(auth.currentUser,generation,{checkoutTimeout:60000});
            if(generation!==epoch||!summary.isConnected||location.hash!=='#teacher-plan')return;
            if(refreshed&&!refreshed.checkoutCheckFailed){
                await renderMyPlan(generation);
                return;
            }
            status.textContent='We couldn’t reach checkout. Check your connection and try again.';
            retry.hidden=false;
            retry.disabled=false;
        }
        void checkCheckout();
    }else if(!showBilling&&!premium){
        node('p','Online subscriptions are not available yet.',premiumActions,'teacher-plan-request-status');
    }
    const planResources=node('div',null,planDetails,'teacher-plan-resources');
    billingView.renderPaymentHistory(planResources,billing?.history??[],xendit?'xendit':sandbox?'test':'unavailable');
    const help=node('section',null,planResources,'teacher-plan-help');
    node('h2','Plan Questions',help).id='teacherPlanHelpTitle';
    help.setAttribute('aria-labelledby','teacherPlanHelpTitle');
    for(const [question,answer,action] of [
        ['What counts toward my class limit?','Every active class you own uses one slot. Archiving a class frees its slot and preserves student progress. To admit students or publish activities in that class again, restore it when you have a slot.'],
        ['What happens when Lakbay Plus ends?','Your existing classes and student progress stay available. The Lakbay Free limit applies when you create or restore classes. You can still view student progress, while CSV downloads and printable reports require Lakbay Plus.'],
        ['Where do I find reports?','In Student Progress, select an active class and choose Prepare class report for a class summary. Select a student to open their individual learning report.','Open Student Progress']
    ]){
        const item=node('details',null,help,'teacher-plan-question');
        node('summary',question,item);
        node('p',answer,item);
        if(action)node('a',action,item,'teacher-plan-class-link').href=teacherRoutes.students;
    }
    await refreshUsage();

    async function refreshUsage() {
        if(retryUsage.hasAttribute('aria-disabled'))return;
        retryUsage.setAttribute('aria-disabled','true');
        usage.textContent='Checking class usage…';
        try {
            const owned=await loadTeacherClasses();
            if(generation!==epoch||!usage.isConnected)return;
            const active=owned.filter(classroom=>classroom.status==='active')
                .sort((a,b)=>(a.name||'').localeCompare(b.name||''));
            const count=active.length;
            for(const classroom of active.slice(0,5)){
                const item=node('li',null,classList);
                node('a',classroom.name||'Open classroom',item).href=classroomURL(classroom.id);
            }
            classDisclosure.hidden=count===0;
            if(count>5){
                classListNote.textContent=`Showing 5 of ${count} active classes. Manage Classes opens the full directory.`;
                classListNote.hidden=false;
            }
            const remaining=Math.max(0,limit-count);
            classAction.textContent=remaining?'Create a Class':'Manage Classes';
            classAction.href=remaining?teacherRouteURL('classes',{action:'create'}):teacherRoutes.classes;
            classAction.dataset.action=remaining?'create':'manage';
            capacityStatus.textContent=count>limit?'Over the plan limit':remaining===0?'At capacity':remaining===1?'1 slot available':`${remaining} slots available`;
            usage.textContent=`${count} of ${limit} active ${limit===1?'class':'classes'} used. ${capacityStatus.textContent}.`;
            usage.classList.add('teacher-plan-usage-ready');
            countValue.textContent=count;
            slots.forEach((slot,index)=>{slot.dataset.used=String(index<count);});
            capacity.dataset.full=String(count>=limit);
            if(!planPanel.hidden){
                const capacityKey=`${Math.min(count,limit)}/${limit}`;
                if(count>0&&displayedPlanCapacity!==capacityKey&&
                    !matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.body.classList.contains('lakbay-reduce-motion')){
                    capacityVisual.dataset.fill='';
                    const lastFilledSlot=slots[Math.min(count,limit)-1];
                    const clearFill=()=>{delete capacityVisual.dataset.fill;};
                    lastFilledSlot.addEventListener('animationend',clearFill,{once:true});
                    lastFilledSlot.addEventListener('animationcancel',clearFill,{once:true});
                }
                displayedPlanCapacity=capacityKey;
            }
            capacityVisual.hidden=false;
            if(document.activeElement===retryUsage){
                capacityHeader.tabIndex=-1;
                capacityHeader.focus();
            }
            retryUsage.hidden=true;
            if(count>=limit){
                const needed=count-limit+1;
                availability.hidden=false;
                availability.textContent=needed===1?'Archive an active class to make room for another.':`You can keep using these classes. Archive ${needed} active classes before creating or restoring another.`;
            }
        } catch {
            if(generation!==epoch||!usage.isConnected)return;
            usage.textContent='Class usage could not load.';
            retryUsage.hidden=false;
        } finally {
            retryUsage.removeAttribute('aria-disabled');
        }
    }
}
function avatarInitial(){
    return Array.from(accountNameBaseline.trim()||'Teacher')[0].toUpperCase();
}
function renderSavedAvatar(){
    const avatarId=teacherAccountData?.profile.avatarId;
    const avatar=teacherAccountData?.avatars.find(item=>item.id===avatarId);
    accountAvatar.textContent=avatar?.kind==='emoji'?avatar.icon:avatarInitial();
    const headerAvatar=document.querySelector('.teacher-identity-avatar');
    if(headerAvatar&&teacherAccountData?.avatars.length)headerAvatar.textContent=accountAvatar.textContent;
}
async function loadAccountDetails(){
    const user=auth.currentUser;
    if(!user||accountDetailsLoading||avatarSaving||correctionSubmitting)return;
    const generation=epoch;
    const pendingChoice=avatarSelect.value!==accountAvatarBaseline?avatarSelect.value:'';
    accountDetailsLoading=true;
    syncAvatarGrid();
    try{
        const data=await loadTeacherAccountSettings();
        if(auth.currentUser!==user||generation!==epoch)return;
        const verified=data.application?.status==='approved'&&data.application.revision===data.profile.teacherVerifiedRevision;
        accountHeroBadge.textContent=verified?'Teaching access approved':'Teacher account';
        accountHeroBadge.dataset.state=verified?'approved':'pending';
        accountNameBaseline=approvedTeacherName(data.application,data.profile);
        renderApprovedAccountName();
        if(data.nameRequest?.status==='pending'&&data.nameRequest.name===correctionName.value.trim()&&data.nameRequest.reason===correctionReason.value.trim()){
            resetNameCorrectionForm();
        }
        renderTeacherNameRequest(data.nameRequest,verified);
        accountVerificationNote.hidden=!verified;
        verificationStatus.textContent=verified?'Approved teacher':'Verification needs attention';
        verificationStatus.dataset.state=verified?'approved':'pending';
        verificationDetails.replaceChildren();
        if(verified){
            const reviewedAt=data.application.reviewedAt?.toDate?.();
            const approvalDate=Number.isFinite(reviewedAt?.getTime())
                ?new Intl.DateTimeFormat('en-PH',{dateStyle:'long',timeZone:'Asia/Manila'}).format(reviewedAt)
                :'';
            for(const [label,value,icon] of [
                ['Approved name',accountNameBaseline,'M4 6h16v12H4zM8 14a2 2 0 0 1 4 0m-2-2a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3m5-2h2m-2 4h2'],
                ['Approval date',approvalDate,'M4 6h16v14H4zM4 10h16M8 4v4m8-4v4']
            ]){
                if(!value)continue;
                const row=node('div',null,verificationDetails);
                addAccountIcon(node('dt',label,row),icon);
                node('dd',value,row);
            }
        }
        if(data.avatarUnavailable){
            accountFeedback(avatarStatus,'Avatar choices could not load. Try loading them again.','error');
            retryAvatars.hidden=false;
            return;
        }
        teacherAccountData=data;
        avatarSelect.replaceChildren();
        for(const avatar of data.avatars)node('option',avatar.name||avatar.id,avatarSelect).value=avatar.id;
        const initialOption=data.avatars.find(item=>item.kind==='initials')?.id||'';
        accountAvatarBaseline=data.avatars.some(item=>item.id===data.profile.avatarId)?data.profile.avatarId:initialOption;
        avatarSelect.value=data.avatars.some(item=>item.id===pendingChoice)?pendingChoice:accountAvatarBaseline;
        retryAvatars.hidden=true;
        accountFeedback(avatarStatus,data.avatars.length?'':'No avatars are available yet. Your initial appears in your profile.');
        renderAvatarGrid();
    }catch{
        if(auth.currentUser!==user||generation!==epoch)return;
        renderTeacherNameRequest(undefined,accountHeroBadge.dataset.state==='approved');
        accountFeedback(avatarStatus,'Avatar choices could not refresh. Try again when connected.','error');
        retryAvatars.hidden=false;
        verificationDetails.replaceChildren();
        verificationStatus.textContent='Verification could not load. Reopen this section to try again.';
        verificationStatus.dataset.state='error';
    }finally{
        if(generation===epoch){
            accountDetailsLoading=false;
            syncAvatarGrid();
        }
    }
}
function renderTeacherAccount(){
    const user=auth.currentUser;
    renderApprovedAccountName();
    const created=Date.parse(user?.metadata?.creationTime??'');
    accountMemberSince.textContent=Number.isFinite(created)
        ? new Intl.DateTimeFormat('en-PH',{month:'long',year:'numeric',timeZone:'Asia/Manila'}).format(created)
        : '';
    syncPersonalDetails();
    accountSummaryEmail.textContent=$('teacherAccountemail').textContent=user?.email||'Email unavailable';
    accountEmailStatus.textContent=user?.emailVerified?'Email verified':'Email verification pending';
    accountEmailStatus.dataset.verified=String(Boolean(user?.emailVerified));
    accountEmailStatus.hidden=!user?.email;
    $('teacherAccountrole').textContent='Teacher';
    $('teacherAccountverified').textContent=user?.emailVerified?'Email verified':'Verification pending';
    $('teacherAccountverified').dataset.state=user?.emailVerified?'approved':'pending';
    emailChange.hidden=!user?.emailVerified||!user.providerData?.some(provider=>provider.providerId==='password');
    clearTimeout(teacherResetTimer);
    delete resetPassword.dataset.sent;
    resetPassword.disabled=!user?.email;
    resetPasswordLabel.textContent='Send password reset email';
    showPasswordResetStatus();
    void loadAccountDetails();
}
function hasProfileDraft(){
    return avatarSelect.value!==accountAvatarBaseline;
}
function hasNameCorrectionDraft(){
    return Boolean(correctionName.value.trim()||correctionReason.value.trim());
}
window.addEventListener('beforeunload',event=>{
    if(routeName==='settings'&&(hasProfileDraft()||avatarSaving||correctionSubmitting||hasNameCorrectionDraft())){
        event.preventDefault();
        event.returnValue='';
    }
});

const accountBody=node('div',null,accountSettings,'account-settings-body');
const accountPanels=node('div',null,accountBody,'account-settings-panels');
const accountPanelMap=new Map([
    ['account-profile',{panel:accountCard,label:'Profile',description:'Approved name and avatar',icon:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8'}],
    ['account-security',{panel:securityCard,label:'Security',description:'Sign-in email and password reset',icon:'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3'}],
    ['account-display',{panel:displayPanel,label:'Appearance',description:'Reading surface, text size, and accessibility',icon:'M3 4h18v12H3zM8 21h8m-4-5v5'}],
    ['account-verification',{panel:verificationPanel,label:'Verification',description:'Approval status and application',icon:verifiedShield}]
]);
function addAccountIcon(parent,path){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const shape=document.createElementNS(svg.namespaceURI,'path');
    shape.setAttribute('d',path);
    svg.append(shape);
    parent.prepend(svg);
}
let accountPanelAnimation=null;
function selectAccountPanel(id){
    if(routeName==='settings'&&id==='account-help')history.replaceState(history.state,'','#account-profile');
    if(!accountPanelMap.has(id))id='account-profile';
    const {panel:activePanel,label,icon}=accountPanelMap.get(id);
    if(accountLocationCurrent.textContent!==label||!accountLocationCurrent.querySelector('svg')){
        accountLocationCurrent.textContent=label;
        addAccountIcon(accountLocationCurrent,icon);
    }
    const changed=activePanel.hidden;
    for(const [key,{panel,control}] of accountPanelMap){
        const active=key===id;
        panel.hidden=!active;
        if(active&&routeName==='settings'&&location.hash!=='#teacher-plan')control.setAttribute('aria-current','page');
        else control.removeAttribute('aria-current');
    }
    if(changed&&workspaceReady&&!accountBody.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.body.classList.contains('lakbay-reduce-motion')){
        accountPanelAnimation?.cancel();
        accountPanelAnimation=activePanel.animate(
            [{opacity:.68,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],
            {duration:230,easing:'cubic-bezier(.2,.75,.25,1)'}
        );
    }
}
const accountTabIds=[...accountPanelMap.keys()];
for(const [id,entry] of accountPanelMap){
    const {panel,label,description,icon}=entry;
    accountPanels.append(panel);
    const control=entry.control=node('a',null,accountNav);
    const copy=node('span',null,control,'account-menu-copy');
    const title=node('strong',label,copy);
    const detail=node('span',description,copy,'account-menu-description');
    title.id='label-'+id;
    detail.id='description-'+id;
    panel.setAttribute('aria-labelledby',title.id);
    control.setAttribute('aria-labelledby',title.id);
    control.setAttribute('aria-describedby',detail.id);
    control.href=teacherRoutes.settings+'#'+id;
    control.addEventListener('click',async event=>{
        if(event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
        event.preventDefault();
        if(!workspaceReady||busy)return;
        if(routeName!=='settings'){
            if(await allowDiscard()){
                if(window.LakbayPageTransition)window.LakbayPageTransition(control.href);
                else location.assign(control.href);
            }
            return;
        }
        const fromPlan=location.hash==='#teacher-plan';
        if(location.hash!=='#'+id)history.pushState(null,'','#'+id);
        selectAccountPanel(id);
        if(id==='account-verification')void loadAccountDetails();
        setAccountMenu(false);
        closeTeacherMenu();
        if(fromPlan)await tab('settings');
        panel.tabIndex=-1;
        panel.focus({preventScroll:true});
        window.scrollTo(0,0);
    });
    addAccountIcon(control,icon);
    control.id='tab-'+id;
    control.setAttribute('aria-controls',id);
    control.addEventListener('keydown',event=>{
        const current=accountTabIds.indexOf(id);
        let next;
        if(['ArrowDown','ArrowRight'].includes(event.key))next=(current+1)%accountTabIds.length;
        else if(['ArrowUp','ArrowLeft'].includes(event.key))next=(current-1+accountTabIds.length)%accountTabIds.length;
        else if(event.key==='Home')next=0;
        else if(event.key==='End')next=accountTabIds.length-1;
        else return;
        event.preventDefault();
        accountPanelMap.get(accountTabIds[next]).control.focus();
    });
}
selectAccountPanel(location.hash.slice(1));
window.addEventListener('hashchange',()=>{if(routeName==='settings')selectAccountPanel(location.hash.slice(1));});
accountSettings.append(planPanel);
function syncMyPlanView() {
    const showing = routeName === 'settings' && location.hash === '#teacher-plan';
    planPanel.hidden = !showing||!workspaceReady;
    if(!showing)displayedPlanCapacity=undefined;
    accountBody.hidden = accountLocation.hidden = showing;
    planLink.setAttribute('aria-pressed',String(showing));
    if(showing)planLink.setAttribute('aria-current','page');else planLink.removeAttribute('aria-current');
    if(routeName==='settings')document.title=showing?'My Plan | LakbayPanahon':'Account Settings | LakbayPanahon';
    if (showing) {
        $('teacherPageTitle').textContent = 'My Plan';
        if (workspaceReady&&auth.currentUser) void renderMyPlan();
    }
}
window.addEventListener('hashchange',()=>{if(routeName==='settings'&&workspaceReady)void tab('settings');});
const avatarGrid=node('div',null,accountCard,'account-avatar-grid');
avatarGrid.setAttribute('role','group');
avatarGrid.setAttribute('aria-labelledby','teacher-avatar-picker-label');
const avatarPreview=node('div',null,null,'account-avatar-preview');
const avatarPreviewIcon=node('span',null,avatarPreview,'account-avatar-preview-icon');
avatarPreviewIcon.setAttribute('aria-hidden','true');
const avatarPreviewDetails=node('div',null,avatarPreview,'account-avatar-preview-details');
const avatarPreviewState=node('span','Current avatar',avatarPreviewDetails,'account-avatar-preview-state');
const avatarPreviewName=node('strong',null,avatarPreviewDetails);
const avatarPickerLabel=node('p','Choose an avatar',null,'account-avatar-picker-label');
avatarPickerLabel.id='teacher-avatar-picker-label';
const retryAvatars=button('Reload avatar choices',accountCard,()=>loadAccountDetails());
retryAvatars.hidden=true;
const avatarActions=node('div',null,accountCard,'teacher-actions');
const avatarCancel=button('Discard selection',avatarActions,()=>{
    avatarSelect.value=accountAvatarBaseline;
    syncAvatarGrid();
    accountFeedback(avatarStatus,'Selection discarded. Your saved avatar is unchanged.');
    (avatarGrid.querySelector('[aria-pressed="true"]')||avatarGrid.querySelector('button'))?.focus();
});
avatarActions.prepend(avatarSave);
function syncAvatarGrid(){
    const busy=accountDetailsLoading||avatarSaving;
    profileEditButton.disabled=avatarSaving||correctionSubmitting;
    avatarSelect.disabled=busy||!avatarSelect.options.length;
    refreshCorrection.disabled=busy||correctionSubmitting;
    requestNameButton.disabled=accountDetailsLoading||correctionSubmitting;
    retryAvatars.disabled=busy;
    const dirty=hasProfileDraft();
    const choice=teacherAccountData?.avatars.find(item=>item.id===avatarSelect.value);
    avatarPreview.dataset.state=dirty?'draft':'saved';
    avatarPreviewIcon.textContent=choice?.kind==='emoji'?choice.icon:avatarInitial();
    avatarPreviewName.textContent=choice?.name||'My initial';
    avatarPreviewState.textContent=dirty?'Unsaved preview':'Current avatar';
    avatarPickerLabel.hidden=!avatarSelect.options.length;
    renderSavedAvatar();
    avatarSave.textContent=avatarSaving?'Saving avatar…':'Save avatar';
    avatarSave.disabled=avatarSelect.disabled||!dirty||!avatarSelect.value;
    avatarCancel.disabled=avatarSelect.disabled||!dirty;
    for(const control of avatarGrid.querySelectorAll('button')){
        control.disabled=avatarSelect.disabled;
        control.setAttribute('aria-pressed',String(control.dataset.avatarId===avatarSelect.value));
        control.querySelector('.account-avatar-choice-saved').hidden=control.dataset.avatarId!==accountAvatarBaseline;
        const initial=control.querySelector('[data-avatar-initial]');
        if(initial)initial.textContent=avatarInitial();
    }
}
function renderAvatarGrid(){
    avatarGrid.replaceChildren();
    const avatars=[...(teacherAccountData?.avatars||[])].sort((first,second)=>
        (first.order??Number.MAX_SAFE_INTEGER)-(second.order??Number.MAX_SAFE_INTEGER)
    );
    for(const item of avatars){
        const control=button('',avatarGrid,()=>{
            if(avatarSelect.value===item.id)return;
            avatarSelect.value=item.id;
            syncAvatarGrid();
            accountFeedback(avatarStatus,item.id===accountAvatarBaseline?'Current avatar selected.':`${item.name||'My initial'} previewed. Save to update your profile banner.`);
        });
        control.dataset.avatarId=item.id;
        const icon=node('span',item.kind==='emoji'?item.icon:avatarInitial(),control,'account-avatar-choice-icon');
        icon.setAttribute('aria-hidden','true');
        if(item.kind==='initials')icon.dataset.avatarInitial='';
        node('span',item.name||'Initials',control,'account-avatar-choice-name');
        node('span','Saved',control,'account-avatar-choice-saved').hidden=true;
    }
}
accountCard.replaceChildren();
accountCard.className='account-profile-layout';
accountCard.append(accountProfileSummary);
const accountProfileEditors=node('div',null,accountCard,'account-profile-editors');
accountProfileEditors.id='teacherProfileEditor';
accountProfileEditors.hidden=true;
accountCard.append(accountPersonalDetails,accountProfileDetails);
function setProfileEditing(editing,focus=false){
    if(!editing){
        avatarSelect.value=accountAvatarBaseline;
        resetNameCorrectionForm();
        nameCorrection.open=false;
        if(avatarStatus.dataset.state!=='error'&&avatarStatus.dataset.state!=='pending')accountFeedback(avatarStatus,'');
        syncAvatarGrid();
    }
    accountProfileEditors.hidden=!editing;
    syncPersonalDetails();
    accountProfileDetails.hidden=editing;
    profileEditButton.setAttribute('aria-expanded',String(editing));
    profileEditLabel.textContent=editing?'Finish editing':'Edit profile';
    if(focus)(editing?profileNameCard.querySelector('h2'):profileEditButton).focus();
}
for(const [link,id] of [[accountEmailLink,'account-security'],[accountVerificationLink,'account-verification'],[accountAppearanceLink,'account-display']]){
    const destination=accountPanelMap.get(id).control;
    link.href=destination.href;
    link.addEventListener('click',event=>{
        if(event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
        event.preventDefault();
        destination.click();
    });
}
function settingRow(parent,title,copy,level='h3'){
    const row=node('section',null,parent,'account-setting-row');
    const label=node('div',null,row,'account-setting-label');
    node(level,title,label);
    node('p',copy,label,'teacher-note');
    return node('div',null,row,'account-setting-controls');
}
const profileNameControls=settingRow(accountProfileEditors,'Approved name','Shown on your profile and in class.','h2');
const profileNameCard=profileNameControls.parentElement;
profileNameCard.classList.add('account-display-name-editor');
profileNameCard.querySelector('h2').tabIndex=-1;
addAccountIcon(profileNameCard.querySelector('.account-setting-label'),'M4 6h16v12H4zM8 14a2 2 0 0 1 4 0m-2-2a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3m5-2h2m-2 4h2');
const approvedNameDetails=node('dl',null,profileNameControls,'account-saved-name');
const approvedNameRow=node('div',null,approvedNameDetails,'account-current-name');
node('dt','Name on your banner',approvedNameRow);
const approvedNameDisplay=node('dd',null,approvedNameRow);
profileNameControls.append(correctionNotice,nameCorrection);
document.addEventListener('visibilitychange',()=>{
    if(routeName==='settings'&&workspaceReady&&location.hash==='#account-verification'&&document.visibilityState==='visible')void loadAccountDetails();
});
const profileAvatarControls=settingRow(accountProfileEditors,'Profile avatar','Shown beside your name on the banner.','h2');
const profileAvatarCard=profileAvatarControls.parentElement;
profileAvatarCard.classList.add('account-avatar-editor');
addAccountIcon(profileAvatarCard.querySelector('.account-setting-label'),'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm-5.5 11a6 6 0 0 1 11 0');
profileAvatarControls.append(avatarLabel,avatarPreview,avatarPickerLabel,avatarGrid,avatarActions,avatarStatus,retryAvatars);
const emptySections = new Map();
for (const name of ['students', 'announcements', 'assignments']) {
    const section = $('teacher-' + name);
    const content = node('div', null, null, 'teacher-section-content');
    content.append(...section.childNodes);
    const empty = node('div', null, section, 'teacher-empty-state');
    node('span', 'CHOOSE YOUR CLASSROOM', empty, 'eyebrow');
    node('h3', {students:'See your students’ learning', announcements:'Keep your class informed', assignments:'Guide the next discovery'}[name], empty);
    node('p', 'Choose or create a class to ' + {students:'view joined students and their learning reports.',announcements:'write and publish announcements for your students.',assignments:'choose a history mission and add instructions.'}[name], empty);
    button('Go to My Classes', empty, async () => (await tab('classes')), false);
    section.append(content); emptySections.set(name, {empty, content});
}
let rosterPage = 0;
let rosterQuery = '';
const names = new Map();
const rosterAvatarIds = new Map();
const rosterProgress = new Map();
const rosterCompletionDate = new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',year:'numeric',timeZone:'Asia/Manila'});
const classroomDeadlineTime = new Intl.DateTimeFormat('en-PH', {hour:'numeric', minute:'2-digit', hour12:true, timeZone:'Asia/Manila'});
const classroomDeadlineDate = new Intl.DateTimeFormat('en-PH', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});
const assignmentRecipientLabel=node('label','Receiving class',null),assignmentRecipient=node('select',null,assignmentRecipientLabel);
assignmentRecipient.id='assignmentRecipient';assignmentRecipient.name='recipientClassId';$('assignmentForm').prepend(assignmentRecipientLabel);
const assignmentRecipientHelp=node('p','Prepare the mission and instructions, then choose a receiving class before saving.',null,'teacher-note');assignmentRecipientLabel.after(assignmentRecipientHelp);
document.querySelector('#teacher-assignments .teacher-editor-card h3').textContent='Plan a class goal or personal review';
document.querySelector('#teacher-assignments .teacher-editor-card>p').textContent='Choose the teaching purpose, select a topic, and explain what students should learn. Check readiness before publishing.';
document.querySelector('#teacher-assignments .teacher-library-card h3').textContent='Saved activities';
assignmentRecipient.addEventListener('change',renderAssignmentPreview);
const purposeLabel=node('label','Teaching purpose',null),assignmentPurpose=node('select',null,purposeLabel);
assignmentPurpose.name='assignmentType';assignmentPurpose.id='assignmentPurpose';
node('option','Class learning goal — work toward a shared topic',assignmentPurpose).value='class-goal';
node('option','Targeted review — revisit a topic with selected students',assignmentPurpose).value='targeted-review';
assignmentRecipientLabel.after(purposeLabel);
const topicLabel=node('label','Review focus',null),reviewTopic=node('select',null,topicLabel);reviewTopic.name='reviewTopic';reviewTopic.id='reviewTopic';purposeLabel.after(topicLabel);topicLabel.hidden=true;
const defaultReflectionQuestion = 'Explain one idea you understand better now and a clue supporting it.';
const reflectionLabel=node('label','Short understanding question',null),reflectionQuestion=node('textarea',null,reflectionLabel);reflectionQuestion.name='reflectionQuestion';reflectionQuestion.maxLength=500;reflectionQuestion.rows=2;reflectionQuestion.placeholder=defaultReflectionQuestion;topicLabel.after(reflectionLabel);reflectionLabel.hidden=true;
function renderReviewFocus(){const mission=missions.find(m=>m.id===$('assignmentMission').value),old=reviewTopic.value;topicLabel.hidden=reflectionLabel.hidden=assignmentPurpose.value!=='targeted-review';reviewTopic.replaceChildren();node('option','Whole lesson',reviewTopic).value='';for(const topic of mission?.reviewTopics||[])node('option',topic.label,reviewTopic).value=topic.key;if((mission?.reviewTopics||[]).some(t=>t.key===old))reviewTopic.value=old;const locked=!!detail?.assignments.find(a=>a.id===$('assignmentForm').dataset.recordId)?.assignedAt;reviewTopic.disabled=reflectionQuestion.disabled=locked;}
assignmentPurpose.addEventListener('change',renderReviewFocus);$('assignmentMission').addEventListener('change',renderReviewFocus);
const reviewPicker=node('details',null,null,'teacher-review-picker');const reviewPickerSummary=node('summary',classroomHome ? 'Choose students' : 'Choose students for this review',reviewPicker);purposeLabel.after(reviewPicker);reviewPicker.hidden=true;
const reviewCount = classroomHome ? node('span', '', reviewPickerSummary, 'review-selected-count') : null;
const reviewSelection=node('p','',reviewPicker,'teacher-note'),reviewList=node('div',null,reviewPicker,'teacher-review-students');
if (classroomHome) {
    reviewList.setAttribute('role', 'group');
    reviewList.setAttribute('aria-label', 'Students in this class');
    reviewSelection.setAttribute('role', 'status');
    reviewSelection.setAttribute('aria-atomic', 'true');
}
const reviewTargets=new Set();let reviewPage=0,reviewLoad=0;
const reviewHidden=node('input',null,$('assignmentForm'));reviewHidden.type='hidden';reviewHidden.name='reviewTargets';reviewHidden.value='[]';
function syncReviewTargets(){
    reviewHidden.value = JSON.stringify([...reviewTargets]);
    if (reviewCount) {
        reviewCount.textContent = `${reviewTargets.size} selected`;
        reviewSelection.textContent = $('assignmentForm').dataset.recordId ? '' : 'Choose up to 10 students. Each receives a private review.';
        reviewSelection.removeAttribute('data-state');
    } else reviewSelection.textContent = reviewTargets.size+' selected (up to 10 per review). Select students based on their learning evidence, not class rank.';
}
async function renderReviewTargets(){
 reviewPicker.hidden=assignmentPurpose.value!=='targeted-review';if(reviewPicker.hidden)return;
 syncReviewTargets();const request=++reviewLoad,classId=assignmentRecipient.value;reviewList.replaceChildren();
 if(!classId){node('p','Choose a class first.',reviewList,'teacher-note');return;}
 if($('assignmentForm').dataset.recordId){node('p','This review keeps its original student and mission. Create a new review to choose another.',reviewList,'teacher-note');return;}
 node('p','Loading class members...',reviewList,'teacher-note');
 try{const record=detail?.classroom.id===classId?detail:await loadTeacherClass(classId);if(request!==reviewLoad||classId!==assignmentRecipient.value)return;
 reviewPage=Math.min(reviewPage,Math.max(0,Math.ceil(record.members.length/20)-1));const members=record.members.slice(reviewPage*20,(reviewPage+1)*20);
 const roster=await loadTeacherRosterNames(classId,members.map(m=>m.userId));if(request!==reviewLoad||classId!==assignmentRecipient.value)return;reviewList.replaceChildren();
 if(!members.length)node('p','No students have joined this class yet.',reviewList,'teacher-note');
 for (const member of members) {
    const label = node('label', null, reviewList, 'teacher-review-student');
    const check = node('input', null, label);
    check.type = 'checkbox';
    check.checked = reviewTargets.has(member.userId);
    node('span', roster.find(item => item.userId === member.userId)?.name || 'Student account ' + member.userId.slice(-8), label);
    check.addEventListener('change', () => {
        if (check.checked && reviewTargets.size >= 10) {
            check.checked = false;
            reviewSelection.textContent = 'You can select up to 10 students.';
            reviewSelection.dataset.state = 'error';
            return;
        }
        if (check.checked) reviewTargets.add(member.userId);
        else reviewTargets.delete(member.userId);
        syncReviewTargets();
        reviewHidden.dispatchEvent(new Event('input', {bubbles:true}));
    });
 }
 if (record.members.length > 20 || !classroomHome) {
    const actions=node('div',null,reviewList,'teacher-actions review-picker-pages');
    if(reviewPage>0)button('Previous students',actions,()=>{reviewPage--;renderReviewTargets();});
    if((reviewPage+1)*20<record.members.length)button('Next students',actions,()=>{reviewPage++;renderReviewTargets();});
    const pageDescription = classroomHome ? `Students ${reviewPage * 20 + 1}–${reviewPage * 20 + members.length} of ${record.members.length}` : 'Showing '+members.length+' of '+record.members.length+' students. Selections stay when changing groups.';
    node('p',pageDescription,reviewList,'teacher-note');
 }
 }catch{if(request===reviewLoad){reviewList.replaceChildren();node('p','Student names could not load.',reviewList,'teacher-note');button('Retry student list',reviewList,renderReviewTargets);}}
}
assignmentPurpose.addEventListener('change',()=>{reviewPage=0;renderReviewTargets();renderAssignmentPreview();});
assignmentRecipient.addEventListener('change',()=>{reviewTargets.clear();reviewPage=0;syncReviewTargets();renderReviewTargets();});
$('assignmentForm').addEventListener('reset',()=>{reviewLoad++;reviewTargets.clear();syncReviewTargets();assignmentPurpose.disabled=false;$('assignmentMission').disabled=false;reviewPicker.hidden=true;topicLabel.hidden=reflectionLabel.hidden=true;reviewTopic.disabled=reflectionQuestion.disabled=false;});
function renderAssignmentRecipients(){
    const previous=assignmentRecipient.value,editing=Boolean($('assignmentForm').dataset.recordId);
    assignmentRecipient.replaceChildren();node('option','Choose a receiving class',assignmentRecipient).value='';
    for(const classroom of classes.filter(c=>c.status==='active'))node('option',classroom.name,assignmentRecipient).value=classroom.id;
    assignmentRecipient.value=hasAssignmentBoard&&detail?.classroom.status==='active'?selected:editing?selected:classes.some(c=>c.id===previous&&c.status==='active')?previous:detail?.classroom.status==='active'?selected:'';
    assignmentRecipient.disabled=busy||editing;
    assignmentRecipientHelp.textContent=classes.some(c=>c.status==='active')?'Changing the recipient keeps your selected mission, instructions and due date.':'You can prepare an assignment now. Create or restore a class before saving or publishing. Unsent instructions stay on this page until you leave or reset them.';
}
async function loadClassroomCatalog() {
    if (!classroomHome || classroomCatalogReady || classroomCatalogLoad) return;
    const generation = epoch;
    const status = $('classroomCatalogStatus');
    status.textContent = 'Loading history lessons…';
    status.hidden = false;
    $('classroomCatalogRetry').hidden = true;
    lessonCatalog.hidden = true;
    syncAssignmentBoard();
    const request = loadTeacherMissions({includeReviewTopics:true, includePreview:true});
    classroomCatalogLoad = request;
    try {
        const next = await request;
        if (generation !== epoch) return;
        setTeacherMissions(next);
        renderLessonCatalog(true);
        classroomCatalogReady = true;
        status.textContent = '';
        status.hidden = true;
        lessonCatalog.hidden = false;
        if (detail && classroomToolView() === 'assignments') {
            if (assignmentProgressFeed) activityCatalogRenderPending = true;
            else renderPublications('assignment');
        }
        renderAssignmentPreview();
        void openLibraryLessonPlan();
    } catch {
        if (generation !== epoch) return;
        status.textContent = 'History lessons could not load.';
        $('classroomCatalogRetry').hidden = false;
    } finally {
        if (classroomCatalogLoad === request) {
            classroomCatalogLoad = null;
            syncAssignmentBoard();
        }
    }
}
function setTeacherMissions(records) {
    missions = records.sort((a, b) => (a.chapterOrder ?? Number.MAX_SAFE_INTEGER) - (b.chapterOrder ?? Number.MAX_SAFE_INTEGER) || String(a.chapterId).localeCompare(String(b.chapterId), undefined, {numeric:true}) || (a.order || 0) - (b.order || 0));
    const picker = $('assignmentMission');
    const chosenMission = picker.value;
    picker.replaceChildren();
    node('option', classroomHome ? 'Choose a lesson' : 'Choose a mission', picker).value = '';
    if (classroomHome) {
        const chapters = new Map();
        for (const mission of missions) {
            let chapter = chapters.get(mission.chapterId);
            if (!chapter) {
                chapter = node('optgroup', null, picker);
                chapter.label = mission.chapterTitle || 'Other lessons';
                chapters.set(mission.chapterId, chapter);
            }
            node('option', mission.title || mission.name || mission.id, chapter).value = mission.id;
        }
        if (missions.some(mission => mission.id === chosenMission)) picker.value = chosenMission;
        return;
    }
    for (const mission of missions) node('option', `${mission.chapterTitle || 'Chapter'} · ${mission.title || mission.id}`, picker).value = mission.id;
}
const announcementRecipientLabel=node('label','Receiving class',null);
const announcementRecipient=node('select',null,announcementRecipientLabel);announcementRecipient.id='announcementRecipient';announcementRecipient.name='recipientClassId';
$('announcementForm').prepend(announcementRecipientLabel);
const announcementRecipientHelp=node('p','Compose your message first, then choose one active class before saving or publishing.',null,'teacher-note');
announcementRecipientHelp.id='announcementRecipientHelp';
announcementRecipient.setAttribute('aria-describedby',announcementRecipientHelp.id);
announcementRecipientLabel.after(announcementRecipientHelp);
announcementRecipient.addEventListener('change',renderAnnouncementPreview);
const announcementContext=node('section',null,null,'announcement-context');
const announcementPickerHeader=node('header',null,announcementContext,'announcement-picker-header');
const announcementViewLabel=node('label','Classroom',announcementPickerHeader);
announcementViewLabel.htmlFor='announcementClassView';
addAccountIcon(node('span',null,announcementViewLabel,'announcement-picker-icon'),'M3 21h18M5 21V9l7-6 7 6v12M9 21v-6h6v6M9 10h6');
const announcementClassStatus=node('span',null,announcementPickerHeader,'announcement-picker-status');
announcementClassStatus.hidden=true;
const announcementPickerField=node('span',null,announcementContext,'announcement-picker-field');
const announcementClassView=node('select',null,announcementPickerField);
announcementClassView.id='announcementClassView';
addAccountIcon(node('span',null,announcementPickerField,'announcement-picker-chevron'),'m6 9 6 6 6-6');
const announcementContextNote=node('p','Choose a classroom to see its announcements.',announcementContext,'announcement-picker-note');
announcementContextNote.id='announcementClassHelp';
announcementClassView.setAttribute('aria-describedby',announcementContextNote.id);
$('teacher-announcements').prepend(announcementContext);
async function selectPublicationClass(control) {
    const classId=control.value;
    const visibleClass=detail?.classroom.id||'';
    const generation=epoch;
    control.value=visibleClass;
    if(!classId||classId===visibleClass||busy||!(await allowDiscard())||generation!==epoch||busy)return;
    task(()=>openClass(classId,{resetAnnouncementFilter:control===announcementClassView}));
}
announcementClassView.addEventListener('change',()=>selectPublicationClass(announcementClassView));
function renderAnnouncementEmpty(title,description){
    const empty=node('div',null,$('announcementList'),'announcement-empty');
    const emblem=node('span',null,empty,'announcement-empty-emblem');
    emblem.setAttribute('aria-hidden','true');
    addAccountIcon(emblem,'M4 5h16v11H9l-5 4V5Zm4 4h8m-8 3h5');
    const copy=node('div',null,empty);
    node('strong',title,copy);
    if(description)node('p',description,copy);
}
function renderAnnouncementRecipients() {
    const currentClass=detail?.classroom;
    announcementClassView.replaceChildren();
    const placeholder=node('option',classes.length?'Choose a classroom':'No classrooms available',announcementClassView);
    placeholder.value='';
    placeholder.disabled=true;
    for(const [status,label] of [['active','Active classrooms'],['archived','Archived classrooms']]){
        const options=classes.filter(classroom=>classroom.status===status);
        if(!options.length)continue;
        const group=node('optgroup',null,announcementClassView);
        group.label=label;
        for(const classroom of options)node('option',classroom.name+(status==='archived'?' (archived)':''),group).value=classroom.id;
    }
    announcementClassView.value=currentClass?.id||'';
    announcementClassView.disabled=busy||!workspaceReady||!classes.length;
    announcementClassStatus.hidden=!currentClass;
    announcementClassStatus.dataset.state=currentClass?.status||'';
    announcementClassStatus.textContent=currentClass?.status==='archived'?'Archived':'Active';
    announcementContextNote.textContent=currentClass?.status==='archived'?'Read-only. Choose an active classroom to publish.'
        :currentClass?'':classes.length?'Choose a classroom to see its announcements.':'Create a classroom in My Classes to get started.';
    const previous=announcementRecipient.value;
    announcementRecipient.replaceChildren();node('option','Choose a receiving class',announcementRecipient).value='';
    for(const classroom of classes.filter(c=>c.status==='active'))node('option',classroom.name,announcementRecipient).value=classroom.id;
    const editing=Boolean($('announcementForm').dataset.recordId);
    announcementRecipient.value=hasAnnouncementBoard&&detail?.classroom.status==='active'?selected:editing?selected:previous&&classes.some(c=>c.id===previous&&c.status==='active')?previous:detail?.classroom.status==='active'?selected:'';
    announcementRecipient.disabled=busy||editing;announcementRecipientLabel.hidden=hasAnnouncementBoard&&detail?.classroom.status==='active';
    announcementRecipientHelp.replaceChildren();
    if(hasAnnouncementBoard&&detail?.classroom.status==='active'){
        node('span','Receiving classroom',announcementRecipientHelp);
        node('strong',detail.classroom.name,announcementRecipientHelp);
    }else{
        announcementRecipientHelp.textContent=classes.some(c=>c.status==='active')?'Choose the class that should receive this message.':'Create or restore a class before saving or publishing.';
    }
}
const lessonCatalog=node(lessonLibraryPage?'section':'details',null,null,'teacher-lesson-catalog');lessonCatalog.id='teacherLessonCatalog';
if(!lessonLibraryPage)node('summary','Browse history lessons',lessonCatalog);
const catalogContent = classroomHome ? node('div', null, lessonCatalog, 'classroom-catalog-content') : lessonCatalog;
const catalogFilters=node('div',null,catalogContent,'teacher-catalog-filters');
const catalogSearchLabel=node('label','Find a lesson',catalogFilters),catalogSearch=node('input',null,catalogSearchLabel);
catalogSearch.type='search';catalogSearch.placeholder='Search by mission, chapter or learning goal';catalogSearch.maxLength=200;
const catalogEraLabel=node('label','Era',catalogFilters),catalogEra=node('select',null,catalogEraLabel);
const catalogChapterLabel=node('label','Chapter',catalogFilters),catalogChapter=node('select',null,catalogChapterLabel);
if (lessonLibraryPage) {
    const intro = document.querySelector('.teacher-intro');
    const hero = node('div', null, intro, 'lesson-library-hero-copy');
    const eyebrow = intro.querySelector(':scope > .eyebrow');
    eyebrow.textContent = 'Philippine history';
    const emblem = node('span', null, eyebrow, 'lesson-library-hero-icon');
    emblem.setAttribute('aria-hidden', 'true');
    addAccountIcon(emblem, 'M3 5c3-1 6-1 9 1v14c-3-2-6-2-9-1V5zm18 0c-3-1-6-1-9 1v14c3-2 6-2 9-1V5z');
    eyebrow.prepend(emblem);
    hero.append(eyebrow, intro.querySelector(':scope > h1'), intro.querySelector(':scope > p'));
    intro.prepend(hero);
    catalogSearchLabel.firstChild.textContent = 'Search lessons';
    catalogSearch.placeholder = 'Title, chapter, or learning goal';
    catalogEraLabel.firstChild.textContent = 'History era';
    const field = node('span', null, catalogSearchLabel, 'lesson-library-search-field');
    const icon = node('span', null, field);
    icon.setAttribute('aria-hidden', 'true');
    addAccountIcon(icon, 'M15.5 15.5 21 21 M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0z');
    field.append(catalogSearch);
}
let catalogFilterSelection = null;
let catalogChapterHelp = null;
if (classroomHome) {
    catalogSearchLabel.classList.add('classroom-catalog-control');
    const searchLabel = catalogSearchLabel.firstChild.textContent;
    catalogSearchLabel.firstChild.remove();
    node('span', searchLabel, catalogSearchLabel, 'classroom-catalog-field-label');
    const searchField = node('span', null, catalogSearchLabel, 'classroom-catalog-search');
    addAccountIcon(searchField, 'M15.5 15.5 21 21 M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0z');
    searchField.append(catalogSearch);
    const filterControl = node('div', null, catalogFilters, 'classroom-catalog-control');
    const filterLabel = node('span', 'Filter by era and chapter', filterControl, 'classroom-catalog-field-label');
    filterLabel.id = 'classroomCatalogFilterLabel';
    const disclosure = node('details', null, filterControl, 'classroom-filter-disclosure');
    const summary = node('summary', null, disclosure);
    summary.setAttribute('aria-labelledby', filterLabel.id);
    const filterIcon = node('span', null, summary, 'classroom-filter-icon');
    addAccountIcon(filterIcon, 'M4 6h16M7 12h10m-6 6h2M8 4v4m7 2v4m-3 2v4');
    catalogFilterSelection = node('span', 'All history lessons', summary, 'classroom-filter-selection');
    catalogFilterSelection.id = 'classroomCatalogFilterSelection';
    summary.setAttribute('aria-describedby', catalogFilterSelection.id);
    const chevron = node('span', null, summary, 'classroom-catalog-chevron');
    addAccountIcon(chevron, 'M6 9l6 6 6-6');
    const fields = node('div', null, disclosure, 'classroom-filter-fields');
    catalogEraLabel.firstChild.textContent = 'History era';
    fields.append(catalogEraLabel, catalogChapterLabel);
    catalogChapterHelp = node('small', 'Choose an era to see its chapters.', fields, 'classroom-chapter-help');
    catalogChapterHelp.id = 'classroomCatalogChapterHelp';
    catalogChapter.setAttribute('aria-describedby', catalogChapterHelp.id);
    catalogChapter.disabled = true;
}
const catalogToolbar = classroomHome || lessonLibraryPage ? node('div', null, catalogContent, 'classroom-catalog-toolbar') : null;
const catalogStatus = catalogToolbar ? node(lessonLibraryPage ? 'div' : 'p', '', catalogToolbar, 'classroom-catalog-status-line') : null;
const libraryResultCount = lessonLibraryPage ? node('strong', '', catalogStatus, 'lesson-library-result-count') : null;
const libraryResultRange = lessonLibraryPage ? node('span', '', catalogStatus, 'lesson-library-result-range') : null;
const libraryBrowseControls = lessonLibraryPage ? node('div', null, catalogToolbar, 'lesson-library-browse-controls') : null;
const libraryViewChoices = lessonLibraryPage ? node('div', null, libraryBrowseControls, 'lesson-library-view-choices') : null;
const libraryTopPager = lessonLibraryPage ? node('div', null, libraryBrowseControls, 'lesson-library-top-pager') : null;
if (libraryViewChoices) {
    const storageKey = 'lakbay:lesson-library-view';
    let initialView = 'grid';
    try {
        if (sessionStorage.getItem(storageKey) === 'list') initialView = 'list';
    } catch {}
    libraryViewChoices.setAttribute('role', 'group');
    libraryViewChoices.setAttribute('aria-label', 'Lesson layout');
    for (const [view, label, icon] of [
        ['grid', 'Grid', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'],
        ['list', 'List', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01']
    ]) {
        const control = button(label, libraryViewChoices, () => {
            if (lessonCatalog.dataset.libraryView === view) return;
            setLessonLibraryView(view);
            try { sessionStorage.setItem(storageKey, view); } catch {}
        });
        control.value = view;
        control.setAttribute('aria-controls', 'teacherCatalogResults');
        addLibraryActionIcon(control, icon);
    }
    setLessonLibraryView(initialView);
}
const libraryFilterBar = lessonLibraryPage ? node('div', null, catalogContent, 'lesson-library-active-filters') : null;
const libraryFilterControls = new Map();
if (libraryFilterBar) {
    libraryFilterBar.setAttribute('role', 'group');
    libraryFilterBar.setAttribute('aria-label', 'Active lesson filters');
    libraryFilterBar.hidden = true;
    for (const [field, label] of [[catalogSearch, 'Search'], [catalogEra, 'Era'], [catalogChapter, 'Chapter']]) {
        const chip = button('', libraryFilterBar, () => {
            field.value = '';
            if (field === catalogEra) renderCatalogChapters();
            catalogPage = 0;
            renderLessonCatalog();
            field.focus({preventScroll:true});
        });
        chip.classList.add('lesson-library-filter-chip');
        const text = node('span', '', chip);
        addLibraryActionIcon(chip, 'm7 7 10 10m0-10L7 17');
        libraryFilterControls.set(field, {chip, label, text});
    }
}
if (catalogStatus) {
    catalogStatus.setAttribute('role', 'status');
    catalogStatus.tabIndex = -1;
}
const catalogClear = catalogToolbar ? button(lessonLibraryPage ? 'Clear filters' : 'Reset search and filters', libraryFilterBar || catalogToolbar, () => {
    catalogSearch.value = catalogEra.value = catalogChapter.value = '';
    renderCatalogChapters();
    catalogPage = 0;
    catalogSearch.focus();
    renderLessonCatalog();
}) : null;
if (lessonLibraryPage) catalogClear.classList.add('lesson-library-clear-filters');
if (classroomHome) catalogSearch.placeholder = 'Search lessons';
const catalogResults=node('div',null,catalogContent);catalogResults.id='teacherCatalogResults';
if (!catalogToolbar) catalogResults.setAttribute('aria-live','polite');
$('teacher-assignments').append(lessonCatalog);
let catalogPage=0,catalogInitialized=false;
function lessonSceneArtwork(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
        const art = new URL(value, location.href);
        return art.protocol === 'https:' || art.origin === location.origin ? art.href : '';
    } catch { return ''; }
}
function chooseLibraryClassroom(mission, origin) {
    const dialog = node('dialog', null, document.body, 'lesson-library-classroom-dialog');
    const header = node('header', null, dialog);
    const copy = node('div', null, header);
    node('h2', 'Choose a classroom', copy).id = 'lessonLibraryClassroomTitle';
    node('p', mission.title || mission.name || mission.id, copy);
    dialog.setAttribute('aria-labelledby', 'lessonLibraryClassroomTitle');
    const close = button('Close', header, () => dialog.close());
    close.setAttribute('aria-label', 'Close classroom picker');
    close.autofocus = true;
    const activeClasses = classes.filter(classroom => classroom.status === 'active');
    const body = node('div', null, dialog, 'lesson-library-classroom-list');
    const hint = node('p', activeClasses.length ? 'Opens Learning Activities with this lesson selected.' : 'Create or restore a classroom to plan this lesson.', body, 'lesson-library-picker-hint');
    hint.id = 'lessonLibraryClassroomHint';
    dialog.setAttribute('aria-describedby', hint.id);
    if (!activeClasses.length) {
        node('a', 'Go to My Classes', body, 'teacher-class-link').href = teacherRoutes.classes;
    }
    for (const classroom of activeClasses) {
        const link = node('a', null, body, 'lesson-library-classroom-option');
        const url = new URL(classroomToolURL(classroom.id, 'assignments'));
        url.searchParams.set('mission', mission.id);
        link.href = url.href;
        const icon = node('span', null, link, 'lesson-library-option-icon');
        icon.setAttribute('aria-hidden', 'true');
        addAccountIcon(icon, navigationIcons.overview);
        node('strong', classroom.name, link);
        const arrow = node('span', null, link, 'lesson-library-option-arrow');
        arrow.setAttribute('aria-hidden', 'true');
        addAccountIcon(arrow, 'M5 12h14m-6-6 6 6-6 6');
    }
    dialog.addEventListener('close', () => {
        dialog.remove();
        if (origin?.isConnected) origin.focus({preventScroll:true});
    }, {once:true});
    dialog.showModal();
}
function addLibraryActionIcon(control, path) {
    const icon = node('span', null, null, 'lesson-library-button-icon');
    icon.setAttribute('aria-hidden', 'true');
    addAccountIcon(icon, path);
    control.prepend(icon);
}
function setLessonLibraryView(view) {
    lessonCatalog.dataset.libraryView = view;
    for (const control of libraryViewChoices.querySelectorAll('button')) {
        control.setAttribute('aria-pressed', String(control.value === view));
    }
    for (const notes of lessonCatalog.querySelectorAll('.lesson-library-notes')) notes.open = view === 'grid';
}
function previewTeacherLesson(mission, origin) {
    const detailedPreview = classroomHome || lessonLibraryPage;
    const dialog = node('dialog', null, document.body, 'teacher-lesson-preview');
    if (detailedPreview) dialog.classList.add('classroom-lesson-preview');
    const header = node('header', null, dialog, 'teacher-preview-header');
    const identity = detailedPreview ? node('div', null, header, 'classroom-preview-identity') : header;
    const contextLabel = [mission.eraTitle, mission.chapterTitle].filter(Boolean).join(' · ');
    if (detailedPreview && contextLabel) node('p', contextLabel, identity, 'teacher-preview-context');
    const title = node('h2', mission.title || mission.name || mission.id, identity);
    title.id = 'teacherPreviewTitle';
    dialog.setAttribute('aria-labelledby', title.id);
    const close = button(detailedPreview ? 'Close' : 'Close preview', header, () => dialog.close());
    close.setAttribute('aria-label', 'Close lesson preview');
    close.autofocus = true;
    const reading = detailedPreview ? node('div', null, dialog, 'classroom-preview-reading') : dialog;
    const scenes = mission.previewScenes || [];
    const goal = missionGoal(mission);
    if (detailedPreview) {
        if (goal) {
            const overview = node('section', null, reading, 'classroom-preview-overview');
            node('h3', 'Learning objective', overview);
            node('p', goal, overview);
        }
    } else {
        node('p', contextLabel, dialog, 'teacher-preview-context');
        node('p', goal || 'A learning goal has not been supplied for this mission.', dialog, 'teacher-preview-goal');
        node('p', 'Teacher preview. Your visit does not change student progress or scores.', dialog, 'teacher-note');
    }
    const story = node('section', null, reading, 'teacher-preview-scene');
    const footer = detailedPreview ? node('footer', null, dialog, 'classroom-preview-footer') : dialog;
    let index = 0;
    const controls = node('nav', null, footer, 'teacher-preview-controls');
    controls.setAttribute('aria-label', 'Story scenes');
    const previous = button(detailedPreview ? 'Previous' : 'Previous scene', controls, () => { index--; renderScene(true); });
    const position = detailedPreview && scenes.length > 1 ? node('select', null, controls, 'classroom-preview-scenes') : node('span', '', controls);
    if (position instanceof HTMLSelectElement) {
        position.setAttribute('aria-label', 'Choose a story scene');
        scenes.forEach((_, sceneIndex) => {
            node('option', `${sceneIndex + 1} of ${scenes.length}`, position).value = String(sceneIndex);
        });
        position.addEventListener('change', () => { index = Number(position.value); renderScene(true); });
    } else position.setAttribute('role', 'status');
    const next = button(detailedPreview ? 'Next' : 'Next scene', controls, () => { index++; renderScene(true); });
    previous.setAttribute('aria-label', 'Previous scene');
    next.setAttribute('aria-label', 'Next scene');
    controls.hidden = scenes.length < 2;
    if (classroomHome && detail?.classroom.status === 'active') {
        const previewActions = node('div', null, footer, 'classroom-lesson-preview-actions');
        const plan = button(classroomLessonActionLabel(mission.id), previewActions, () => planClassroomLesson(mission, origin, dialog), false);
        plan.classList.add('lp-button', 'lp-button-primary');
    } else if (lessonLibraryPage) {
        const previewActions = node('div', null, footer, 'classroom-lesson-preview-actions');
        const plan = button('Use in a class', previewActions, () => {
            dialog.close();
            chooseLibraryClassroom(mission, origin);
        }, false);
        plan.classList.add('lp-button', 'lp-button-primary');
        plan.setAttribute('aria-haspopup', 'dialog');
        addLibraryActionIcon(plan, 'M5 12h14m-6-6 6 6-6 6');
    }
    const assessment = node(detailedPreview ? 'details' : 'section', null, reading, 'teacher-preview-assessment');
    node(detailedPreview ? 'summary' : 'h3', 'What students practice', assessment);
    if (mission.reviewTopics?.length) {
        const topics = node('ul', null, assessment);
        for (const topic of mission.reviewTopics) node('li', topic.label, topics);
    } else node('p', 'Review the learning goal and the activities shown in each scene.', assessment);
    node('p', detailedPreview ? 'Students take the lesson quiz after the story.' : 'The mission quiz follows the story. Scene checks and their choices are available in this preview.', assessment);
    function renderScene(moveFocus = false) {
        story.replaceChildren();
        const scene = scenes[index];
        if (!scene) { node('p', 'No story scenes are available to preview yet.', story); return; }
        if (detailedPreview) node('p', `Scene ${index + 1} of ${scenes.length}`, story, 'classroom-preview-scene-number');
        const heading = node('h3', scene.title || 'Story scene', story);
        heading.tabIndex = -1;
        if (position instanceof HTMLSelectElement) position.value = String(index);
        else position.textContent = `Scene ${index + 1} of ${scenes.length}`;
        previous.disabled = index === 0;
        next.disabled = index === scenes.length - 1;
        const context = [scene.dateRange || scene.period, scene.location || scene.place].filter(Boolean).join(' · ');
        if (context) node('p', context, story, 'teacher-preview-context');
        const art = lessonSceneArtwork(scene.imageUrl);
        if (art) {
            const image = node('img', null, story);
            image.alt = scene.imageAlt || '';
            image.addEventListener('error', () => image.remove(), {once:true});
            image.src = art;
        }
        for (const paragraph of String(scene.content || '').split(/\n\s*\n/).filter(text => text.trim())) node('p', paragraph.trim(), story, 'teacher-preview-reading');
        const clues = Array.isArray(scene.exploreItems) ? scene.exploreItems.filter(clue => clue?.title && clue.discovery) : [];
        for (const clue of clues) {
            const item = node('details', null, story, 'teacher-preview-clue');
            node('summary', clue.title, item);
            node('p', clue.discovery, item);
        }
        for (const [label, prompt, choices] of [
            ['Quick check', scene.checkQuestion, scene.checkChoices],
            ['Historical decision', scene.decisionQuestion, scene.decisionChoices],
            [scene.clueHunt?.title || 'Clue investigation', scene.clueHunt?.question, scene.clueHunt?.choices]
        ]) {
            if (!prompt) continue;
            const activity = node(detailedPreview ? 'details' : 'section', null, story, 'teacher-preview-activity');
            node(detailedPreview ? 'summary' : 'h4', label, activity);
            node('p', prompt, activity);
            if (Array.isArray(choices)) {
                const options = node('ul', null, activity);
                for (const choice of choices.filter(value => typeof value === 'string' && value.trim())) node('li', choice, options);
            }
        }
        for (const activity of [scene.tradeActivity, scene.routeActivity, scene.exhibitActivity]) {
            if (!activity?.title || !activity.instructions) continue;
            const brief = node(detailedPreview ? 'details' : 'section', null, story, 'teacher-preview-activity');
            node(detailedPreview ? 'summary' : 'h4', activity.title, brief);
            node('p', activity.instructions, brief);
        }
        if (moveFocus && detailedPreview) {
            reading.scrollTop += story.getBoundingClientRect().top - reading.getBoundingClientRect().top - 8;
            heading.focus({preventScroll:true});
        } else if (moveFocus) heading.focus();
    }
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    renderScene();
    dialog.showModal();
}
function classroomLessonActionLabel(missionId) {
    if ($('assignmentMission').value !== missionId) return 'Plan activity';
    return $('assignmentForm').dataset.recordId ? 'Continue editing' : 'Resume activity';
}
function setCatalogLessonAction(control) {
    const label = classroomLessonActionLabel(control.dataset.catalogMission);
    if (control.textContent === label) return;
    control.textContent = label;
    control.setAttribute('aria-label', label + ': ' + control.dataset.catalogTitle);
    control.classList.toggle('classroom-lesson-resume', label !== 'Plan activity');
}
async function planClassroomLesson(mission, origin, previewDialog) {
    const room = detail?.classroom;
    const form = $('assignmentForm');
    const missionInput = $('assignmentMission');
    if (busy || !classroomCatalogReady || room?.status !== 'active' || !missions.some(item => item.id === mission.id)) return;
    if (pendingClassroomChange || publicationWrites.get('assignment')?.uncertain) {
        await allowDiscard();
        return;
    }
    if (missionInput.value === mission.id) {
        previewDialog?.close();
        openAssignmentComposer(origin);
        return;
    }
    const signature = formSignature(form);
    const generation = epoch;
    if (formBaselines.has(form.id) && signature !== formBaselines.get(form.id)) {
        const title = mission.title || mission.name || mission.id;
        if (!(await appConfirm(`You’re switching to “${title}”. Unsaved changes to your current activity will be discarded.`, {title:'Switch lessons?', confirmLabel:'Switch lesson'}))) return;
    }
    if (generation !== epoch || busy || pendingClassroomChange || publicationWrites.get('assignment')?.uncertain ||
        detail?.classroom.id !== room.id || detail.classroom.status !== 'active' || signature !== formSignature(form)) return;
    form.reset();
    delete form.dataset.recordId;
    $('assignmentCancel').hidden = true;
    renderAssignmentRecipients();
    renderAssignmentPreview();
    rememberEdits([form.id]);
    missionInput.value = mission.id;
    missionInput.dispatchEvent(new Event('change', {bubbles:true}));
    previewDialog?.close();
    openAssignmentComposer(origin);
}
async function openLibraryLessonPlan() {
    if (!classroomHome || !detail || busy || classroomToolView() !== 'assignments') return;
    const url = new URL(location.href);
    const missionId = url.searchParams.get('mission');
    if (!missionId || (!classroomCatalogReady && detail.classroom.status === 'active')) return;
    url.searchParams.delete('mission');
    history.replaceState(history.state, '', url.href);
    if (detail.classroom.status !== 'active') {
        message('Restore this classroom before planning a lesson.', true);
        return;
    }
    const mission = missions.find(item => item.id === missionId);
    if (!mission) {
        message('This lesson is no longer available. Choose another lesson from the catalog.', true);
        return;
    }
    await planClassroomLesson(mission);
}
function renderCatalogChapters() {
    const selectedChapter = catalogChapter.value;
    const era = catalogEra.value;
    const awaitingEra = classroomHome && !era;
    catalogChapter.replaceChildren();
    node('option', awaitingEra ? 'Choose an era first' : 'All chapters', catalogChapter).value = '';
    if (classroomHome) {
        catalogChapter.disabled = busy || awaitingEra;
        catalogChapterHelp.hidden = !awaitingEra;
    }
    if (awaitingEra) return;
    const chapters=new Map();
    for(const item of missions.filter(item=>!era||item.eraTitle===era)) chapters.set(item.chapterId,item.chapterTitle||item.chapterId);
    for(const [id,title] of chapters)node('option',title,catalogChapter).value=id;
    if ((classroomHome || lessonLibraryPage) && chapters.has(selectedChapter)) catalogChapter.value = selectedChapter;
}
const normalizeCatalogSearch = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim();
function populateCatalogEras(selectedEra = '') {
    const eras = new Set(missions.map(item => item.eraTitle).filter(Boolean));
    catalogEra.replaceChildren();
    node('option', 'All eras', catalogEra).value = '';
    for (const era of eras) node('option', era, catalogEra).value = era;
    catalogEra.value = eras.has(selectedEra) ? selectedEra : '';
}
function renderLibraryFilterChips() {
    let active = false;
    for (const [field, {chip, label, text}] of libraryFilterControls) {
        const value = field === catalogSearch ? field.value.trim() : field.value && field.selectedOptions[0]?.textContent;
        chip.hidden = !value;
        if (!value) continue;
        active = true;
        const caption = label + ' · ' + value;
        if (text.textContent !== caption) text.textContent = caption;
        chip.setAttribute('aria-label', `Remove ${label.toLowerCase()} filter for ${value}`);
        chip.title = value;
    }
    libraryFilterBar.hidden = !active;
}
function renderCatalogPager(parent, pages, compact = false) {
    if (pages < 2) return;
    const pager = node('nav', null, parent, 'classroom-catalog-pagination');
    pager.setAttribute('aria-label', lessonLibraryPage && !compact ? 'Lesson result pages after the list' : 'Lesson result pages');
    if (compact) pager.classList.add('lesson-library-compact-pagination');
    const move = offset => {
        const page = catalogPage + offset;
        if (busy || page < 0 || page >= pages) return;
        catalogPage = page;
        renderLessonCatalog();
        catalogStatus.focus();
    };
    const previous = button('Previous', pager, () => move(-1));
    node('span', `Page ${catalogPage + 1} of ${pages}`, pager);
    const next = button('Next', pager, () => move(1));
    previous.disabled = catalogPage === 0;
    next.disabled = catalogPage === pages - 1;
    if (compact) {
        for (const [control, label, path] of [
            [previous, 'Previous page', 'm15 5-7 7 7 7'],
            [next, 'Next page', 'm9 5 7 7-7 7']
        ]) {
            control.setAttribute('aria-label', label);
            control.title = label;
            const text = node('span', control.textContent, null, 'lesson-library-page-label');
            control.replaceChildren(text);
            addLibraryActionIcon(control, path);
        }
    }
    if (lessonLibraryPage) {
        previous.toggleAttribute('data-library-page-boundary', previous.disabled);
        next.toggleAttribute('data-library-page-boundary', next.disabled);
    }
}
function renderLessonCatalog(reset=false) {
    if(reset){catalogSearch.value='';
        populateCatalogEras();
        catalogChapter.value = '';
        renderCatalogChapters();
        catalogPage=0;catalogInitialized=true;
    }
    catalogResults.replaceChildren();
    const term=catalogSearch.value.trim().toLocaleLowerCase();
    const terms = classroomHome || lessonLibraryPage ? normalizeCatalogSearch(term).split(/\s+/).filter(Boolean) : [];
    const matching = missions.filter(item => {
        if ((catalogEra.value && item.eraTitle !== catalogEra.value) || (catalogChapter.value && item.chapterId !== catalogChapter.value)) return false;
        if (!term) return true;
        const searchable = [item.title, item.name, item.eraTitle, item.chapterTitle, missionGoal(item), ...(classroomHome ? item.reviewTopics?.map(topic => topic.label) || [] : [])].filter(Boolean).join(' ');
        if (!classroomHome && !lessonLibraryPage) return searchable.toLocaleLowerCase().includes(term);
        const normalized = normalizeCatalogSearch(searchable);
        return terms.every(word => normalized.includes(word));
    });
    const pages = Math.ceil(matching.length / 8);
    catalogPage = Math.min(catalogPage, Math.max(0, pages - 1));
    if (catalogStatus) {
        const total = `${matching.length} ${matching.length === 1 ? 'lesson' : 'lessons'}`;
        const range = matching.length > 8 ? `Showing ${catalogPage * 8 + 1}–${Math.min((catalogPage + 1) * 8, matching.length)}` : '';
        if (libraryResultCount) {
            if (libraryResultCount.textContent !== total) libraryResultCount.textContent = total;
            if (libraryResultRange.textContent !== range) libraryResultRange.textContent = range;
            libraryResultRange.hidden = !range;
            libraryTopPager.replaceChildren();
            libraryTopPager.hidden = pages < 2;
            renderCatalogPager(libraryTopPager, pages, true);
            renderLibraryFilterChips();
        } else {
            const count = range ? `${total} · ${range}` : total;
            if (catalogStatus.textContent !== count) catalogStatus.textContent = count;
        }
        catalogClear.hidden = !term && !catalogEra.value && !catalogChapter.value;
        const selectedFilters = [catalogEra, catalogChapter].filter(control => control.value).map(control => control.selectedOptions[0]?.textContent).filter(Boolean);
        const filterSelection = selectedFilters.length === 1 ? selectedFilters[0] + ' · All chapters'
            : selectedFilters.join(' · ') || 'All history lessons';
        if (catalogFilterSelection) {
            catalogFilterSelection.textContent = filterSelection;
            catalogFilterSelection.title = filterSelection;
        }
        if (!matching.length) {
            const empty = node('div', null, catalogResults, 'classroom-catalog-empty');
            node('strong', missions.length ? 'No matching lessons' : 'No lessons available yet', empty);
            if (missions.length) node('p', 'Try a shorter search or choose a broader era or chapter.', empty);
            return;
        }
    } else {
        node('p',`${matching.length} matching lessons${matching.length?' · Showing '+(catalogPage*8+1)+'-'+Math.min((catalogPage+1)*8,matching.length):''}.`,catalogResults,'teacher-note');
        if(!matching.length)node('p',missions.length?'No matching lessons. Try another search or choose All chapters.':'No active lessons are available to browse yet.',catalogResults);
    }
    const grid=node('div',null,catalogResults,'teacher-catalog-grid');
    if (lessonLibraryPage && reset) grid.classList.add('lesson-library-grid-enter');
    for(const item of matching.slice(catalogPage*8,(catalogPage+1)*8)){
        if (classroomHome || lessonLibraryPage) {
            const card = node('article', null, grid, 'classroom-lesson-card');
            if (lessonLibraryPage) card.dataset.lessonId = item.id;
            const cover = node('div', null, card, 'classroom-lesson-cover');
            const art = chapterArtworkFor(item.chapterId)?.src;
            if (art) {
                const image = node('img', null, cover);
                image.alt = '';
                image.loading = 'lazy';
                image.decoding = 'async';
                image.addEventListener('error', () => image.remove(), {once:true});
                image.src = art;
            }
            if (!lessonLibraryPage && item.eraTitle) node('p', item.eraTitle, cover, 'classroom-lesson-era');
            const content = node('div', null, card, 'classroom-lesson-card-content');
            const lesson = node('header', null, content, 'classroom-lesson-card-heading');
            const title = item.title || item.name || item.id;
            if (lessonLibraryPage && (item.eraTitle || item.chapterTitle)) {
                const context = node('div', null, lesson, 'lesson-library-card-context');
                if (item.eraTitle) node('span', item.eraTitle, context, 'classroom-lesson-era');
                if (item.chapterTitle) node('span', item.chapterTitle, context, 'classroom-lesson-chapter');
            }
            node('h3', title, lesson);
            if (!lessonLibraryPage && item.chapterTitle) node('p', item.chapterTitle, lesson, 'classroom-lesson-chapter');
            const goal = missionGoal(item);
            const question = typeof item.learningGuide?.question === 'string' ? item.learningGuide.question.trim() : '';
            let notes = content;
            if (lessonLibraryPage && (goal || question)) {
                notes = node('details', null, content, 'lesson-library-notes');
                notes.open = lessonCatalog.dataset.libraryView === 'grid';
                node('summary', 'Teaching notes', notes);
            }
            if (goal) {
                const objective = node('div', null, notes, 'classroom-lesson-objective');
                node('strong', 'Learning objective', objective);
                node('p', goal, objective);
            }
            if (question) {
                const discussion = node('details', null, notes, 'classroom-lesson-discussion');
                node('summary', 'Discussion prompt', discussion);
                node('p', question, discussion);
            }
            const actions = node('div', null, content, 'classroom-lesson-actions');
            const preview = button('Preview lesson', actions, event => previewTeacherLesson(item, event.currentTarget));
            preview.setAttribute('aria-label', 'Preview lesson: ' + title);
            if (lessonLibraryPage) {
                lesson.after(actions);
                addLibraryActionIcon(preview, 'M10 7l7 5-7 5V7zM3 5h18v14H3z');
                const use = button('Use in a class', actions, event => chooseLibraryClassroom(item, event.currentTarget), false);
                use.setAttribute('aria-label', 'Use in a class: ' + title);
                use.setAttribute('aria-haspopup', 'dialog');
                addLibraryActionIcon(use, 'M5 12h14m-6-6 6 6-6 6');
            } else if (detail?.classroom.status === 'active') {
                const plan = button('', actions, event => planClassroomLesson(item, event.currentTarget));
                plan.dataset.catalogMission = item.id;
                plan.dataset.catalogTitle = title;
                setCatalogLessonAction(plan);
            }
            continue;
        }
        const card=node('article',null,grid,'teacher-class-card');node('span',item.chapterTitle||item.chapterId,card,'eyebrow');
        node('h3',item.title||item.name||item.id,card);
        node('p',missionGoal(item)||'Learning goal not supplied. Review the lesson before using it in class.',card,'teacher-note');
        const question=item.learningGuide?.question;if(typeof question==='string'&&question.trim())node('p','Discussion prompt: '+question,card);
        const actions=node('div',null,card,'teacher-actions lesson-card-actions');
        const activityLabel=detail?.classroom.status==='active'?'Prepare Assignment':'Choose a Receiving Class';
        const prepare=button(activityLabel,actions,async ()=>{
            if(!(await allowDiscard()))return;
            if(detail?.classroom.status==='active'){
                const form=$('assignmentForm');form.reset();delete form.dataset.recordId;$('assignmentCancel').hidden=true;
                $('assignmentMission').value=item.id;renderAssignmentPreview();rememberEdits(['assignmentForm']);
                if(hasAssignmentBoard)openAssignmentComposer();else form.scrollIntoView({block:'start',behavior:'smooth'});form.elements.namedItem('instructions').focus();
            }else{
                const existing=card.querySelector('.teacher-catalog-class-choices');
                if(existing){existing.hidden=!existing.hidden;prepare.setAttribute('aria-expanded',String(!existing.hidden));return;}
                const choices=node('div',null,card,'teacher-catalog-class-choices');choices.id='catalog-classes-'+item.id;
                prepare.setAttribute('aria-controls',choices.id);prepare.setAttribute('aria-expanded','true');
                if(!classes.some(c=>c.status==='active')){node('p','Create a class to publish this mission. You can keep browsing without one.',choices,'teacher-note');const link=node('a','Create a Class',choices,'teacher-class-link');link.href=teacherRoutes.classes;return;}
                node('p','Prepare this mission for:',choices,'teacher-note');
                for (const classroom of classes.filter(c => c.status === 'active')) {
                    const link = node('a', classroom.name, choices, 'teacher-class-link');
                    const url = new URL(teacherRoutes.assignments, location.href);
                    url.searchParams.set('class', classroom.id);
                    url.searchParams.set('mission', item.id);
                    link.href = url.href;
                }
            }
        });
        if(detail?.classroom.status!=='active')prepare.setAttribute('aria-expanded','false');
        button('Preview as student',actions,()=>previewTeacherLesson(item));
    }
    if (classroomHome || lessonLibraryPage) {
        renderCatalogPager(catalogResults, pages);
        return;
    }
    const navigation=node('div',null,catalogResults,'teacher-actions');
    if(catalogPage>0)button('Previous Lessons',navigation,()=>{catalogPage--;renderLessonCatalog();});
    if((catalogPage+1)*8<matching.length)button('Next Lessons',navigation,()=>{catalogPage++;renderLessonCatalog();});
}
catalogSearch.addEventListener('input',()=>{catalogPage=0;renderLessonCatalog();});
catalogChapter.addEventListener('change',()=>{catalogPage=0;renderLessonCatalog();});
catalogEra.addEventListener('change',()=>{renderCatalogChapters();catalogPage=0;renderLessonCatalog();});
const studentClassToolbar=node('div',null,null,'teacher-student-class-toolbar');
const backToProgressClassrooms=button('Back',studentClassToolbar,async () => {
    const classroomId = detail?.classroom.id;
    if (!classroomId || new URL(location.href).searchParams.get('fromClassroom') !== classroomId) return selectStudentProgressClass('all');
    if (!(await allowDiscard()) || selected !== classroomId) return;
    location.assign(classroomURL(classroomId) + '#classroomRosterTitle');
});
backToProgressClassrooms.setAttribute('aria-label','Back to classrooms');
backToProgressClassrooms.classList.add('progress-back-to-classrooms');
addAccountIcon(backToProgressClassrooms,'M19 12H5m6 6-6-6 6-6');
const studentClassLabel=node('label','Switch classroom',studentClassToolbar);
const studentClassFilter=node('select',null,studentClassLabel);studentClassFilter.id='teacherStudentClassFilter';
const progressClassOverview=node('section',null,studentClassToolbar,'progress-class-overview');
progressClassOverview.setAttribute('aria-labelledby','progressClassTitle');
const rosterContext=node('header',null,progressClassOverview,'teacher-roster-context');
const rosterScenery=node('div',null,rosterContext,'progress-class-scenery');
rosterScenery.setAttribute('aria-hidden','true');
const rosterClassMark=node('span',null,rosterContext,'progress-overview-mark');
rosterClassMark.setAttribute('aria-hidden','true');
const rosterHeading=node('div',null,rosterContext,'progress-overview-heading');
const rosterTitleRow=node('div',null,rosterHeading,'progress-class-title-row');
const rosterClassGrade=node('span','',rosterTitleRow,'progress-class-grade');
const glanceClassStatus=node('span','',rosterTitleRow,'glance-class-status');
const rosterContextTitle=node(routeName==='students'?'h1':'h2','Choose a classroom',rosterHeading);
rosterContextTitle.id='progressClassTitle';
const rosterContextNote=node('p',null,rosterHeading,'teacher-note');
const rosterMetrics=node('div',null,progressClassOverview,'progress-class-metrics');rosterMetrics.hidden=true;rosterMetrics.setAttribute('aria-label','Selected classroom summary');
if(routeName==='students')document.querySelector('.teacher-intro').classList.add('student-progress-hero');
const allClassRoster=node('section',null,null,'teacher-all-class-roster');allClassRoster.id='teacherAllClassRoster';
$('teacher-students').prepend(studentClassToolbar,allClassRoster);
const studentListPanel=node('section',null,null,'student-list-panel');
studentListPanel.id='studentListPanel';
studentListPanel.setAttribute('aria-labelledby','studentListHeading');
const studentListHeader=node('header',null,studentListPanel,'student-list-panel-heading');
const studentListIdentity=node('div',null,studentListHeader,'student-list-identity');
const studentListIcon=node('span',null,studentListIdentity,'student-list-icon');
studentListIcon.setAttribute('aria-hidden','true');
addAccountIcon(studentListIcon,navigationIcons.students);
const studentListCopy=node('div',null,studentListIdentity);
node('h2','Student list',studentListCopy).id='studentListHeading';
const studentListScope=node('p','Select a student to open their learning report.',studentListCopy,'teacher-note');
$('rosterSearchForm').before(studentListPanel);
studentListPanel.append($('rosterSearchForm'),$('rosterSearchStatus'),$('teacherRoster'));
const checkInPanel=node('details',null,null,'roster-check-ins');
const checkInTitle=node('summary',null,checkInPanel);
addAccountIcon(node('span',null,checkInTitle,'check-in-symbol'),'M12 21s-9-5-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 7-9 12-9 12ZM7 12h3l2-4 2 6 1-2h2');
const checkInIntro=node('span',null,checkInTitle,'check-in-copy');
node('strong','Who might need help?',checkInIntro);
node('span','Help requests and recent quiz results across your class',checkInIntro);
const checkInCount=node('span',null,checkInTitle,'check-in-count');
addAccountIcon(node('span',null,checkInTitle,'check-in-chevron'),'m6 9 6 6 6-6');
const checkInBar=node('div',null,checkInPanel,'check-in-bar');
const checkInStatus=node('p',null,checkInBar);
checkInStatus.setAttribute('role','status');
const checkInRefresh=button('Check again',checkInBar,checkClassSupport);
addAccountIcon(checkInRefresh,'M20 11a8 8 0 1 0-2 6M20 4v7h-7');
const checkInList=node('div',null,checkInPanel,'check-in-list');
node('p','Help requests come first. A mission appears here only if the latest quiz was below the passing goal in the last 14 days or the student asked for help.',checkInPanel,'teacher-note');
let checkInClass=null,checkInRun=0;
checkInPanel.addEventListener('toggle',()=>{if(checkInPanel.open&&!checkInStatus.textContent)checkClassSupport();});
$('rosterSearchForm').before(checkInPanel);
const rosterProgressMessage=node('div',null,null,'roster-progress-message');
rosterProgressMessage.hidden=true;
const rosterProgressStatus=node('span',null,rosterProgressMessage);
rosterProgressStatus.setAttribute('role','status');
button('Retry progress',rosterProgressMessage,()=>{
    for(const row of $('teacherRoster').querySelectorAll('[data-progress-state="unavailable"]'))rosterProgress.delete(row.dataset.userId);
    renderRoster();
    const heading=$('studentListHeading');
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
});
$('teacherRoster').before(rosterProgressMessage);
const classReportPanel=node('details',null,null,'classroom-report-tools');
studentListPanel.after(classReportPanel);
classReportPanel.id='classLearningSnapshot';
classReportPanel.hidden=true;
const classReportHeading=node('summary',null,classReportPanel);
const classReportIcon=node('span',null,classReportHeading,'snapshot-icon');
classReportIcon.setAttribute('aria-hidden','true');
addAccountIcon(classReportIcon,navigationIcons.assignments);
const classReportTitle=node('span',null,classReportHeading,'snapshot-heading');
node('strong','Class progress report',classReportTitle);
node('span','Assigned work, deadlines, and learning progress by student',classReportTitle);
const classReportBody=node('div',null,classReportPanel,'snapshot-body');
const classReportToolbar=node('div',null,classReportBody,'snapshot-toolbar');
node('p','Class work counts currently published activities. LakbayPanahon totals cover the full mission catalog.',classReportToolbar,'teacher-note');
const classReportFeedback=node('div',null,classReportBody,'snapshot-feedback');
classReportFeedback.hidden=true;
const classReportStatus=node('p',null,classReportFeedback,'teacher-note');
classReportStatus.setAttribute('role','status');
const classReportLoading=node('progress',null,classReportFeedback);
classReportLoading.hidden=true;
classReportLoading.setAttribute('aria-label','Students checked');
const classReportResults=node('div',null,classReportBody,'classroom-report-results');
function clearClassReport(){
    classReportPanel.open=false;
    classReportResults.replaceChildren();
    classReportResults.setAttribute('aria-busy','false');
    classReportStatus.textContent='';
    classReportFeedback.hidden=true;
    classReportFeedback.dataset.state='idle';
    classReportLoading.hidden=true;
    classReportPrepare.textContent='Load report';
}
function openProgressSection(section){
    if(section instanceof HTMLDetailsElement)section.open=true;
    section.scrollIntoView({block:'start',behavior:'instant'});
    const heading=section.querySelector('summary,h2,h3,h4');
    if(!heading)return;
    if(heading.tagName!=='SUMMARY')heading.tabIndex=-1;
    heading.focus({preventScroll:true});
}
function updateSnapshotVisibility(){
    classReportPanel.hidden=studentListPanel.hidden||detail?.classroom.status!=='active'||!detail.members.length;
}
function renderClassSnapshot(reportRows,students,assigned,canExport,download){
    const rows=reportRows.slice(7);
    const content=document.createDocumentFragment();
    if(!rows.length){
        node('p','No students are currently enrolled in this classroom.',content,'snapshot-empty');
        classReportResults.replaceChildren(content);
        return;
    }
    const unchecked=students.filter(({report})=>!report||(report.classActivities?.unavailable||0)>0).length;
    const overdue=students.filter(({report})=>report?.classActivities?.overdue>0).length;
    const metrics=node('dl',null,content,'snapshot-metrics');
    for(const [label,value] of [
        ['Students in class',rows.length],
        ['Published class activities',assigned],
        ['Students with overdue work',assigned&&unchecked?(overdue?`At least ${overdue}`:'–'):overdue]
    ]){
        const metric=node('div',null,metrics);
        node('dt',label,metric);
        node('dd',String(value),metric);
    }
    if(unchecked){
        node('p',`Some records could not be checked for ${unchecked} ${unchecked===1?'student':'students'}. Refresh the report to try again.`,content,'snapshot-availability');
    }
    const headings=['Student','Class activities','Latest class completion','LakbayPanahon progress'];
    const wrap=node('div',null,content,'teacher-table-wrap snapshot-table');
    const reportTable=node('table',null,wrap);
    node('caption','Saved class learning records',reportTable,'snapshot-table-caption');
    const header=node('tr',null,node('thead',null,reportTable));
    for(const label of headings)node('th',label,header).scope='col';
    const body=node('tbody',null,reportTable);
    for(const [index,[name,availability,completed,total,score,result]] of rows.entries()){
        const row=node('tr',null,body);
        const student=node('td',null,row);
        node('strong',name,student);
        const classWork=node('td',null,row,'snapshot-class-work');
        const lastCompletion=node('td',null,row,'snapshot-class-completion');
        const platform=node('td',null,row,'snapshot-platform-progress');
        for(const [cell,label] of [[classWork,headings[1]],[lastCompletion,headings[2]],[platform,headings[3]]])
            node('span',label,cell,'snapshot-mobile-label').setAttribute('aria-hidden','true');
        const summary=students[index].report?.classActivities;
        const unverified=assigned>0&&(!summary||summary.unavailable===assigned);
        if(!assigned)node('span','No activities assigned',classWork);
        else if(unverified)node('span','Progress unavailable',classWork);
        else {
            node('strong',`${summary.completed} of ${assigned} completed`,classWork);
            const outstanding=[
                [summary.overdue,'overdue'],[summary.upcoming,'due later'],[summary.noDueDate,'without a deadline'],
                [summary.dueBeforeJoining,'due before joining'],[summary.unavailable,'not checked']
            ];
            for(const [count,label] of outstanding)if(count)node('span',count+' '+label,classWork,label==='overdue'?'snapshot-row-note snapshot-overdue':'snapshot-row-note');
            if(summary.completed===assigned)node('span','Up to date',classWork,'snapshot-row-note');
        }
        if(summary?.latest){
            const completion=new Date(summary.latest.completedAt);
            node('strong',summary.latest.title,lastCompletion);
            node('time',rosterCompletionDate.format(completion),lastCompletion,'snapshot-row-note').dateTime=completion.toISOString();
        }else node('span',unverified||summary?.unavailable?'Unavailable':assigned?'None yet':'–',lastCompletion);
        if(availability!=='Available'){
            node('span','Records unavailable',platform);
            continue;
        }
        node('strong',total?`${completed} of ${total} missions`:'No missions available',platform);
        const missionXp=rows[index][reportRows[6].indexOf('Mission XP')];
        if(missionXp>0)node('span',missionXp.toLocaleString('en-PH')+' mission XP',platform,'snapshot-row-note snapshot-mission-xp');
        if(Number.isFinite(score)){
            node('span',`Latest quiz: ${score}%`+(result==='Unavailable'?'':' · '+result),platform,'snapshot-row-note');
        }else{
            const quizStatus=result==='No dated quiz attempt'?'No dated attempt yet':result==='Latest attempt unclear'?result:'Score unavailable';
            node('span',quizStatus,platform,'snapshot-row-note');
        }
    }
    const footer=node('div',null,content,'snapshot-export');
    if(canExport)button('Download class CSV',footer,download);
    else if(teacherPlan?.enabled)node('a','CSV downloads are included in Teacher Lakbay Plus',footer,'teacher-class-link').href=myPlanURL;
    classReportResults.replaceChildren(content);
}
const classReportPrepare=button('Load report',classReportToolbar,()=>{
    const classId=selected,generation=epoch;
    if(!classId||busy)return;
    const current=()=>generation===epoch&&selected===classId;
    const hadSnapshot=classReportResults.hasChildNodes();
    const restoreFocus=document.activeElement===classReportPrepare;
    void task(async()=>{
        classReportFeedback.hidden=false;
        classReportFeedback.dataset.state='loading';
        classReportResults.setAttribute('aria-busy','true');
        classReportLoading.hidden=false;
        classReportLoading.removeAttribute('value');
        classReportPrepare.textContent='Loading report…';
        classReportStatus.textContent='Checking classroom membership…';
        try{
            const fresh=await loadTeacherClassRoster(classId,{includeActivities:true});
            if(!current())return;
            if(fresh.classroom.status!=='active')throw Error('Restore this class before loading its report.');
            const students=[];
            const total=fresh.members.length;
            const generatedAt=new Date();
            const reportTime=generatedAt.getTime();
            if(total){classReportLoading.max=total;classReportLoading.value=0;}
            for(let offset=0;offset<total;offset+=20){
                classReportStatus.textContent=`Checked ${students.length} of ${total} students…`;
                const group=fresh.members.slice(offset,offset+20);
                const results=await loadTeacherStudentBatch(classId,group.map(member=>member.userId),{classActivities:fresh.activities,reportTime});
                if(!current())return;
                results.forEach((result,index)=>{
                    const {userId}=group[index];
                    const report=result.status==='fulfilled'?result.value:null;
                    const name=[report?.profile?.firstName,report?.profile?.middleName,report?.profile?.lastName,report?.profile?.nameSuffix].filter(Boolean).join(' ');
                    students.push({name:name||names.get(userId)||'Student account '+userId.slice(-8),report});
                });
                classReportLoading.value=students.length;
            }
            const assignedActivities=fresh.activities.length;
            const rows=classroomReportRows({className:fresh.classroom.name,students,missions,generatedAt,assignedActivities});
            const scope=classReportScope(fresh);
            renderClassSnapshot(rows,students,assignedActivities,hasPremiumTools(),()=>task(async()=>{
                const latest=await loadTeacherClassRoster(classId,{includeActivities:true});
                await checkReportAccess();
                if(!current())return;
                if(classReportScope(latest)!==scope){
                    classReportFeedback.dataset.state='error';
                    classReportStatus.textContent='The classroom roster or published goals changed. Refresh the class report before downloading.';
                    classReportResults.querySelector('.snapshot-export button')?.remove();
                    classReportStatus.tabIndex=-1;
                    classReportStatus.focus({preventScroll:true});
                    return;
                }
                downloadLearningReport(rows,'lakbay-class-learning-report.csv');
            }));
            classReportFeedback.dataset.state='ready';
            classReportStatus.textContent='Updated '+generatedAt.toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'})+' (Philippine time)';
        }catch{
            if(!current())return;
            classReportFeedback.dataset.state='error';
            classReportStatus.textContent=hadSnapshot?'Could not refresh. The previous report may be out of date.':'Could not load the report. Try again.';
        }finally{
            if(current()){
                classReportResults.setAttribute('aria-busy','false');
                classReportLoading.hidden=true;
                classReportPrepare.textContent=classReportResults.hasChildNodes()?'Refresh report':classReportFeedback.dataset.state==='error'?'Try again':'Load report';
            }
        }
    }).then(()=>{
        if(current()&&restoreFocus&&classReportPanel.open&&document.activeElement===document.body)classReportPrepare.focus({preventScroll:true});
    });
},false);

let allRosterRequest=0;
async function selectStudentProgressClass(classId){
    const generation=epoch;
    const previous=detail?.classroom.id||'all';
    studentClassFilter.value=previous;
    if(classId===previous||busy||!(await allowDiscard())||generation!==epoch||busy)return;
    if(classId==='all'){
        detail=null;selected=null;clearStudentReport();clearClassReport();
        rosterProgress.clear();
        const url=new URL(location.href);
        for(const key of ['class','student','search','rosterPage','followup','request','fromRequest','fromKind','fromClassRoster','fromClassroom'])url.searchParams.delete(key);
        history.replaceState(null,'',url.href);
        await tab('students');
        applyArchiveState();
        const heading=allClassRoster.querySelector('h2');
        if(heading){
            heading.tabIndex=-1;
            heading.focus();
        }
    }else task(()=>openClass(classId));
}
studentClassFilter.addEventListener('change',()=>selectStudentProgressClass(studentClassFilter.value));
function classroomInitials(title){
    return title.match(/[\p{L}\p{N}]+/gu)?.slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase()||'–';
}
function renderStudentClassFilter() {
    studentClassToolbar.dataset.view=detail?'roster':'directory';
    const classroomId=detail?.classroom.id||'';
    const fromClassroom = Boolean(classroomId) && new URL(location.href).searchParams.get('fromClassroom') === classroomId;
    backToProgressClassrooms.setAttribute('aria-label', fromClassroom ? 'Back to classroom' : 'Back to classrooms');
    if(progressClassOverview.dataset.classroomId!==classroomId)progressClassOverview.dataset.classroomId=classroomId;
    studentClassLabel.hidden=routeName==='students'&&classes.length<2;
    studentClassFilter.replaceChildren();node('option','All classrooms',studentClassFilter).value='all';
    for(const classroom of classes)node('option',classroom.name+(classroom.status==='archived'?' (archived)':''),studentClassFilter).value=classroom.id;
    studentClassFilter.value=detail?.classroom.id||'all';
    const className=detail?.classroom.name;
    const section=className?gradeFiveSectionFromName(className):null;
    rosterContextTitle.textContent=section||className||'Start with a classroom';
    rosterClassMark.textContent=classroomInitials(section||className||'Classroom');
    rosterClassGrade.textContent=section?'Grade 5':'Classroom';
    glanceClassStatus.textContent=detail?(detail.classroom.status==='active'?'Active':'Archived'):'';glanceClassStatus.dataset.status=detail?.classroom.status||'';
    rosterContextNote.textContent=detail?.classroom.status==='archived'?'Restore this classroom to open student reports.':'';
    rosterMetrics.hidden=!detail;rosterMetrics.replaceChildren();
    if(detail)for(const [value,label,icon]of [[detail.members.length,'Joined students','students'],[detail.assignments.filter(a=>a.status==='published'&&a.assignmentType!=='targeted-review').length,'Published activities','assignments'],[detail.assignments.filter(a=>a.status==='published'&&a.assignmentType==='targeted-review').length,'Published personal reviews','review']]){
        const item=node('div',null,rosterMetrics);
        item.dataset.glanceMetric=icon;
        const emblem=node('span',null,item,'glance-metric-icon');
        emblem.setAttribute('aria-hidden','true');
        addAccountIcon(emblem,icon==='review'?'M12 3 3 7v6c0 5 9 8 9 8s9-3 9-8V7l-9-4Zm-4 9 3 3 5-6':navigationIcons[icon]);
        node('strong',String(value),item);
        node('span',label,item,'glance-metric-label');
    }
}
function renderAllClassRoster() {
    ++allRosterRequest;allClassRoster.replaceChildren();
    const heading=node('header',null,allClassRoster,'progress-directory-heading');
    const headingCopy=node('div',null,heading);
    node('h2','Choose a classroom',headingCopy);
    const active=classes.filter(c=>c.status==='active');
    if(!active.length){
        const empty=node('div',null,allClassRoster,'progress-directory-empty');
        node('h3','No active classrooms',empty);
        node('p','Create or restore a classroom to view its student roster and learning reports.',empty,'teacher-note');
        button('Go to My Classes',empty,()=>tab('classes'));
        return;
    }
    node('p',`${active.length} active ${active.length===1?'classroom':'classrooms'}`,headingCopy,'teacher-note');
    if(active.length>1){
        const searchLabel=node('label','Find a classroom',heading,'progress-class-search');
        const search=node('input',null,searchLabel);search.type='search';search.placeholder='Search by classroom name';search.setAttribute('aria-controls','teacherAllClassRoster');
        const searchStatus=node('p',null,allClassRoster,'progress-class-search-status');searchStatus.setAttribute('role','status');
        search.addEventListener('input',()=>{
            const term=search.value.trim().toLocaleLowerCase();
            let count=0;
            for(const card of allClassRoster.querySelectorAll('.progress-class-choice')){card.hidden=!card.dataset.className.includes(term);if(!card.hidden)count++;}
            searchStatus.textContent=term?(count?count+' matching classroom'+(count===1?'':'s'):'No classrooms match. Try another name.'):'';
        });
    }
    for(const classroom of active){
        const section=gradeFiveSectionFromName(classroom.name);
        const title=section || classroom.name;
        const card=node('article',null,allClassRoster,'teacher-class-card progress-class-choice');
        card.dataset.className=classroom.name.toLocaleLowerCase();
        const open=node('a',null,card,'progress-class-link');
        const destination=new URL(teacherRoutes.students,location.href);
        destination.searchParams.set('class',classroom.id);
        open.href=destination.href;
        open.setAttribute('aria-label','View student list for '+classroom.name);
        const meta=node('div',null,open,'progress-class-meta');
        node('span',section?'Grade 5':'Classroom',meta,'progress-class-grade');
        node('span','Active',meta,'progress-class-status');
        const header=node('div',null,open,'progress-class-choice-heading');
        node('span',classroomInitials(title),header,'progress-class-emblem').setAttribute('aria-hidden','true');
        const identity=node('div',null,header,'progress-class-identity');
        if(section)node('span','Section',identity,'progress-class-section-label');
        node('h3',title,identity);
        node('span',null,header,'progress-class-arrow').setAttribute('aria-hidden','true');
        if(classroom.description?.trim())node('p',classroom.description,open,'progress-class-description');
        if(!hasPremiumTools())continue;
        const preview=node('details',null,card,'progress-roster-preview');node('summary','Preview student list',preview);
        const output=node('div',null,preview);output.setAttribute('aria-live','polite');
        const controls=node('div',null,preview,'teacher-actions');let page=0,members=null;
        const request=allRosterRequest;
        const load=()=>task(async()=>{
            const generation=epoch,current=()=>generation===epoch&&request===allRosterRequest&&card.isConnected;
            output.replaceChildren();node('p','Loading joined students...',output,'teacher-note');
            try{
                await checkReportAccess(true);
                if(!current())return;
                const data=await loadTeacherClassRoster(classroom.id);if(!current())return;
                members=data.members;page=Math.min(page,Math.max(0,Math.ceil(members.length/20)-1));
                const group=members.slice(page*20,(page+1)*20);
                const identities=group.length?await loadTeacherRosterNames(classroom.id,group.map(m=>m.userId),{includeAvatar:true}):[];if(!current())return;
                output.replaceChildren();
                if(!members.length)node('p','No students have joined this class yet.',output,'teacher-note');
                else node('p',`Students ${page*20+1}-${page*20+group.length} of ${members.length} in this class.`,output,'teacher-note');
                const portraits=[];
                for(const member of group){
                    const row=node('div',null,output,'teacher-dashboard-entry');
                    const identity=identities.find(item=>item.userId===member.userId);
                    const name=identity?.name||'Name unavailable · Account '+member.userId.slice(-8);
                    const identityWrap=node('div',null,row,'teacher-roster-identity');
                    const portrait=node('span',Array.from(identity?.name||'S')[0].toLocaleUpperCase(),identityWrap,'teacher-roster-avatar teacher-student-portrait');
                    portrait.setAttribute('aria-hidden','true');
                    portraits.push({userId:member.userId,element:portrait,avatarId:identity?.avatarId});
                    node('strong',name,identityWrap);
                    const link=node('a','View Learning Report',row,'teacher-class-link');
                    const url=new URL(teacherRoutes.students,location.href);url.searchParams.set('class',classroom.id);url.searchParams.set('student',member.userId);link.href=url.href;
                    link.setAttribute('aria-label','View learning report for '+name+' in '+classroom.name);
                }
                showTeacherStudentPortraits(classroom.id,portraits);
                controls.replaceChildren();button('Refresh Students',controls,load);
                if(page>0)button('Previous Students',controls,()=>{page--;load();});
                if((page+1)*20<members.length)button('Next Students',controls,()=>{page++;load();});
            }catch(error){if(current()){output.replaceChildren();node('p','Students could not load. Retry this class; other class views remain available.',output,'teacher-note');}throw error;}
        });
        button('Load Students',controls,load);
    }
}
const publicationWrites=new Map();
const publicationRefreshNeeded = new Set();
const formBaselines = new Map();
const classroomCreationAttempts = new Map();
let pendingClassroomChange=null;
const classroomRecovery=node('section',null,null,'teacher-change-recovery');classroomRecovery.id='teacherClassroomRecovery';classroomRecovery.hidden=true;classroomRecovery.setAttribute('aria-label','Classroom change recovery');const classroomRecoveryText=node('p','',classroomRecovery);classroomRecoveryText.setAttribute('role','status');$('teacherStatus').after(classroomRecovery);
button('Check classroom status', classroomRecovery, () => {
    if (!pendingClassroomChange || busy) return;
    const pending = pendingClassroomChange;
    const generation = epoch;
    let outcome = 'Current classroom state loaded.';
    task(async () => {
        await refresh(pending.classId);
        if (generation !== epoch) return;
        if (selected === pending.classId && detail) {
            const {name, description} = detail.classroom;
            const currentName = gradeFiveSectionFromName(name) ?? name;
            const editName = $('editClassName'), editDescription = $('editClassDescription');
            editName.value = currentName;
            editDescription.value = description || '';
            rememberEdits(['editClassForm']);
            if (pending.draft && detail.classroom.status === 'active' &&
                (pending.draft.name.trim() !== currentName || pending.draft.description.trim() !== editDescription.value)) {
                editName.value = pending.draft.name;
                editDescription.value = pending.draft.description;
                outcome = 'Current details loaded. Your unsaved edits are still in the form for you to review.';
            }
            if (classroomHome) updateClassroomDescriptionCount();
        } else outcome = 'This classroom is unavailable. Return to My Classes to choose a classroom.';
        pendingClassroomChange = null;
        classroomRecovery.hidden = true;
        applyArchiveState();
    }, () => outcome);
});
function runClassroomChange(work, success, preserveClassEdits = false) {
    if (pendingClassroomChange || busy) return;
    const classId = selected;
    const generation = epoch;
    const draft = preserveClassEdits ? {name:$('editClassName').value, description:$('editClassDescription').value} : null;
    let committed = false;
    const requestStatusCheck = (text, unconfirmedDraft = null) => {
        pendingClassroomChange = {classId, draft:unconfirmedDraft};
        classroomRecovery.hidden = false;
        classroomRecoveryText.textContent = text;
    };
    return task(async () => {
        try {
            await work();
            if (generation !== epoch) return;
            committed = true;
            if (preserveClassEdits) rememberEdits(['editClassForm']);
        } catch (error) {
            if (generation !== epoch) return;
            const code = workspaceErrorCode(error);
            if (code === 'class/details-changed') {
                requestStatusCheck('Classroom details changed in another session. Check the current details before saving again.', draft);
            } else if (code === 'class/membership-changed') {
                requestStatusCheck(error.message);
            } else if (!classroomPlanLimitMessage(error) && !['failed-precondition','permission-denied','unauthenticated','invalid-argument'].includes(code)) {
                requestStatusCheck('The change could not be confirmed. Check classroom status before making another change.', draft);
            }
            if (pendingClassroomChange) throw Error(classroomRecoveryText.textContent);
            throw error;
        }
        try {
            await refresh(classId);
        } catch {
            if (generation === epoch) requestStatusCheck('The change was saved, but the view could not refresh. Check classroom status to see the saved change.');
        }
    }, () => pendingClassroomChange && committed ? 'Change saved. Use Check classroom status to refresh the view.' : success);
}
const editForms = ['createClassForm', 'editClassForm', 'announcementForm', 'assignmentForm','teacherFeedbackForm','teacherSupportForm','assignmentFeedbackForm'];
const formSignature = form => JSON.stringify([...form.querySelectorAll('input, textarea, select')]
    .filter(input => (input.name || input.id) && !(classroomHome && input.name === 'recipientClassId'))
    .map(input => [input.name || input.id, input.value]));
function rememberEdits(ids = editForms) { for (const id of ids) if ($(id)) formBaselines.set(id, formSignature($(id))); for(const kind of ['announcement','assignment'])syncPublicationIndicators(kind); }
function hasUnsavedEdits() { return !!pendingClassroomChange || editForms.some(id => $(id) && formBaselines.has(id) && formSignature($(id)) !== formBaselines.get(id)) || !!document.querySelector('.teacher-help-request form[data-sending=true]') || [...document.querySelectorAll('.teacher-help-request textarea')].some(input=>!input.disabled&&input.value.trim()); }
async function allowDiscard() {
    if(pendingClassroomChange){message('Check classroom status before switching or making another change.',true);return false;}
    if(routeName==='settings'&&(avatarSaving||hasProfileDraft()||correctionSubmitting||hasNameCorrectionDraft())){
        if(avatarSaving||correctionSubmitting){message('Wait for your profile change to finish.',true);return false;}
        if(!(await appConfirm('Leave without saving your profile changes?')))return false;
    }
    if([...publicationWrites.values()].some(attempt=>attempt.uncertain)){message('Check save status before switching classrooms or refreshing. The previous save may already have reached the server.',true);return false;}
    if (!hasUnsavedEdits()) return true;
    const discard = (await appConfirm('You have unsaved class details, instructions or messages. Discard those edits and continue?'));
    if (!discard) message('Your unsaved edits are still here. Save or cancel editing before switching or refreshing.');
    return discard;
}
window.addEventListener('beforeunload', event => {
    if (hasUnsavedEdits()) { event.preventDefault(); event.returnValue = ''; }
});
function node(tag, text, parent, className) {
    const el = document.createElement(tag); if (text != null) el.textContent = text;
    if (className) el.className = className;
    parent?.append(el); return el;
}
function button(text, parent, callback, secondary = true) {
    const el = node('button', text, parent, secondary ? 'secondary' : ''); el.type = 'button'; el.addEventListener('click', callback); return el;
}
const statusActions=node('div',null,null,'teacher-status-actions');statusActions.id='teacherStatusActions';statusActions.hidden=true;$('teacherStatus').after(statusActions);
button('Reload Workspace',statusActions,async ()=>{if(busy||!(await allowDiscard()))return;reloadPage();});
function message(text, error = false, state = '') {
    const status=$('teacherStatus');status.textContent=text;status.dataset.error=String(error);
    status.dataset.state=state||(error?'error':text?'info':'idle');
    statusActions.hidden=!error;
}
function workspaceErrorCode(error) {
    return String(error?.code||'').replace(/^(?:firestore|functions)\//,'');
}
function classroomPlanLimitMessage(error) {
    if(workspaceErrorCode(error)!=='resource-exhausted')return '';
    const reason=error.details?.reason;
    const message=error.message;
    if(reason==='active-class-limit'||reason==='class-seat-limit')return message;
    // The workspace and the callable can be released independently.
    if(typeof message==='string'&&(/^(Your plan allows (?:1 active class|5 active classes)\. Archive a class to make room\.|This class has reached its limit of 50 students\. The request is still pending\.)$/.test(message)))return message;
    return '';
}
function operationError(error) {
    const code=workspaceErrorCode(error);
    const planLimit=classroomPlanLimitMessage(error);
    if(planLimit)return planLimit;
    if(code==='permission-denied')return 'Access was denied. Your account, class membership or server permissions may have changed. Refresh and try again.';
    if(['unavailable','deadline-exceeded','network-request-failed'].includes(code))return 'The service could not be reached. Your unsaved text is still here. Check your connection, then retry the action. No automatic retry was sent.';
    if(code==='resource-exhausted')return 'The service usage limit was reached. Your unsaved text is still here. Try again later. No automatic retry was sent.';
    if(code==='unauthenticated')return 'Your session could not be verified. Reload the workspace to check access again. Unsaved changes require confirmation before leaving.';
    return error?.message||'Unable to complete this action. Your unsaved text is still here. Retry when ready.';
}
function date(value) {
    try { return new Intl.DateTimeFormat('en-PH', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila'}).format(value.toDate()); }
    catch { return 'Date unavailable'; }
}
async function task(work, success = '') {
    if (busy) return;
    busy = true; const generation = epoch; $('teacher-main').setAttribute('aria-busy', 'true');
    $('teacherStatus').dataset.busy = 'true';
    applyArchiveState();
    if (refreshButton) refreshButton.disabled = true;
    const workspaceControls='#teacher-main :is(button,input,textarea,select):not(.account-settings-body *,.recognition-giver *)';
    document.querySelectorAll(workspaceControls).forEach(el => el.disabled = true);
    message('Working... Please wait.',false,'loading');
    try { await work(); if (generation === epoch){const text=typeof success==='function'?success():success;if(text)message(text,false,'success');else if($('teacherStatus').dataset.state==='loading')message('',false,'idle');} }
    catch (error) {
        if (generation === epoch) {
            message(operationError(error),true);for(const kind of ['announcement','assignment']){const form=$(kind+'Form');if(form?.closest('dialog')?.open){form.dataset.operationError=operationError(error);syncPublicationIndicators(kind);}}
        }
    } finally {
        if (generation === epoch) {
            busy = false; $('teacher-main').setAttribute('aria-busy', 'false');
            $('teacherStatus').dataset.busy = 'false';
            document.body.classList.remove('workspace-loading');
            $('teacherContentLoading').hidden = true;
            if (refreshButton) refreshButton.disabled = false;
            document.querySelectorAll(workspaceControls).forEach(el => el.disabled = false);
            if (lessonLibraryPage) lessonCatalog.querySelectorAll('[data-library-page-boundary]').forEach(control => { control.disabled = true; });
            applyArchiveState();syncPublicationIndicators('announcement');syncPublicationIndicators('assignment');
            statusActions.querySelectorAll('button').forEach(control=>control.disabled=false);
        }
    }
}
function shareableClassCode(classDetail) {
    const {classroom, invitation} = classDetail;
    return classroom.status === 'active' && classroom.currentJoinCode && invitation?.status === 'active' && invitation.expiresAt?.toMillis() > Date.now()
        ? classroom.currentJoinCode : '';
}
let classroomInvitationExpiryTimer;
function updateClassroomInvitation() {
    clearTimeout(classroomInvitationExpiryTimer);
    const code = shareableClassCode(detail);
    const invitation = $('activeClassTools').querySelector('.teacher-invitation');
    const rotate = $('rotateTeacherCode'), copy = $('copyTeacherCode'), revoke = $('revokeTeacherCode');
    invitation.dataset.codeState = code ? 'ready' : 'empty';
    rotate.textContent = code ? 'Replace invitation code' : 'Generate class code';
    copy.textContent = 'Copy code';
    copy.disabled = revoke.disabled = busy || !code;
    const sharing = invitation.querySelector('.invite-share-actions');
    const settings = invitation.querySelector('.invite-access-settings');
    if (classroomHome) {
        const expired = detail.invitation?.status === 'active' && detail.invitation.expiresAt?.toMillis?.() <= Date.now();
        if (code) {
            const remaining = detail.invitation.expiresAt.toMillis() - Date.now();
            classroomInvitationExpiryTimer = setTimeout(() => {
                if (!detail) return;
                const moveFocus = sharing?.contains(document.activeElement) || settings?.contains(document.activeElement);
                updateClassroomInvitation();
                if (moveFocus && !shareableClassCode(detail) && rotate.getClientRects().length) rotate.focus({preventScroll:true});
            }, Math.max(0, Math.min(remaining, 2147483647)));
        }
        $('classroomInvitationStatus').textContent = code ? 'Active' : expired ? 'Expired' : 'No active code';
        $('classroomInvitationSummary').textContent = code ? 'Join code ready to share' : expired ? 'Join code expired' : 'Generate a join code';
        $('classroomInvitationRequests').href = joinRequestsURL(detail.classroom.id);
        if ($('classroomInvitationFeedback').dataset.code !== code) {
            $('classroomInvitationFeedback').dataset.code = code;
            $('classroomInvitationFeedback').textContent = '';
        }
    }
    if (sharing && settings) {
        const destination = code ? settings.querySelector('.invite-access-actions') : sharing;
        if (rotate.parentElement !== destination) destination.prepend(rotate);
        rotate.classList.toggle('secondary', Boolean(code));
        copy.classList.remove('secondary');
        copy.hidden = settings.hidden = !code;
        if (!code) settings.open = false;
        const previousName = code && detail.invitation.className && detail.invitation.className !== detail.classroom.name;
        invitation.querySelector('.invite-introduction').textContent = classroomHome
            ? previousName ? 'This code shows the previous classroom name. Open Replace or revoke code to share the updated name.'
                : code ? 'Share this code with your students.' : 'Generate a code that students can use for 7 days.'
            : code ? 'Share this code with your students. Review their requests from Join Requests in the sidebar.'
                : 'Generate a code to let students request to join this class.';
    }
    $('teacherJoinCode').textContent = code || 'No active code';
    if (classroomHome) $('teacherJoinCode').hidden = !code;
    $('teacherCodeExpiry').textContent = code ? `Expires ${date(detail.invitation.expiresAt)} (Philippine time)` : '';
    $('teacherCodeExpiry').hidden = !code;
}
function updateClassroomDescriptionCount() {
    const description = $('editClassDescription');
    $('classroomSettingsDescriptionCount').textContent = `${description.value.length} / ${description.maxLength} characters`;
}
function applyArchiveState() {
    syncPublicationIndicators('announcement');syncPublicationIndicators('assignment');
    if (classroomHome) catalogChapter.disabled = busy || !catalogEra.value;
    const classroomWorkspace=classManagement.querySelector('.classroom-workspace');if(classroomWorkspace)classroomWorkspace.hidden=!detail;
    if (classroomHome && $('classroomHeroStats')) $('classroomHeroStats').hidden = !detail;
    document.querySelectorAll('[data-teacher-tab]').forEach(control => {
        control.setAttribute('aria-disabled', String(!workspaceReady || busy));
        control.tabIndex = !workspaceReady || busy ? -1 : 0;
    });
    const archived = detail?.classroom.status === 'archived';
    $('activeClassTools').hidden = !detail || archived;
    classSettings.hidden=!detail||archived;classSafety.hidden=!detail;
    $('archiveNote').hidden = !archived;
    $('assignmentForm').hidden = !workspaceReady;
    assignmentRecipient.disabled=busy||Boolean($('assignmentForm').dataset.recordId);syncAssignmentBoard();
    assignmentPurpose.disabled=busy||Boolean($('assignmentForm').dataset.recordId);reviewTopic.disabled=reflectionQuestion.disabled=busy||!!detail?.assignments.find(a=>a.id===$('assignmentForm').dataset.recordId)?.assignedAt;
    $('assignmentMission').disabled=busy||(Boolean($('assignmentForm').dataset.recordId)&&assignmentPurpose.value==='targeted-review');
    $('announcementForm').hidden = !workspaceReady;
    announcementRecipient.disabled=busy||Boolean($('announcementForm').dataset.recordId);announcementClassView.disabled=busy||!workspaceReady||!classes.length;syncAnnouncementTabs();
    $('archiveClass').textContent = classroomHome ? archived ? 'Restore classroom' : 'Archive classroom' : archived ? 'Restore Class' : 'Archive Class';
    if (classroomHome) {
        classroomSettingsPanel.dataset.lifecycle = archived ? 'archived' : 'active';
        $('classroomSettingsStatus').textContent = archived ? 'Archived' : 'Active';
        $('classroomSettingsStatusDescription').textContent = archived
            ? 'Restore this classroom to resume publishing and generate a new invitation code.'
            : 'Archive this classroom when you finish teaching it.';
        $('classroomArchiveEffects').hidden = archived;
    }
    let restoreHelp = $('archivePlanNote');
    if (!restoreHelp) {
        restoreHelp = node('p', 'Archive another class before restoring this one. Your plan has reached its active class limit.', classSafety, 'teacher-note');
        restoreHelp.id = 'archivePlanNote';
        if (classroomHome) $('archiveClass').closest('.teacher-actions').before(restoreHelp);
    }
    restoreHelp.hidden = !archived || !planLimitReached();
    if (classroomHome) $('archiveClass').setAttribute('aria-describedby', restoreHelp.hidden ? 'classroomSettingsStatusDescription' : restoreHelp.id);
    $('archiveClass').disabled = busy || !restoreHelp.hidden;
    if($('directoryCreateClassroom')){
        $('directoryCreateClassroom').disabled=busy;
        syncClassSlots();
    }
    $('archiveClass').closest('.teacher-actions').hidden = !detail;
    if (detail) updateClassroomInvitation();
    assignmentShortcut.hidden = !workspaceReady || !detail || archived || activeTab !== 'overview';
    if(pendingClassroomChange)document.querySelectorAll('#archiveClass,#rotateTeacherCode,#revokeTeacherCode,#editClassForm button,#announcementList button,#assignmentList button,#announcementForm button[type=submit],#assignmentForm button[type=submit]').forEach(control=>control.disabled=true);
}
function renderClassroomReturnLink(name) {
    $('teacherClassroomReturn')?.remove();
    if (!detail || !['assignments', 'announcements'].includes(name)) return;
    const classroom = detail.classroom;
    const link = node('a', 'Back to ' + classroom.name, null, 'classroom-back-link');
    link.id = 'teacherClassroomReturn';
    link.href = classroomURL(classroom.id);
    document.querySelector('.teacher-intro').before(link);
}
function followClassroomToolLink(event, link) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!busy && detail) openClassroomToolURL(link.href);
}
function openClassroomToolURL(href) {
    if (location.href === href) return;
    history.pushState(null, '', href);
    renderClassroomTool(true);
}
function renderClassroomTool(moveFocus = false) {
    if (!classroomHome) return;
    const previousView = document.body.dataset.classroomView;
    const view = detail ? classroomToolView() : 'overview';
    const classId = detail?.classroom.id;
    const supportsClass = detail?.classroom.status === 'active';
    const assignmentView = view === 'assignments';
    const announcementView = view === 'announcements';
    const supportView = view === 'support' && supportsClass;
    const overview = !assignmentView && !announcementView && !supportView;
    if (!assignmentView && assignmentDialog?.open) {
        assignmentDialog.close();
        syncPublicationIndicators('assignment');
    }
    if (!announcementView && announcementDialog?.open) {
        announcementDialog.close();
        syncPublicationIndicators('announcement');
    }
    if (!assignmentView) closeAssignmentProgress();

    classManagement.hidden = !overview;
    document.body.dataset.classroomView = overview ? 'overview' : view;
    classroomSupportHost.hidden = !supportView;
    $('teacher-assignments').hidden = !assignmentView;
    $('teacher-announcements').hidden = !announcementView;
    document.body.classList.toggle('assignment-board-page', assignmentView);
    document.body.classList.toggle('announcement-board-page', announcementView);
    if (classId) {
        const back = $('teacherClassroomBack');
        back.href = overview ? teacherRoutes.classes : classroomURL(classId);
        back.textContent = overview ? 'Back to My Classes' : 'Back to Classroom';
        $('teacherPageTitle').textContent = overview ? 'Classroom' : classroomToolLabels[view];
        const description = document.querySelector('.classroom-banner-copy > p');
        const classroomDescription = detail.classroom.description?.trim();
        description.textContent = classroomDescription || '';
        description.hidden = !classroomDescription;
        document.title = overview ? `${detail.classroom.name} | LakbayPanahon` : `${classroomToolLabels[view]} | ${detail.classroom.name}`;
    }
    if (assignmentView) {
        renderAssignmentRecipients();
        renderPublications('assignment');
        renderAssignmentPreview();
        void loadClassroomCatalog();
    }
    if (announcementView) {
        renderAnnouncementRecipients();
        renderPublications('announcement');
        renderAnnouncementPreview();
    }
    if (supportView) {
        const params = new URL(location.href).searchParams;
        const kind = params.get('followup');
        if (classroomSupportState?.classId !== classId) {
            classroomSupportHost.replaceChildren();
            classroomSupportState = {classId, panels: new Map()};
        }
        const panels = classroomSupportState.panels;
        let panel = panels.get(kind);
        const wasHidden = panel?.hidden || previousView !== 'support';
        const wasLoaded = Boolean(panel);
        if (!panel) {
            panel = renderClassroomStudentSupport(classroomSupportHost, detail, kind);
            panels.set(kind, panel);
            connectClassroomSupportInbox(panel, kind);
        }
        for (const [paneKind, pane] of panels) {
            pane.hidden = paneKind !== kind;
            pane.id = pane.hidden ? `classroomStudentSupport-${paneKind}` : 'classroomStudentSupport';
            pane.querySelector('.classroom-support-status').id = pane.hidden ? `teacherFollowupContextStatus-${paneKind}` : 'teacherFollowupContextStatus';
        }
        const feedbackId=params.get('feedbackRequest');
        if(kind==='help'&&feedbackId)panel.querySelector('.teacher-feedback-requests')?.dispatchEvent(
            new CustomEvent('feedback:target',{detail:feedbackId}));
        const requestId = params.get('request') || '';
        const inbox = panel.querySelector('[data-followup-kind]');
        if (requestId !== (panel.dataset.requestId || '')) {
            panel.dataset.requestId = requestId;
            panel.querySelectorAll('.teacher-followup-target').forEach(card => card.classList.remove('teacher-followup-target'));
            panel.querySelector('.classroom-support-status').textContent = '';
            inbox?.dispatchEvent(new CustomEvent('followups:target', {detail:{id:requestId}}));
        } else if (wasLoaded && moveFocus && wasHidden) {
            inbox?.dispatchEvent(new Event('followups:reopen'));
        }
    }
    if (moveFocus) {
        const previousTool = previousView === 'support' ? 'students' : previousView;
        const target = overview
            ? [...classOverview.querySelectorAll('[data-classroom-tool]')].find(control => control.dataset.classroomTool === previousTool) || classOverview.querySelector('h2')
            : document.querySelector(assignmentView ? '.assignment-board-heading h3' : announcementView ? '#teacher-announcements .teacher-library-card h3' : '#classroomStudentSupport h2');
        if (!target) return;
        if (target.matches('h2, h3')) target.tabIndex = -1;
        target.focus({preventScroll:true});
        if (overview || previousView === view) target.scrollIntoView({block:'nearest',behavior:'instant'});
        else window.scrollTo({top:0,behavior:'instant'});
    }
}
async function tab(name, parameters = {}) {
    if (!sectionNames.includes(name)) return;
    if (workspaceReady && name !== routeName) {
        (await navigateTeacherPage(name, parameters));
        return;
    }
    renderClassroomReturnLink(name);
    const changed = activeTab !== name;
    activeTab = name;
    assignmentShortcut.hidden = !workspaceReady || !detail || detail?.classroom.status === 'archived' || name !== 'overview';
    assignmentShortcut.textContent = detail ? 'Write Announcement' : classes.length ? 'Choose a Class' : 'Create Your First Class';
    closeTeacherMenu();
    const headings = {overview:['Teacher Dashboard', 'Your classes, student follow-ups, and teaching priorities in one place.'],classes:['My Classes', 'Open a class to welcome students and manage their learning.'],students:['Student Progress', 'Understand student learning, respond to questions, and guide the next step.'],announcements:['Class announcements', 'Write, review, and publish messages for a classroom.'],assignments:['Learning Activities', 'Plan a class goal or a personal review for a student.'],settings:['Account settings','Manage your sign-in and find the settings for your teaching space.']};
    document.querySelector('.teacher-intro h1').textContent = lessonLibraryPage?'Lesson Library':headings[name][0];
    document.querySelector('.teacher-intro p').textContent = lessonLibraryPage?'Find Philippine history lessons to preview and use in class.':headings[name][1];
    $('teacherPageTitle').textContent = {overview:'Teacher Dashboard',classes:'My Classes',students:'Student Progress',announcements:'Announcements',assignments:'Learning Activities',settings:'Account Settings'}[name];
    if(lessonLibraryPage){$('teacherPageTitle').textContent='Lesson Library';document.title='Lesson Library | LakbayPanahon';}
    syncMyPlanView();
    $('teacherClassSummary').hidden = !detail || name !== 'overview';
    document.querySelector('.teacher-intro').classList.add('teacher-intro-compact');
    if (name === 'classes') classPicker.open = true;
    else classPicker.open = false;
    classPicker.hidden=name==='settings'||name==='overview'&&!detail;
    $('teacherWelcome').hidden = !!detail || name !== 'overview';
    if (!detail && name === 'overview' && workspaceReady) renderEmptyDashboard();
    $('teacherClassDetail').hidden = !detail && name === 'overview';
    $('selectedClassTitle').hidden = true;
    $('classState').hidden = true;
    classManagementTitle.hidden = true;
        if(name==='classes'&&classListLoaded){const heading=$('teacherClassPickerLabel');heading.replaceChildren();const copy=node('span',null,heading,'class-collection-heading-copy');node('strong','Your classes',copy);node('span',classes.filter(c=>c.status==='active').length+' active',heading,'class-collection-count');}
    for (const {empty, content} of emptySections.values()) {
        empty.hidden = !!detail; content.hidden = !detail;
    }
    if(name==='classes'){
        if (classroomManagementGroup) {
            classroomManagementGroup.hidden = !detail;
            classroomSettingsPanel.hidden = !detail;
            classManagement.append(classroomManagementGroup);
        } else if(classroomSettingsPanel){classroomSettingsPanel.hidden=!detail;classManagement.append(classManagement.querySelector('.classroom-workspace'),$('activeClassTools'),classroomSettingsPanel);}
        classPicker.hidden=classroomDetailPage;
        const backId='teacherClassroomBack';let back=$(backId);
        if (classroomDetailPage && !joinRequestsInbox) {
            const intro = document.querySelector('.teacher-intro');
            if (!back) {
                back = node('a', 'Back to My Classes', null, 'classroom-back-link');
                back.id = backId;
                back.href = teacherRoutes.classes;
                if (classroomHome) back.addEventListener('click', event => {
                    if (new URL(back.href).pathname === location.pathname) followClassroomToolLink(event, back);
                });
                intro.before(back);
            }
            if (!classroomHome || !detail) {
                back.href = teacherRoutes.classes;
                back.textContent = 'Back to My Classes';
                $('teacherPageTitle').textContent = 'Classroom';
            }
            intro.querySelector('h1').textContent = detail?.classroom.name || 'Classroom';
            const description = intro.querySelector('p');
            description.textContent = detail ? detail.classroom.description || '' : classListLoaded ?
                'This classroom is unavailable. Return to My Classes and choose a classroom you own.' : 'Loading classroom details…';
            description.hidden = !description.textContent;
        }
    }
    if (joinRequestsPage && detail) {
        const back = $('teacherClassroomBack');
        back.href = classroomURL(detail.classroom.id);
        back.textContent = 'Back to Classroom';
        document.title = 'Join Requests | LakbayPanahon';
        document.querySelector('.teacher-intro h1').textContent = 'Join Requests';
        const description = document.querySelector('.teacher-intro p');
        description.hidden = false;
        description.textContent = 'Review who wants to join ' + detail.classroom.name + '.';
        $('teacherPageTitle').textContent = 'Join Requests';
    }
    renderStudentClassFilter();
    allClassRoster.hidden=name!=='students'||!!detail;studentListPanel.hidden=name!=='students'||!detail;
    updateSnapshotVisibility();
    if(name==='students'&&!detail){emptySections.get('students').empty.hidden=true;renderAllClassRoster();}
    if(name==='students')classPicker.hidden=true;
    if(name==='assignments'){
        classPicker.hidden=true;
        emptySections.get('assignments').empty.hidden=true;
        emptySections.get('assignments').content.hidden=false;$('assignmentForm').hidden=!workspaceReady;
        renderAssignmentRecipients();renderAssignmentPreview();
        if(!detail&&!lessonLibraryPage){$('assignmentList').replaceChildren();$('assignmentSummary').textContent='Choose a classroom to see its saved activities. You can start a plan now and choose its classroom later.';}
        if(!lessonLibraryPage||(workspaceReady&&classListLoaded))renderLessonCatalog(!catalogInitialized);
        if(!lessonLibraryPage)lessonCatalog.open=false;
    }
    if(name==='announcements'){
        classPicker.hidden=true;
        emptySections.get('announcements').empty.hidden=true;emptySections.get('announcements').content.hidden=false;
        $('announcementForm').hidden=!workspaceReady;
        renderAnnouncementRecipients();renderAnnouncementPreview();
        if(!detail){
            $('announcementList').replaceChildren();
            $('announcementSummary').textContent='Students see published posts in My Class → Announcements.';
            if(classes.length)renderAnnouncementEmpty('Choose a classroom','Its published announcements and drafts will appear here.');
            else renderAnnouncementEmpty('No classrooms yet','Create a classroom in My Classes before writing an announcement.');
        }
    }
    for (const section of sectionNames) {
        $('teacher-' + section).hidden = joinRequestsInbox || section !== name || (!detail && section === 'overview');
        const control = sidebarTab(section);
        if(!control)continue;
        control.href = teacherRouteURL(section);
        const selectedTab = !joinRequestsInbox && section === name && (section !== 'settings' || planPanel.hidden);
        const parentTab=section==='classes'&&!lessonLibraryPage&&['announcements','assignments'].includes(name);
        control.setAttribute('aria-pressed', String(selectedTab||parentTab));
        if (selectedTab) control.setAttribute('aria-current', 'page');
        else if(parentTab)control.setAttribute('aria-current','location');
        else control.removeAttribute('aria-current');
    }
    if(lessonLibraryPage){lessonLibraryLink.setAttribute('aria-current','page');lessonLibraryLink.setAttribute('aria-pressed','true');}
    if (joinRequestsInbox) {
        joinRequestsLink.setAttribute('aria-current', 'page');
        joinRequestsLink.setAttribute('aria-pressed', 'true');
        document.title = 'Join Requests | LakbayPanahon';
        $('teacherPageTitle').textContent = 'Join Requests';
        document.querySelector('.teacher-intro h1').textContent = 'Join Requests';
        document.querySelector('.teacher-intro p').textContent = 'Add students to the class shown on their request.';
    }
    if (name === 'classes') {
        if(classPicker.parentElement !== $('teacher-classes')) $('teacher-classes').prepend(classPicker);
    } else document.querySelector('.teacher-layout').before(classPicker);
    if (classroomHome && name === 'classes') renderClassroomTool();
    $('teacherAllClassesLink')?.remove();
    if(name==='overview'&&detail){const back=node('a','All Classes',null,'teacher-class-link');back.id='teacherAllClassesLink';back.href=teacherRoutes.overview;document.querySelector('.teacher-intro').after(back);}
    sectionAnimation?.cancel(); sectionAnimation = null;
    if (changed && workspaceReady && !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.body.classList.contains('lakbay-reduce-motion')) {
        const target = !detail && name === 'overview' ? $('teacherWelcome') : $('teacher-' + name);
        sectionAnimation = target.animate([{opacity:0, transform:'translateX(12px)'},{opacity:1, transform:'translateX(0)'}], {duration:240, easing:'cubic-bezier(.22,.8,.24,1)'});
    }
}
function renderEmptyDashboard() {
    const root = $('teacherWelcome'); root.replaceChildren();
    root.classList.add('teacher-empty-dashboard');
    const heading = node('h2', 'Your classroom overview', root); heading.id = 'teacherWelcomeTitle';
    const empty = classListLoaded && !classes.length;
    if(classListLoaded){renderAllClassesDashboard(root);return;}
    node('p', empty ? 'Your dashboard is ready. Create your first class to invite students and start seeing their learning activity.' : 'Choose a class to view its students, learning activity and support signals.', root, 'teacher-note');
    const summary = node('div', null, root, 'teacher-summary');
    for (const [label, value, note] of [['Joined students',empty ? '0' : '—','Students appear after joining your class'],['Published missions',empty ? '0' : '—','Assign existing history lessons'],['Quiz average','—','Available after students submit quizzes'],['Quiz activity · 7 days','—','Available after dated quiz submissions']]) {
        const card = node('div', null, summary); node('strong',value,card); node('span',label,card); node('small',note,card);
    }
    const feed = node('div', null, root, 'teacher-dashboard-feed');
    const activity = node('section',null,feed,'teacher-dashboard-card teacher-activity');
    node('h3','Recent learning activity',activity);
    node('p',empty ? 'No classroom activity yet.' : 'Select a class to load recent activity.',activity);
    node('p','Saved quiz submissions and mission completions will appear here when students begin learning.',activity,'teacher-note');
    button(empty ? 'Create Your First Class' : 'Choose a Class',activity,async ()=>(await tab('classes')),false);
    const support = node('section',null,feed,'teacher-dashboard-card teacher-checkins');
    node('h3','Needs attention',support);
    node('p',empty ? 'No student results to review yet.' : 'Student results have not been loaded for a class.',support);
    node('p','After students join, this panel will help you find topics to discuss and open their learning reports.',support,'teacher-note');
}
let overviewPage=0,overviewRequest=0;
const overviewClassGroupSize = 6;
function renderAllClassesDashboard(root) {
    root.replaceChildren();root.classList.add('teacher-overview-home');
    const generation=epoch,request=++overviewRequest,current=()=>generation===epoch&&request===overviewRequest&&root.isConnected&&!detail;
    const active=classes.filter(c=>c.status==='active');
    root.classList.toggle('dashboard-workspace', active.length > 0);
    const groupCount=Math.ceil(active.length/overviewClassGroupSize);
    overviewPage=Math.min(overviewPage,Math.max(0,groupCount-1));
    const groupStart=overviewPage*overviewClassGroupSize;
    const visible=active.slice(groupStart,groupStart+overviewClassGroupSize);
    const route=(name,classId,parameters={})=>{if(classId&&parameters.followup)return classroomSupportURL(classId,parameters.followup,parameters.request);const url=new URL(teacherRoutes[name],location.href);if(classId)url.searchParams.set('class',classId);for(const [key,value] of Object.entries(parameters))if(value)url.searchParams.set(key,value);return url.href;};
    const action=(parent,label,name,classId,primary=false,parameters={})=>{const link=node('a',label,parent,primary?'overview-button is-primary':'overview-button');link.href=route(name,classId,parameters);return link;};
    const hero=node('header',null,root,'overview-hero');
    const greeting=node('div',null,hero,'workspace-hero-copy');
    const today=new Intl.DateTimeFormat('en-PH',{weekday:'long',month:'long',day:'numeric',timeZone:'Asia/Manila'}).format(new Date());
    const heroMeta=node('div',null,greeting,'workspace-hero-meta');
    const dateLabel=node('span',today,heroMeta,'workspace-hero-date');
    addAccountIcon(dateLabel,'M7 3v4m10-4v4M4 10h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z');
    const teacherName=accountNameBaseline;
    const title=node('h1',null,greeting);
    title.id='teacherWelcomeTitle';
    if(teacherName){
        node('span','Welcome, ',title,'workspace-hero-salutation');
        node('span',teacherName,title,'workspace-hero-name');
    }else title.textContent='Teacher dashboard';
    if (!active.length) node('p','Create a class, share its code with your students, and approve their requests to join.',greeting);
    const heroActions=node('div',null,greeting,'overview-actions workspace-hero-actions');
    const openLibrary=primary=>{
        const link=action(heroActions,'Browse Lesson Library','assignments',null,primary,{view:'library'});
        addAccountIcon(link,navigationIcons.assignments);
        return link;
    };
    if (!active.length) {
        action(heroActions,classes.length?'Go to My Classes':'Create your first class','classes',null,true);
        openLibrary(false);
        if (classes.length) node('p','You have no active classes. Open My Classes to restore an archived class or create a new one.',root,'overview-dashboard-empty');
        return;
    }
    openLibrary(true);
    const metrics=node('div',null,root,'overview-metrics');metrics.setAttribute('aria-label','Teaching overview summary');
    const iconPaths={classes:'M3 21h18M5 21V9l7-6 7 6v12M9 21v-6h6v6M9 10h6',students:navigationIcons.students,goals:'M5 21V3m0 1h14l-3 4 3 4H5',responses:'M21 11a8 8 0 0 1-8 8H7l-4 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v4ZM8 8h8M8 12h5'};
    const metric=(label,note,icon)=>{
        const card=node('article',null,metrics,'overview-metric');
        card.dataset.metric=icon;
        const header=node('div',null,card,'overview-metric-heading');
        const emblem=node('span',null,header,'overview-metric-icon');
        addAccountIcon(emblem,iconPaths[icon]);
        node('span',label,header,'overview-metric-label');
        const value=node('strong','—',card);
        node('small',note,card);
        return value;
    };
    metric('Active classes','All your classes','classes').textContent=String(active.length);
    const students=metric('Students','Across the classes in view','students'),goals=metric('Published activities','Class goals and personal reviews','goals');
    const scope=node('p','Loading class totals…',root,'overview-scope');scope.setAttribute('role','status');
    const recap=node('section',null,root,'teacher-week-recap');
    recap.setAttribute('aria-labelledby','teacherWeekRecapTitle');
    node('h2','Weekly teaching recap',recap).id='teacherWeekRecapTitle';
    const recapStatus=node('p','Checking the last seven days for the classrooms in view.',recap,'teacher-note');
    recapStatus.setAttribute('role','status');
    const recapCards=node('div',null,recap,'teacher-recap-grid');
    const columns=node('div',null,root,'overview-columns');
    const attention=node('section',null,columns,'overview-panel overview-attention');
    const attentionHeading=node('div',null,attention,'overview-panel-heading');
    const attentionTitle=node('h2','Needs your attention',attentionHeading);
    attentionTitle.id='overviewAttentionHeading';
    attentionTitle.tabIndex=-1;
    attention.setAttribute('aria-labelledby','overviewAttentionHeading');
    const admission=node('div',null,attention,'dashboard-join-summary');
    const admissionIcon=node('span',null,admission,'dashboard-join-icon');
    addAccountIcon(admissionIcon,navigationIcons.students);
    const admissionCopy=node('div',null,admission,'dashboard-join-copy');
    node('h3','Join requests',admissionCopy);
    const joinStatus = node('p','Checking for requests…',admissionCopy);
    joinStatus.id = 'dashboardJoinStatus';
    joinStatus.setAttribute('role', 'status');
    const reviewLink=node('a','Review requests',admission,'overview-button');
    reviewLink.href=joinRequestsURL();
    updateJoinBadge();
    const responseHeading=node('div',null,attention,'overview-panel-heading dashboard-response-heading');
    const responseTitle=node('h3',null,responseHeading,'dashboard-response-title');
    addAccountIcon(responseTitle,iconPaths.responses);
    node('span','Student follow-ups',responseTitle);
    const attentionCount=node('span','Checking',responseHeading,'overview-count-pill');
    attentionCount.setAttribute('role','status');
    const attentionScope=node('div',null,attention,'attention-class-scope');
    attentionScope.hidden=groupCount<2;
    const scopeText=groupCount>1
        ? 'Classes '+(groupStart+1)+'–'+(groupStart+visible.length)+' of '+active.length+' active'
        : visible.length+' active '+(visible.length===1?'class':'classes')+' in view';
    const attentionScopeLabel=node('p',scopeText,attentionScope,'attention-scope-label');
    attentionScopeLabel.id='overviewAttentionScope';
    attentionScopeLabel.tabIndex=-1;
    if(groupCount>1){
        const groupNav=node('nav',null,attentionScope,'attention-group-navigation');
        groupNav.setAttribute('aria-label','Dashboard class groups');
        const showGroup=offset=>{
            overviewPage+=offset;
            renderAllClassesDashboard(root);
            $('overviewAttentionScope').focus();
        };
        if(overviewPage>0)button('Previous classes',groupNav,()=>showGroup(-1));
        if(overviewPage+1<groupCount)button('Next classes',groupNav,()=>showGroup(1));
    }
    const attentionFilters=node('div',null,attention,'attention-filters');
    attentionFilters.hidden=!visible.length;
    attentionFilters.setAttribute('role','group');
    attentionFilters.setAttribute('aria-label','Filter student follow-ups');
    let attentionItems=[],attentionResults=new Map(),attentionFilter='all',attentionLoaded=false,attentionPage=0;
    const attentionButtons=[];
    const attentionClassLabel=node('label','Classroom',attentionFilters,'attention-class-filter');
    attentionClassLabel.hidden=visible.length<2;
    const attentionClassSelect=node('select',null,attentionClassLabel);
    node('option','All classrooms in view',attentionClassSelect).value='';
    for(const classroom of visible)node('option',classroom.name,attentionClassSelect).value=classroom.id;
    const inboxLinks=node('details',null,attention,'attention-full-inboxes');
    inboxLinks.hidden=!visible.length;
    node('summary','Open a class inbox',inboxLinks);
    node('p','See more questions and explanations in each classroom.',inboxLinks,'teacher-note');
    const inboxRows=new Map();
    for(const classroom of visible){
        const row=node('div',null,inboxLinks,'attention-class-inbox');
        inboxRows.set(classroom.id,row);
        node('strong',classroom.name,row);
        for(const [label,followup] of [['Questions','help'],['Explanations','explanation']]){
            const link=action(row,label,'students',classroom.id,false,{followup});
            link.setAttribute('aria-label',label+' for '+classroom.name);
        }
    }
    attentionClassSelect.addEventListener('change',()=>{
        const classId=attentionClassSelect.value;
        for(const [id,row] of inboxRows)row.hidden=!!classId&&id!==classId;
        if(classId)inboxLinks.open=true;
        attentionPage=0;
        renderAttention();
    });
    const attentionStatus=node('p','',attention,'attention-status');attentionStatus.setAttribute('role','status');
    const attentionList=node('div',null,attention,'overview-attention-list');
    const attentionPaging=node('div',null,attention,'attention-paging');
    attention.append(inboxLinks);
    const requestTime=item=>item.row.understanding==='needs-help'?(item.row.understandingAt||item.row.updatedAt):(item.row.submittedAt||item.row.updatedAt);
    const renderAttention=()=>{
        if(!attentionLoaded)return;
        attentionList.replaceChildren();attentionPaging.replaceChildren();
        const classId=attentionClassSelect.value;
        const matching=attentionItems.filter(item=>!classId||item.classroom.id===classId).filter(item=>attentionFilter==='all'||(attentionFilter==='explanations'?!!item.row.reviewId:!item.row.reviewId));
        const coverage=classId?[attentionResults.get(classId)]:[...attentionResults.values()];
        const unavailable=coverage.some(result=>result?.unavailable);
        const limited=coverage.some(result=>result?.limited);
        for(const item of attentionButtons){item.control.disabled=false;item.control.setAttribute('aria-pressed',String(item.value===attentionFilter));}
        attentionPage=Math.min(attentionPage,Math.max(0,Math.ceil(matching.length/4)-1));
        attentionFilters.hidden=!attentionItems.length;
        const resultMessage=matching.length>4
            ? 'Showing '+(attentionPage*4+1)+'–'+Math.min((attentionPage+1)*4,matching.length)+' of '+matching.length+' follow-ups.'
            : '';
        const coverageMessage=unavailable
            ? 'Some records could not load. Open a class inbox or refresh the dashboard.'
            : limited?'The dashboard reached its 100-record limit for at least one list. Open a class inbox to check for more.':'';
        attentionStatus.textContent=[resultMessage,coverageMessage].filter(Boolean).join(' ');
        if(!matching.length&&!unavailable){
            const empty=node('div',null,attentionList,'dashboard-followup-empty');
            empty.setAttribute('role','status');
            const icon=node('span',null,empty,'dashboard-followup-empty-icon');
            addAccountIcon(icon,limited?'M12 8v4m0 4h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z':'m5 12 4 4L19 6');
            const copy=node('div',null,empty);
            node('strong',limited?'No follow-ups in the results shown':classId||attentionFilter!=='all'?'No matching follow-ups':'You’re caught up',copy);
            if(!limited)node('p','No '+(attentionFilter==='all'?'student follow-ups':attentionFilter)+' waiting for a reply.',copy);
        }
        for(const item of matching.slice(attentionPage*4,(attentionPage+1)*4)){
            const record=attentionResults.get(item.classroom.id)?.collections,roster=record?.classmates.rows||[],name=roster.find(person=>person.id===item.row.userId)?.displayName||'Student account '+item.row.userId.slice(-8),explanation=!!item.row.reviewId;
            const row=node('article',null,attentionList,'overview-followup attention-card');row.dataset.followupType=explanation?'explanation':'question';const header=node('div',null,row,'attention-student');node('span',name.slice(0,1).toLocaleUpperCase(),header,'attention-avatar').setAttribute('aria-hidden','true');const identity=node('div',null,header);node('strong',name,identity);node('span',item.classroom.name,identity,'overview-row-context');
            node('span',item.kind,row,'overview-followup-kind');const assignmentId=item.row.reviewId||item.row.assignmentId,assignment=[...(record?.classAssignments.rows||[]),...(record?.classReviewAssignments.rows||[])].find(entry=>entry.id===assignmentId);if(assignment)node('h4',assignment.title,row,'attention-lesson');
            const message=explanation?item.row.body:item.row.message;node('p',message?(message.length>170?message.slice(0,167)+'…':message):'This student asked for help with a learning activity.',row,'attention-preview');
            const footer=node('div',null,row,'attention-card-footer'),timestamp=requestTime(item);if(Number.isFinite(timestamp?.toMillis?.())){const time=node('time',date(timestamp),footer);time.dateTime=timestamp.toDate().toISOString();time.title='Saved request time (Philippine time)';}
            action(footer,explanation?'Review explanation':item.row.understanding==='needs-help'?'Give another explanation':'Reply to question','students',item.classroom.id,false,{followup:explanation?'explanation':'help',request:item.row.id}).classList.add('attention-action');
            const evidence=action(footer,'View learning evidence','students',item.classroom.id,false,{student:item.row.userId,fromRequest:item.row.id,fromKind:explanation?'explanation':'help'});evidence.classList.add('attention-evidence');
        }
        if(matching.length>4){const previous=button('Previous requests',attentionPaging,()=>{attentionPage--;renderAttention();});previous.disabled=attentionPage===0;node('span','Page '+(attentionPage+1)+' of '+Math.ceil(matching.length/4),attentionPaging);const next=button('Next requests',attentionPaging,()=>{attentionPage++;renderAttention();});next.disabled=(attentionPage+1)*4>=matching.length;}
    };
    for(const [value,label] of [['all','All follow-ups'],['questions','Questions'],['explanations','Explanations']]){const control=button(label,attentionFilters,()=>{attentionFilter=value;attentionPage=0;renderAttention();});control.disabled=true;control.setAttribute('aria-pressed',String(value==='all'));attentionButtons.push({value,control});}
    const activity=node('section',null,root,'overview-panel overview-activity');
    const activityHeader=node('header',null,activity,'dashboard-activity-header');
    const pulseHeading=node('div',null,activityHeader,'pulse-heading');
    node('h2','Recent classroom activity',pulseHeading).id='dashboardActivityHeading';
    activity.setAttribute('aria-labelledby','dashboardActivityHeading');
    const pulseCount=node('span','Loading',pulseHeading,'pulse-count');
    const pulseToolbar=node('div',null,activityHeader,'pulse-filters');pulseToolbar.setAttribute('role','group');pulseToolbar.setAttribute('aria-label','Filter classroom activity');
    let pulseEvents=[],pulseFilter='all',pulseLoaded=false,pulsePartial=false;const pulseButtons=[];
    const activityList=node('ol',null,activity,'overview-event-list pulse-timeline');
    const empty=node('div',null,activity,'dashboard-activity-empty');
    empty.hidden=true;
    empty.setAttribute('role','status');
    const emptyIcon=node('span',null,empty,'pulse-icon');
    addAccountIcon(emptyIcon,navigationIcons.assignments);
    const emptyCopy=node('div',null,empty,'dashboard-activity-empty-copy');
    const emptyTitle=node('strong',null,emptyCopy);
    const emptyMessage=node('p',null,emptyCopy);
    const pulseStatus=node('p','',activity,'pulse-status');pulseStatus.setAttribute('role','status');
    const dayKey=value=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Manila'}).format(value);
    const renderPulse=()=>{
        if(!pulseLoaded)return;activityList.replaceChildren();const matching=pulseEvents.filter(event=>pulseFilter==='all'||(pulseFilter==='students'?event.label.startsWith('Student '):!event.label.startsWith('Student '))),shown=matching.slice(0,5);pulseCount.textContent=shown.length+' recent';
        for(const item of pulseButtons){item.button.disabled=false;item.button.setAttribute('aria-pressed',String(item.value===pulseFilter));}
        pulseStatus.textContent=[
            matching.length>shown.length?'Showing the latest '+shown.length+' of '+matching.length+' updates.':'',
            pulsePartial?'Some activity could not load. Refresh the dashboard to try again.':''
        ].filter(Boolean).join(' ');
        pulseCount.hidden=!shown.length;
        activityList.hidden=!shown.length;
        if(!shown.length){
            emptyTitle.textContent=pulsePartial?'No updates in the results shown':pulseFilter==='all'?'No classroom activity yet':pulseFilter==='students'?'No recent student check-ins':'No recent teaching updates';
            emptyMessage.textContent=pulsePartial?'':pulseFilter==='students'?'Student questions and explanations will appear here.':pulseFilter==='teaching'?'Published activities and announcements will appear here.':'Class updates and student check-ins will appear here.';
            emptyMessage.hidden=!emptyMessage.textContent;
            empty.hidden=false;
            return;
        }
        empty.hidden=true;
        let previousDay='';for(const event of shown){const dateValue=event.at.toDate(),key=dayKey(dateValue);if(key!==previousDay){previousDay=key;const heading=node('li',key===dayKey(new Date())?'Today':new Intl.DateTimeFormat('en-PH',{month:'long',day:'numeric',year:'numeric',timeZone:'Asia/Manila'}).format(dateValue),activityList,'pulse-day');heading.setAttribute('role','presentation');}
            const row=node('li',null,activityList,'pulse-event');const studentEvent=event.label.startsWith('Student ');row.dataset.kind=studentEvent?'student':event.route==='announcements'?'announcement':'teaching';
            const icon=node('span',null,row,'pulse-icon');
            addAccountIcon(icon,studentEvent?iconPaths.responses:event.route==='announcements'?navigationIcons.announcements:iconPaths.goals);
            const copy=node('div',null,row,'pulse-event-copy');
            const meta=node('div',null,copy,'dashboard-activity-meta');
            node('span',event.label,meta,'dashboard-activity-kind');
            const time=node('time',new Intl.DateTimeFormat('en-PH',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Manila'}).format(dateValue),meta);
            time.dateTime=dateValue.toISOString();
            time.title=date(event.at)+' (Philippine time)';
            node('strong',event.title,copy);
            const footer=node('div',null,copy,'dashboard-activity-footer');
            node('span',event.classroom.name,footer,'pulse-class-label');
            const linkLabel=event.route==='students'?'Open follow-ups':event.route==='announcements'?'Open announcements':'Open activity';
            const link=action(footer,linkLabel,event.route,event.classroom.id,false,event.assignmentId?{assignment:event.assignmentId}:{});
            link.classList.add('pulse-event-link');
            link.setAttribute('aria-label',linkLabel+' for '+event.classroom.name+' — '+event.title);
        }
    };
    for(const [value,label] of [['all','All activity'],['students','Student check-ins'],['teaching','Teaching updates']]){const control=button(label,pulseToolbar,()=>{pulseFilter=value;renderPulse();});control.setAttribute('aria-pressed',String(value==='all'));control.disabled=true;pulseButtons.push({value,button:control});}
    root.append(recap);
    const classesPanel=node('section',null,columns,'overview-panel overview-classrooms');
    const classHeading=node('div',null,classesPanel,'overview-section-heading');
    node('h2','Your classrooms',classHeading).id='dashboardClassroomsHeading';
    classesPanel.setAttribute('aria-labelledby','dashboardClassroomsHeading');
    const manageClasses=action(classHeading,'Manage classes','classes');
    manageClasses.classList.add('dashboard-manage-classes');
    const cards=node('div',null,classesPanel,'overview-class-grid');cards.id='teacherAllClassCards';const classOutputs=new Map();
    for(const classroom of visible){
        const card=node('article',null,cards,'overview-class-card');card.dataset.classId=classroom.id;
        const header=node('header',null,card,'room-card-heading');
        const emblem=node('span',null,header,'overview-class-emblem');
        addAccountIcon(emblem,iconPaths.classes);
        const identity=node('div',null,header,'room-card-identity');
        const section=gradeFiveSectionFromName(classroom.name);
        if(section)node('span','Grade 5',identity,'dashboard-class-grade');
        node('h3',section||classroom.name,identity);
        const stats=node('div',null,card,'room-stat-grid'),values={};for(const [key,label] of [['students','Students'],['goals','Class goals'],['reviews','Personal reviews']]){const stat=node('div',null,stats);stat.dataset.roomStat=key;values[key]=node('strong','—',stat);node('span',label,stat);}
        const footer=node('div',null,card,'dashboard-class-footer');
        const result=node('p','Loading classroom summary…',footer,'overview-class-summary');
        const open=node('a','Open class',footer,'overview-button dashboard-open-class');
        open.href=classroomURL(classroom.id);open.setAttribute('aria-label','Open '+classroom.name);
        classOutputs.set(classroom.id,{card,result,values});
    }
    node('p','Checking student follow-ups…',attentionList,'overview-empty');node('li','Loading recent classroom updates…',activityList,'overview-empty');
    const load=async()=>{
      try{const results=await loadTeacherDashboard(visible.map(c=>c.id));if(!current())return;
        const userIds=new Set(),requests=[],events=[];let goalCount=0,reviewCount=0,partial=false,limited=false,memberLimited=false;
        const now=Date.now(),weekStart=now-7*24*60*60*1000;
        const withinWeek=stamp=>{const time=stamp?.toMillis?.();return Number.isFinite(time)&&time>=weekStart&&time<=now;};
        const weeklyGoals=[],weeklyExplanations=[];
        for(const result of results){const classroom=visible.find(c=>c.id===result.classId),output=classOutputs.get(result.classId);if(result.unavailable){partial=true;output.result.textContent='Class summary unavailable. Open the class or refresh to retry.';continue;}
          const collections=result.collections;for(const record of Object.values(collections)){partial||=!!record.unavailable;limited||=!!record.limited;}
          const members=collections.classMembers.rows,memberIds=new Set(members.map(m=>m.userId));memberLimited||=!!collections.classMembers.limited;members.forEach(m=>userIds.add(m.userId));
          const shared=collections.classAssignments.rows.filter(a=>a.status==='published'),reviews=collections.classReviewAssignments.rows.filter(a=>a.status==='published');goalCount+=shared.length;reviewCount+=reviews.length;
          for(const goal of collections.classAssignments.rows)if(['published','closed'].includes(goal.status)&&withinWeek(goal.updatedAt))weeklyGoals.push({classroom,goal});
          if(!collections.classMembers.unavailable)for(const reflection of collections.classReviewReflections.rows)if(memberIds.has(reflection.userId)&&withinWeek(reflection.submittedAt))weeklyExplanations.push({classroom,reflection});
          output.values.students.textContent=collections.classMembers.unavailable?'—':String(members.length)+(collections.classMembers.limited?'+':'');output.values.goals.textContent=collections.classAssignments.unavailable?'—':String(shared.length)+(collections.classAssignments.limited?'+':'');output.values.reviews.textContent=collections.classReviewAssignments.unavailable?'—':String(reviews.length)+(collections.classReviewAssignments.limited?'+':'');
          const classPending=collections.classHelpRequests.rows.filter(row=>memberIds.has(row.userId)&&(row.status==='open'||row.understanding==='needs-help')).length+collections.classReviewReflections.rows.filter(row=>memberIds.has(row.userId)&&!row.response).length;
          const classIncomplete=collections.classMembers.unavailable||collections.classHelpRequests.unavailable||collections.classReviewReflections.unavailable;
          output.result.textContent=classIncomplete?'Follow-up status unavailable.':classPending?classPending+' follow-up'+(classPending===1?' needs':'s need')+' a reply.':'No follow-ups waiting.';output.result.dataset.pending=String(!classIncomplete&&classPending>0);
          const eligible=row=>memberIds.has(row.userId);
          for(const row of collections.classHelpRequests.rows){if(eligible(row)&&(row.status==='open'||row.understanding==='needs-help'))requests.push({classroom,row,kind:row.understanding==='needs-help'?'More explanation requested':'Question waiting for a reply'});if(eligible(row))events.push({classroom,label:row.status==='answered'?'Teacher guidance sent':'Student asked for help',title:shared.find(a=>a.id===row.assignmentId)?.title||reviews.find(a=>a.id===row.assignmentId)?.title||'Learning support',at:row.updatedAt,route:'students'});}
          for(const row of collections.classReviewReflections.rows){if(eligible(row)&&!row.response)requests.push({classroom,row,kind:'Understanding check to review'});if(eligible(row))events.push({classroom,label:row.response?'Explanation feedback sent':'Student shared an explanation',title:reviews.find(a=>a.id===row.reviewId)?.title||'Personal review',at:row.response?row.respondedAt:row.submittedAt,route:'students'});}
          for(const item of [...shared,...reviews,...collections.classAnnouncements.rows.filter(a=>a.status==='published')])events.push({classroom,label:item.assignmentType==='targeted-review'?'Personal review published':item.missionId?'Class learning goal shared':'Announcement published',title:item.title,at:item.updatedAt,route:item.missionId?'assignments':'announcements',assignmentId:item.missionId?item.id:null});
        }
        const anyMemberError=results.some(r=>r.unavailable||r.collections?.classMembers.unavailable);
        const anyGoalError=results.some(r=>r.unavailable||r.collections?.classAssignments.unavailable||r.collections?.classReviewAssignments.unavailable);
        const anyGoalLimited=results.some(r=>r.collections?.classAssignments.limited||r.collections?.classReviewAssignments.limited);
        attentionResults=new Map(results.map(({classId,collections,unavailable})=>{
            const sources=collections&&[collections.classMembers,collections.classHelpRequests,collections.classReviewReflections];
            return [classId,{collections,unavailable:unavailable||sources?.some(source=>source.unavailable),limited:sources?.some(source=>source.limited)}];
        }));
        const anyHelpError=[...attentionResults.values()].some(result=>result.unavailable);
        const anyHelpLimited=[...attentionResults.values()].some(result=>result.limited);
        students.textContent=anyMemberError?'—':String(userIds.size)+(memberLimited?'+':'');goals.textContent=anyGoalError?'—':String(goalCount+reviewCount)+(anyGoalLimited?'+':'');
        scope.textContent=(visible.length===active.length
            ?'Showing all '+active.length+' active '+(active.length===1?'class':'classes')+'.'
            :'Showing '+(groupStart+1)+'–'+(groupStart+visible.length)+' of '+active.length+' active classes.')
            +(partial?' A dash means the total could not load.':'')+(limited?' A plus sign means there may be more records.':'');
        attentionCount.textContent=anyHelpError||anyHelpLimited?requests.length+' found':requests.length+' pending';
        attentionCount.dataset.tone=requests.length?'pending':anyHelpError||anyHelpLimited?'neutral':'clear';
        recapStatus.textContent=`For the ${visible.length===1?'classroom':visible.length+' classrooms'} in view.`+(partial||limited?' Some counts may be incomplete.':'');
        weeklyGoals.sort((a,b)=>b.goal.updatedAt.toMillis()-a.goal.updatedAt.toMillis());
        weeklyExplanations.sort((a,b)=>b.reflection.submittedAt.toMillis()-a.reflection.submittedAt.toMillis());
        const latestGoal=weeklyGoals[0],latestExplanation=weeklyExplanations[0];
        const metrics=[
            ['goals','Class goals updated','Last 7 days',weeklyGoals.length,'Open latest goal',latestGoal?route('assignments',latestGoal.classroom.id,{assignment:latestGoal.goal.id}):null],
            ['explanations','Explanations submitted','Last 7 days',weeklyExplanations.length,'Open class inbox',latestExplanation?route('students',latestExplanation.classroom.id,{followup:'explanation'}):null],
            ['followups','Follow-ups waiting','All open follow-ups',requests.length,'Review follow-ups',requests.length?'#overviewAttentionHeading':null]
        ];
        const recapIcons={goals:iconPaths.goals,explanations:navigationIcons.assignments,followups:iconPaths.responses};
        for(const [kind,label,period,count,linkLabel,href] of metrics){
            const card=node('div',null,recapCards,'teacher-recap-card');
            card.dataset.recap=kind;
            card.dataset.pending=String(kind==='followups'&&count>0);
            const icon=node('span',null,card,'teacher-recap-icon');
            addAccountIcon(icon,recapIcons[kind]);
            const copy=node('div',null,card,'teacher-recap-copy');
            node('span',label,copy,'teacher-recap-label');
            node('small',period,copy);
            node('strong',String(count),card);
            if(href)node('a',linkLabel,card,'overview-button teacher-recap-action').href=href;
        }
        requests.sort((a,b)=>(requestTime(a)?.toMillis?.()||Infinity)-(requestTime(b)?.toMillis?.()||Infinity));
        attentionItems=requests;attentionLoaded=true;renderAttention();
        pulseEvents=events.filter(event=>Number.isFinite(event.at?.toMillis?.())&&event.at.toMillis()<=Date.now()).sort((a,b)=>b.at.toMillis()-a.at.toMillis());pulseLoaded=true;pulsePartial=partial;renderPulse();
      }catch{if(current()){for(const value of [students,goals])value.textContent='—';pulseCount.textContent='Unavailable';attentionCount.textContent='Unavailable';scope.textContent='Class totals could not load.';recapStatus.textContent='The recap could not load. Refresh to try again.';attentionList.replaceChildren();node('p','Refresh the dashboard to try again.',attentionList,'overview-empty');activityList.replaceChildren();node('li','Activity unavailable.',activityList,'overview-empty');for(const output of classOutputs.values())output.result.textContent='Summary unavailable.';button('Retry overview',attentionList,()=>renderAllClassesDashboard(root));}}
    };load();
}

function renderOverview() {
    const c = detail.classroom, summary = $('teacherClassSummary'); summary.replaceChildren();
    const published = rows => rows.filter(item => item.status === 'published').length;
    dashboardFeed.replaceChildren();
    const activity = node('section', null, dashboardFeed, 'teacher-dashboard-card teacher-activity');
    activity.id = 'teacherRecentActivity'; node('h3', 'Recent learning activity', activity);
    const activityOutput = node('div', null, activity); activityOutput.id = 'teacherActivityOutput'; activityOutput.setAttribute('aria-live','polite');
    node('p', 'Saved quiz attempts and mission completions will appear when class insights load.', activityOutput, 'teacher-note');
    renderDashboardCheckins();
    const insights=node('section',null,dashboardFeed,'teacher-dashboard-card teacher-quiz-insights');
    insights.id='teacherQuizInsights';node('h3','Quiz review topics',insights);
    node('p','Load class insights to see recorded review topics for this student group.',insights,'teacher-note');
    for (const [heading, items, destination, action] of [
        ['Current assignments', detail.assignments, 'assignments', 'Manage Assigned Missions'],
        ['Recent announcements', detail.announcements, 'announcements', 'Write Announcement']
    ]) {
        const card = node('section', null, dashboardFeed, 'teacher-dashboard-card');
        node('h3', heading, card);
        const isAssignment = destination === 'assignments';
        const upcoming = Date.now();
        const futureDue = item => {
            const due = item.dueAt?.toMillis?.();
            return Number.isFinite(due) && due >= upcoming ? due : Infinity;
        };
        const recent = items.filter(item => item.status === 'published').sort((a,b) =>
            (isAssignment ? (futureDue(a) - futureDue(b) || 0) : 0) ||
            (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0)
        ).slice(0,isAssignment ? 3 : 2);
        if (!recent.length) node('p', destination === 'assignments' ? 'No missions published yet. Choose a lesson when your class is ready.' : 'No announcements published yet. Share a short reminder with your class.', card, 'teacher-note');
        for (const item of recent) {
            const entry = node('article', null, card, 'teacher-dashboard-entry');
            node('strong', item.title, entry);
            if (isAssignment && Number.isFinite(item.dueAt?.toMillis?.())) {
                node('p', 'Due ' + date(item.dueAt) + ' (Philippine time)', entry, 'teacher-deadline');
            }
            const text = destination === 'assignments' ? missionGoal(missions.find(m => m.id === item.missionId)) || item.instructions : item.body;
            if (text) node('p', text.length > 180 ? text.slice(0,177) + '…' : text, entry);
            if (destination === 'assignments' && c.status === 'active') renderDashboardCompletion(entry, item);
            if (destination === 'assignments' && c.status === 'active') button('View Mission Progress', entry, async () => {
                (await tab('assignments', {assignment: item.id}));
                const saved = [...$('assignmentList').children].find(row => row.dataset.publicationId === item.id);
                saved?.querySelector('[data-assignment-progress]')?.click();
                saved?.scrollIntoView({block:'start', behavior:'smooth'});
            });
        }
        button(action, card, async () => (await tab(destination)));
    }
    for (const [label, count] of [['Joined students', detail.members.length], ['Published missions', published(detail.assignments)]]) {
        const card = node('div', null, summary); node('strong', String(count), card); node('span', label, card);
    }
    for (const [id, label, note] of [['teacherQuizAverage','Quiz average','Latest dated quiz per student and mission'],['teacherQuizActivity','Quiz activity · 7 days','Students with a recent saved quiz']]) {
        const card = node('div', null, summary); node('strong', '—', card).id = id; node('span', label, card); node('small', 'Not loaded · ' + note, card).id = id + 'Note';
    }
    const actions = $('teacherNextActions'); actions.replaceChildren();
    const archived = c.status === 'archived';
    $('teacherNextTitle').textContent = archived ? 'This class is archived' : !detail.members.length ? 'Invite your students' : !published(detail.assignments) ? 'Share a mission to explore' : 'Check in on student learning';
    $('teacherNextDescription').textContent = archived ? 'Restore this class from My Classes to invite students, publish activities and open reports.' : !detail.members.length ? 'Open My Classes to share an invitation code. Students join from My Class and keep their existing progress.' : !published(detail.assignments) ? 'Choose a published mission and explain what students should investigate. Their normal prerequisites still apply.' : 'Open a student report to see saved results and choose a topic to discuss.';
    if (!archived) {
        if (!detail.members.length) button('Invite Students', actions, async () => { (await tab('classes')); document.querySelector('.teacher-invitation').open = true; }, false);
        else if (!published(detail.assignments)) button('Choose a Mission', actions, async () => { (await tab('assignments')); $('assignmentMission').focus(); });
        else button('Find a Student', actions, async () => { (await tab('students')); $('rosterSearch').focus(); });
    }
    else button('Manage Archived Class', actions, async () => (await tab('classes')));
    $('teacherNextActions').closest('.teacher-next').hidden = !archived && !!detail.members.length && !!published(detail.assignments);
}
function renderDashboardActivity(results, batch, total) {
    renderQuizInsights(results,batch.length,total);
    const output = $('teacherActivityOutput'); if (!output) return;
    output.replaceChildren();
    const available = results.filter(r => r.status === 'fulfilled');
    const scope = `${available.length} available student records in this group of ${batch.length}; ${total} joined students in class.`;
    const latestScores = [], active = new Set(), events = [];
    const now = Date.now(), weekStart = now - 7 * 24 * 60 * 60 * 1000;
    results.forEach((result, index) => {
        if (result.status !== 'fulfilled') return;
        const report = result.value, member = batch[index];
        const name = [report.profile?.firstName,report.profile?.middleName,report.profile?.lastName,report.profile?.nameSuffix].filter(Boolean).join(' ') || names.get(member.userId) || 'Student';
        const signals = quizReviewSignals(report.attempts);
        const latest = new Map();
        for (const attempt of signals.attempts) {
            const time = attempt.completedAt?.toMillis?.();
            if (!attempt.missionId || !Number.isFinite(time) || time <= 0 || time > now) continue;
            if (!latest.has(attempt.missionId)) latest.set(attempt.missionId, attempt);
            if (time >= weekStart) active.add(member.userId);
            events.push({name, missionId:attempt.missionId, time, stamp:attempt.completedAt, label:'Submitted a quiz', score:Number.isFinite(attempt.score) ? attempt.score + '%' : '', kind:'quiz'});
        }
        for (const attempt of latest.values()) if (!signals.ambiguous.has(attempt.missionId) && Number.isFinite(attempt.score) && attempt.score >= 0 && attempt.score <= 100) latestScores.push(attempt.score);
        for (const progress of report.progress) {
            const time = progress.completedAt?.toMillis?.();
            if (progress.completed === true && Number.isFinite(time) && time > 0 && time <= now) events.push({name,missionId:progress.missionId,time,stamp:progress.completedAt,label:'Completed a mission',kind:'completed'});
        }
    });
    $('teacherQuizAverage').textContent = latestScores.length ? Math.round(latestScores.reduce((sum,n)=>sum+n,0)/latestScores.length) + '%' : '—';
    $('teacherQuizAverageNote').textContent = latestScores.length ? `${latestScores.length} latest dated quiz results · loaded group` : available.length ? 'No clear dated quiz scores in this group' : 'Results unavailable';
    $('teacherQuizActivity').textContent = available.length ? active.size + ' / ' + available.length : '—';
    $('teacherQuizActivityNote').textContent = available.length ? 'Saved quizzes in the last 7 days · loaded group' : 'Results unavailable';
    node('p', scope, output, 'teacher-note');
    if (!available.length) { node('p', 'Activity unavailable. Refresh class insights to try again.', output); return; }
    if (!events.length) { node('p', 'No dated quiz submissions or mission completions are available in this group yet.', output); return; }
    const list = node('ul', null, output, 'teacher-activity-list');
    for (const event of events.sort((a,b)=>b.time-a.time).slice(0,6)) {
        const row = node('li', null, list); row.dataset.kind = event.kind;
        const text = node('div', null, row);
        node('strong', event.name, text);
        node('p', event.label + ': ' + (missions.find(m=>m.id===event.missionId)?.title || event.missionId || 'Mission') + (event.score ? ' · ' + event.score : ''), text);
        node('time', date(event.stamp), row).dateTime = new Date(event.time).toISOString();
    }
}
function renderQuizInsights(results,groupSize,total) {
    const host=$('teacherQuizInsights');if(!host)return;
    host.replaceChildren();node('h3','Quiz review topics',host);
    const summary=summarizeQuizTopics(results);
    host.dataset.state=summary.available?(summary.unavailable?'partial':'loaded'):'unavailable';
    node('p',`${summary.available} available student records from this group of ${groupSize}; ${total} joined students in class. ${summary.unavailable} unavailable results.`,host,'teacher-note');
    if(!summary.available){node('p','Quiz insights unavailable. Refresh Check-ins to try again.',host);return;}
    node('p','Current signals count students whose latest clearly dated attempt recorded the topic. Historical counts include earlier attempts and repeat retries. These are diagnostic topic labels, not per-question error rates or proof of unresolved difficulty.',host,'teacher-note');
    if(summary.uncertainMissions)node('p',`${summary.uncertainMissions} student/mission histories have uncertain dates and are excluded from current-signal counts. Their historical topic records remain included.`,host,'teacher-note');
    if(!summary.topics.length){node('p','No review topics were recorded in these available quiz histories. This does not establish mastery.',host);return;}
    const label=node('label','Topic view',host,'teacher-progress-filter'),filter=node('select',null,label);filter.setAttribute('aria-label','Filter quiz review topics');
    node('option','Current signals',filter).value='current';node('option','All recorded topics',filter).value='history';
    const output=node('div',null,host);output.setAttribute('aria-live','polite');
    const show=()=>{
        output.replaceChildren();const rows=summary.topics.filter(t=>filter.value==='history'||t.currentStudents>0);
        if(!rows.length){node('p','No clear current topic signals in this group. Choose All recorded topics to review earlier records.',output);return;}
        table(output,'Review topics in this loaded student group',['Mission','Topic','Students with current signal','Historical attempts'],rows.map(item=>[missions.find(m=>m.id===item.missionId)?.title||item.missionId,String(item.topic).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]+/g,' '),item.currentStudents,item.historicalAttempts]));
    };
    filter.addEventListener('change',show);show();
    button('Open Student Progress',host,async ()=>(await tab('students')));
}
function renderDashboardCompletion(parent, assignment) {
    const host = node('div', null, parent, 'teacher-completion-summary');
    host.dataset.state = 'not-loaded';
    const status = node('p', 'Completion results not loaded.', host, 'teacher-note');
    const classId = selected, members = (assignment.assignmentType==='targeted-review'?detail.members.filter(m=>m.userId===assignment.userId):detail.members).slice(0,20);
    if (!members.length) { status.textContent = 'No students have joined this class yet.'; return; }
    const load = button('Load Completion Summary', host, () => task(async () => {
        const generation = epoch;
        host.dataset.state = 'loading'; status.textContent = 'Loading saved mission completions...';
        try {
            const results = await loadTeacherAssignmentProgress(classId, assignment, members.map(m => m.userId));
            if (generation !== epoch || selected !== classId || !host.isConnected) return;
            const unavailable = results.filter(r => r.unavailable || (r.progress && r.progress.chapterId !== assignment.chapterId)).length;
            const completed = results.filter(r => !r.unavailable && r.progress?.chapterId === assignment.chapterId && r.progress.completed === true).length;
            host.dataset.state = unavailable === results.length ? 'unavailable' : unavailable ? 'partial' : 'loaded';
            status.textContent = unavailable === results.length ? 'Completion results unavailable for this group. Try again.' : `${completed} of ${members.length - unavailable} available student records show completion. ${unavailable} unavailable results. ${assignment.assignmentType==='targeted-review'?'Only new passing results after this review count.':'Only passing quizzes opened from this class assignment count. Personal completion stays separate.'}`;
            if (detail.members.length > 20) status.textContent += ' This summary covers the first 20 students only; open View Mission Progress for more.';
            load.textContent = 'Refresh Completion Summary';
        } catch (error) {
            if (generation === epoch && selected === classId && host.isConnected) {
                host.dataset.state = 'unavailable'; status.textContent = 'Completion results unavailable. Try again.';
            }
            throw error;
        }
    }));
}
function quizReviewSignals(records) { return quizSupportSignals(records); }

function renderDashboardCheckins() {
    const host = node('section', null, dashboardFeed, 'teacher-dashboard-card teacher-checkins');
    host.id = 'teacherCheckins';
    node('h3', 'Needs attention', host);
    node('p', 'Review signals from saved quizzes. Confirm understanding with the student; later practice may not appear here.', host, 'teacher-note');
    if (detail.classroom.status !== 'active') { node('p', 'Restore this class to read student results.', host); return; }
    if (!detail.members.length) { node('p', 'Check-ins will be available when students join your class.', host); return; }
    const output = node('div', null, host); output.setAttribute('aria-live', 'polite');
    host.dataset.state = 'not-loaded';
    node('p', 'Not checked yet. Load saved results for up to 20 students at a time.', output, 'teacher-note');
    const controls = node('div', null, host, 'teacher-actions');
    const classId = selected, members = [...detail.members];
    let page = 0;
    const load = () => task(async () => {
        const generation = epoch, batch = members.slice(page * 20, (page + 1) * 20);
        host.dataset.state = 'loading';
        if($('teacherQuizInsights')){$('teacherQuizInsights').dataset.state='loading';$('teacherQuizInsights').replaceChildren();node('h3','Quiz review topics',$('teacherQuizInsights'));node('p','Loading this student group’s quiz insights...',$('teacherQuizInsights'),'teacher-note');}
        if ($('teacherActivityOutput')) $('teacherActivityOutput').textContent = 'Loading recent saved learning activity...';
        for (const id of ['teacherQuizAverage','teacherQuizActivity']) { $(id).textContent = '—'; $(id+'Note').textContent = 'Loading this group...'; }
        output.replaceChildren(); node('p', 'Loading saved quiz results...', output);
        const results = [];
        for (let offset = 0; offset < batch.length; offset += 5) {
            results.push(...await Promise.allSettled(batch.slice(offset, offset + 5).map(member => loadTeacherStudent(classId, member.userId))));
            if (generation !== epoch || selected !== classId || !host.isConnected) return;
        }
        output.replaceChildren();
        renderDashboardActivity(results, batch, members.length);
        node('p', `Students ${page * 20 + 1}-${page * 20 + batch.length} of ${members.length}. Results below cover only this group.`, output, 'teacher-note');
        const reviewCount = results.filter(r => r.status === 'fulfilled' && quizReviewSignals(r.value.attempts).review.length).length;
        const unavailableCount = results.filter(r => r.status === 'rejected').length;
        host.dataset.state = unavailableCount === results.length ? 'unavailable' : unavailableCount ? 'partial' : 'loaded';
        node('p', unavailableCount === results.length ? 'Results unavailable for this group. Try Refresh Check-ins.' : `${reviewCount} ${reviewCount === 1 ? 'student' : 'students'} with review signals in this group. ${unavailableCount} unavailable results.`, output, 'teacher-checkin-summary');
        const other = node('details', null, null, 'teacher-report-history');
        node('summary', 'Other results and unavailable records', other);
        results.forEach((result, index) => {
            const member = batch[index];
            const report = result.status === 'fulfilled' ? result.value : null;
            const signals = report ? quizReviewSignals(report.attempts) : null;
            const row = node('article', null, signals?.review.length ? output : other, 'teacher-dashboard-entry');
            const name = [report?.profile?.firstName,report?.profile?.middleName,report?.profile?.lastName,report?.profile?.nameSuffix].filter(Boolean).join(' ') || names.get(member.userId) || 'Student account ' + member.userId.slice(-8);
            node('strong', name, row);
            const supportLabel=quizSupportLabel(signals);row.dataset.state=supportLabel.state;
            node('span',supportLabel.label,row,'teacher-result-label');
            node('p',supportLabel.reason,row);
            node('p','Next step: '+supportLabel.next,row,'teacher-note');
            if(signals?.latestAt)node('p','Latest valid quiz record: '+date({toDate:()=>new Date(signals.latestAt)})+' (Philippine time). This is quiz evidence, not last attendance.',row,'teacher-note');
            if (!report) return;
            if (signals.review.length) {
                for(const attempt of signals.review)node('p',(missions.find(m=>m.id===attempt.missionId)?.title||attempt.missionId)+' - recorded '+date(attempt.completedAt)+' (Philippine time)',row,'teacher-note');
                const topics = [...new Set(signals.review.flatMap(a => Array.isArray(a.topicsForReview) ? a.topicsForReview : []))];
                if (topics.length) node('p', 'Discuss: ' + topics.map(value => String(value).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]+/g,' ')).join(', '), row, 'teacher-note');
            }
            if (signals.ambiguous.size) node('p', 'Some attempt dates are unclear. Review the history together.', row, 'teacher-note');
            button('Open Student Report', row, () => task(async () => {
                const current = epoch;
                const fresh = await loadTeacherStudent(classId, member.userId);
                if (current !== epoch || selected !== classId || !host.isConnected) return;
                (await tab('students', {student: member.userId})); (await renderReport(name, fresh));
                $('studentReport').scrollIntoView({block: 'start', behavior: 'smooth'});
            })).setAttribute('aria-label', 'Open student report for ' + name);
        });
        if (other.querySelector('article')) output.append(other);
        controls.replaceChildren();
        button('Refresh Check-ins', controls, load);
        if (page > 0) button('Previous Group', controls, () => { page--; load(); });
        if ((page + 1) * 20 < members.length) button('Next Group', controls, () => { page++; load(); });
    });
    button('Load Student Check-ins', controls, load);
}
const assignmentPreview = node('section', null, null, 'teacher-assignment-preview');
assignmentPreview.id = 'assignmentPreview'; assignmentPreview.setAttribute('aria-label', 'Selected mission preview');
$('assignmentMission').closest('label').after(assignmentPreview);
let classroomReadiness = null;
let classroomReadinessKey = '';
function missionGoal(mission) {
    const goals = Array.isArray(mission?.learningObjectives) ? mission.learningObjectives.filter(value => typeof value === 'string' && value.trim()) : [];
    return typeof mission?.learningObjective === 'string' && mission.learningObjective.trim() ? mission.learningObjective : goals.join(' ');
}
function activityFieldHeader(card, label, path) {
    const header = node('div', null, card, 'activity-field-heading');
    addAccountIcon(node('span', null, header, 'activity-field-icon'), path);
    const copy = node('div', null, header);
    copy.append(label);
    return copy;
}
let syncDeadlineCalendar;
function renderAssignmentPreview() {
    syncDeadlineCalendar?.();
    assignmentPreview.replaceChildren();
    const form = $('assignmentForm'), mission = missions.find(item => item.id === $('assignmentMission').value);
    const published = form.elements.namedItem('status').value === 'published';
    const liveEdit = classroomHome && editingPublishedClassActivity();
    const personal=assignmentPurpose.value==='targeted-review';
    syncAssignmentBoard();
    const briefing = $('assignmentLearningBrief');
    if (briefing) {
        briefing.replaceChildren();
        briefing.hidden = !mission;
        if (mission) {
            if (classroomHome) {
                const lesson = node('header', null, briefing, 'activity-lesson-card');
                const icon = node('span', null, lesson, 'activity-lesson-icon');
                addAccountIcon(icon, personal ? navigationIcons.students : navigationIcons.assignments);
                const identity = node('div', null, lesson);
                node('h4', mission.title || mission.name || mission.id, identity);
                if (mission.chapterTitle) node('p', mission.chapterTitle, identity);
                const objective = node('div', null, briefing, 'activity-lesson-objective');
                node('span', 'Learning objective', objective);
                node('p', missionGoal(mission) || 'Preview the lesson before assigning it.', objective);
            } else {
                node('span', classroomHome ? 'Learning objective' : 'LEARNING PURPOSE', briefing, 'eyebrow');
                node('strong', missionGoal(mission) || 'Review the lesson objective before assigning.', briefing);
            }
            if (!classroomHome) node('p', personal ? 'For selected students: revisit the topic, save a new passing result, and explain the evidence.' : 'For the class: prepare for a shared discussion. Students complete earlier lessons first; publishing does not unlock this mission.', briefing, 'teacher-note');
        }
    }
    const guidanceInput = form.elements.namedItem('instructions');
    guidanceInput.required = personal;
    if (classroomHome) {
        $('activityInstructionsTitle').textContent = personal ? 'Review guidance' : 'Instructions for the class';
        $('activityInstructionsRequirement').textContent = personal ? 'Required' : 'Optional';
        $('activityInstructionsHelp').textContent = personal
            ? 'Tell the student what to revisit and what to pay attention to.'
            : 'Give the class a direction or a prompt to discuss after the lesson.';
        $('activityInstructionsCount').textContent = `${guidanceInput.value.length} / ${guidanceInput.maxLength}`;
    } else {
        const guidanceLabel = guidanceInput.closest('label');
        guidanceLabel.firstChild.textContent = personal ? 'Review guidance (required)' : 'Class learning prompt (optional)';
    }
    guidanceInput.placeholder = personal ? 'Example: Revisit the map and look for clues about where traders traveled.'
        : 'Example: Look for evidence of early trade and bring one example to class.';
    const recipient=classes.find(c=>c.id===assignmentRecipient.value&&c.status==='active');
    const due = form.elements.namedItem('dueDate').value;
    const dueDay = /^\d{4}-\d{2}-\d{2}$/.test(due) ? Date.parse(`${due}T00:00:00Z`) : NaN;
    const dueLabel = classroomHome && Number.isFinite(dueDay) ? classroomDeadlineDate.format(dueDay) : due;
    if (classroomHome) {
        const deadline = $('classGoalDeadline');
        deadline.dataset.scheduled = String(Number.isFinite(dueDay));
        const status = $('classGoalDeadlineStatus');
        const label = due ? 'Due at 11:59 PM Philippine time' : 'No deadline set';
        if (status.textContent !== label) status.textContent = label;
        $('clearClassGoalDeadline').hidden = !due;
    }
    form.querySelector('[type="submit"]').textContent = classroomHome
        ? liveEdit ? 'Save changes' : personal ? 'Publish review' : 'Publish class goal'
        : published ? personal ? 'Send personal review' : 'Publish to class' : 'Save draft';
    const summary=$('assignmentSubmitSummary');
    if(summary){
        summary.replaceChildren();
        for(const [label,value] of [
            ['Classroom',recipient?.name||'Choose a class'],
            ['Mission',mission?.title||mission?.name||'Choose a mission'],
            ['Due date',due?dueLabel+' · 11:59 PM PH':'No due date'],
            classroomHome
                ? ['Audience when published', personal ? `${reviewTargets.size} selected ${reviewTargets.size === 1 ? 'student' : 'students'}` : 'Active class members']
                : ['Visibility',published?(personal?'Selected students only':'Active class members'):'Private draft']
        ]){
            const field=node('div',null,summary);
            node('dt',label,field);
            node('dd',value,field);
        }
    }
    if (classroomReadiness) {
        if (personal) syncClassroomReviewFocus(form, mission);
        const targetIds = personal ? [...reviewTargets].sort() : null;
        const key = JSON.stringify([epoch, recipient?.id, mission?.id, targetIds]);
        if (key !== classroomReadinessKey) {
            classroomReadinessKey = key;
            classroomReadiness.replaceChildren();
            renderClassroomReadiness(mission, recipient, targetIds);
        }
        renderClassroomActivityPreview(form, mission, personal, dueLabel);
        return;
    }
    if (!mission) { node('p', 'Select a mission to preview its chapter and learning goal.', assignmentPreview); return; }
    if(personal){const topic=mission.reviewTopics?.find(t=>t.key===reviewTopic.value);node('p',topic?'Review focus: '+topic.label:'Review focus: whole lesson. Only authored topic-to-scene mappings are offered.',assignmentPreview,'teacher-note');}
    node('span', 'MISSION PREVIEW', assignmentPreview, 'eyebrow');
    node('p',recipient?'For '+recipient.name:'Not addressed yet. Choose a receiving class before saving.',assignmentPreview,'teacher-note');
    node('h4', mission.title || mission.name || mission.id, assignmentPreview);
    node('p', mission.chapterTitle || 'Chapter title unavailable (' + mission.chapterId + ')', assignmentPreview, 'teacher-note');
    node('strong', 'Learning goal', assignmentPreview);
    node('p', missionGoal(mission) || 'A learning objective has not been supplied for this mission. Review the lesson before assigning it.', assignmentPreview);
    const instructions = form.elements.namedItem('instructions').value.trim();
    node('p', due ? 'Due: ' + dueLabel + ' at 11:59 PM (Philippine time).' : 'No due date. Students can work at their own pace.', assignmentPreview, 'teacher-note');
    if (instructions) { node('strong', 'Your guidance to students', assignmentPreview); node('p', instructions, assignmentPreview); }
    node('p',personal?'Personal review: only selected students receive it. A new passing quiz result saved after publication is required; earlier completion does not finish this review.':'Class goal: a shared topic for your next lesson or discussion. A fresh passing quiz opened from this class assignment is required. Solo completion stays separate.',assignmentPreview,'teacher-visibility');
    node('p', classroomHome ? 'Students find published activities in My Class → Activities.' : published ? (personal?'Published: selected students will see their review in My Class.':'Published: active class members will see this goal in My Class.') : 'Draft: only you can see this activity until you publish it.', assignmentPreview, 'teacher-note');
    const readinessNotice=node('section',null,assignmentPreview,'teacher-assignment-readiness');
    node('strong','Check the learning sequence before setting a deadline',readinessNotice);
    node('p','Students who have not reached this mission will see it as locked, with a route to their next earlier lesson. Publishing does not unlock it. Allow time for prerequisite lessons and chapter checks, or assign an earlier mission first.',readinessNotice,'teacher-note');
    node('p','Check readiness below before choosing the deadline. Results load only when requested, in groups of 20. Reviews use fresh quiz results; class goals require assignment-linked submissions. No duplicate completion rewards are granted.',readinessNotice,'teacher-note');
    const readinessResults=node('div',null,readinessNotice);let readinessPage=0;
    const checkReadiness=async()=>{
      const classId=assignmentRecipient.value,missionId=mission.id,generation=epoch;
      if(!classId){readinessResults.replaceChildren();node('p','Choose a receiving class first.',readinessResults);return;}
      readinessButton.disabled=true;readinessResults.replaceChildren();node('p','Checking saved learning progress...',readinessResults,'teacher-note');
      const current=()=>generation===epoch&&readinessResults.isConnected&&assignmentRecipient.value===classId&&$('assignmentMission').value===missionId;
      try{const record=detail?.classroom.id===classId?detail:await loadTeacherClass(classId);if(!current())return;const members=record.members.slice(readinessPage*20,(readinessPage+1)*20);const results=await loadTeacherReadiness(classId,missionId,members.map(m=>m.userId));if(!current())return;readinessResults.replaceChildren();node('p','Readiness for students '+(members.length?readinessPage*20+1:0)+'–'+Math.min((readinessPage+1)*20,record.members.length)+' of '+record.members.length+'. Refresh after students make progress.',readinessResults,'teacher-note');
      if(!members.length)node('p','No students have joined this class.',readinessResults);else table(readinessResults,'Readiness for this mission',['Student','Learning position','Latest saved score'],results.map(result=>[result.name||'Student account '+result.userId.slice(-8),({complete:'Mission completed in My Journey',ready:'Ready to start',locked:'Earlier learning needed',unavailable:'Content unavailable',unknown:'Could not verify'})[result.state],Number.isFinite(result.latestScore)?result.latestScore+'%':'No result']));
      const actions=node('div',null,readinessResults,'teacher-actions');if(readinessPage>0)button('Previous group',actions,()=>{readinessPage--;checkReadiness();});if((readinessPage+1)*20<record.members.length)button('Next group',actions,()=>{readinessPage++;checkReadiness();});
      }catch{if(current()){readinessResults.replaceChildren();node('p','Readiness could not be verified. Retry before choosing a deadline.',readinessResults);}}finally{if(readinessButton.isConnected)readinessButton.disabled=false;}
    };
    const readinessButton=button('Check student readiness',readinessNotice,checkReadiness);
}
function classroomReviewQuestion(form) {
    const assigned = detail?.assignments.find(item => item.id === form.dataset.recordId)?.assignedAt;
    return reflectionQuestion.value.trim() || (assigned ? '' : defaultReflectionQuestion);
}
function syncClassroomReviewFocus(form, mission) {
    const assigned = detail?.assignments.find(item => item.id === form.dataset.recordId)?.assignedAt;
    $('personalReviewFocusHelp').textContent = !mission ? 'Choose a lesson to see its available topics.'
        : mission.reviewTopics?.length ? 'Review the whole lesson or choose a specific topic.'
        : 'The whole lesson is available for review.';
    $('personalReviewQuestionCount').textContent = `${reflectionQuestion.value.length} / ${reflectionQuestion.maxLength}`;
    $('personalReviewQuestionMeta').hidden = Boolean(assigned);
    $('personalReviewDefaultQuestion').hidden = Boolean(assigned || reflectionQuestion.value.trim());
    $('personalReviewFocusLocked').hidden = !assigned;
    $('personalReviewQuestionAbsent').hidden = !assigned || Boolean(classroomReviewQuestion(form));
}
function renderClassroomActivityPreview(form, mission, personal, dueLabel) {
    if (!mission) {
        node('p', 'Choose a lesson to see the activity preview.', assignmentPreview, 'activity-check-empty');
        return;
    }
    const card = node('article', null, assignmentPreview, 'activity-student-card');
    node('span', personal ? 'Personal review' : 'Class goal', card, 'activity-student-type');
    node('h4', mission.title || mission.name || mission.id, card);
    if (mission.chapterTitle) node('p', mission.chapterTitle, card, 'activity-student-chapter');
    node('p', dueLabel ? `Due ${dueLabel} at 11:59 PM Philippine time` : 'No due date', card, 'activity-student-date');
    const instructions = form.elements.namedItem('instructions').value.trim();
    if (instructions) {
        node('strong', 'Instructions', card);
        node('p', instructions, card);
    }
    if (personal) {
        const topic = mission.reviewTopics?.find(item => item.key === reviewTopic.value);
        const question = classroomReviewQuestion(form);
        node('strong', 'Review focus', card);
        node('p', topic?.label || 'Whole lesson', card);
        if (question) {
            node('strong', 'Reflection question', card);
            node('p', question, card);
        }
    }
    const count = reviewTargets.size;
    node('p', personal
        ? count ? `Visible to ${count} selected ${count === 1 ? 'student' : 'students'} in My Class → Activities.` : 'Select students to set who will see this review.'
        : 'Visible to class members in My Class → Activities.', assignmentPreview, 'activity-preview-location');
}
function renderClassroomReadiness(mission, recipient, targetIds) {
    const prerequisite = !mission ? 'Choose a lesson to check readiness.'
        : !recipient ? 'Choose a classroom first.'
        : targetIds?.length === 0 ? 'Select at least one student to check readiness for a personal review.' : '';
    if (prerequisite) {
        node('p', prerequisite, classroomReadiness, 'activity-check-empty');
        return;
    }
    node('p', 'Students who need earlier lessons can start this activity once they reach it in their learning journey.', classroomReadiness, 'activity-readiness-help');
    const controls = node('div', null, classroomReadiness, 'activity-readiness-actions');
    const status = node('p', '', classroomReadiness, 'activity-readiness-status');
    status.setAttribute('role', 'status');
    status.tabIndex = -1;
    const output = node('div', null, classroomReadiness, 'activity-readiness-results');
    const states = {
        ready: 'Ready to start',
        complete: 'Lesson already completed',
        locked: 'Earlier lessons needed',
        unavailable: 'Lesson unavailable',
        unknown: 'Could not check'
    };
    const pageSize = 20;
    let page = 0;
    async function check(pageIndex, fromPagination = false) {
        const generation = epoch;
        const current = () => buttonCheck.isConnected && generation === epoch;
        buttonCheck.disabled = true;
        status.textContent = 'Checking student progress…';
        if (fromPagination) status.focus({preventScroll:true});
        output.replaceChildren();
        try {
            const record = detail?.classroom.id === recipient.id ? detail : await loadTeacherClass(recipient.id);
            if (!current()) return;
            const members = targetIds ? record.members.filter(member => targetIds.includes(member.userId)) : record.members;
            const start = pageIndex * pageSize;
            const group = members.slice(start, start + pageSize);
            if (!group.length) {
                status.textContent = targetIds ? 'The selected students are no longer in this class.' : 'No students have joined this class yet.';
                return;
            }
            const results = await loadTeacherReadiness(recipient.id, mission.id, group.map(member => member.userId));
            if (!current()) return;
            page = pageIndex;
            status.textContent = members.length > pageSize
                ? `Showing students ${start + 1}–${start + group.length} of ${members.length}.`
                : `Checked ${group.length} ${group.length === 1 ? 'student' : 'students'}.`;
            const list = node('ul', null, output, 'activity-readiness-list');
            for (const result of results) {
                const row = node('li', null, list);
                const student = node('div', null, row);
                node('strong', result.name || 'Student account ' + result.userId.slice(-8), student);
                if (Number.isFinite(result.latestScore)) node('small', `Latest lesson score · ${result.latestScore}%`, student);
                const label = node('span', states[result.state] || states.unknown, row, 'activity-readiness-state');
                label.dataset.state = result.state;
            }
            if (results.some(result => result.state === 'complete')) {
                node('p', 'Students who already completed this lesson still need to complete the assigned activity.', output, 'activity-readiness-help');
            }
            const hasNext = start + group.length < members.length;
            if (page > 0 || hasNext) {
                const pages = node('div', null, output, 'activity-readiness-actions');
                if (page > 0) button('Previous students', pages, () => check(page - 1, true));
                if (hasNext) button('Next students', pages, () => check(page + 1, true));
            }
        } catch {
            if (current()) status.textContent = 'Student progress could not be checked. Try again.';
        } finally {
            if (buttonCheck.isConnected) buttonCheck.disabled = false;
        }
    }
    const buttonCheck = button(targetIds ? 'Check selected students' : 'Check class readiness', controls, () => check(page));
}
$('assignmentForm').addEventListener('input', renderAssignmentPreview);
$('assignmentForm').addEventListener('change', renderAssignmentPreview);
const announcementPreview = node('section', null, null, 'teacher-assignment-preview');
announcementPreview.id = 'announcementPreview'; announcementPreview.setAttribute('aria-label', 'Announcement message preview');
const announcementPreviewToggle=node('details',null,null,'announcement-preview-toggle');node('summary','Preview student message',announcementPreviewToggle);announcementPreviewToggle.append(announcementPreview);$('announcementForm').querySelector('.teacher-actions').before(announcementPreviewToggle);
const announcementCount=node('small','0 / 3000 characters',null,'announcement-character-count');announcementCount.id='announcementCharacterCount';$('announcementForm').elements.namedItem('body').after(announcementCount);$('announcementForm').elements.namedItem('body').setAttribute('aria-describedby',announcementCount.id);
const announcementPageSize = 5;
let announcementPage=0;
let noticeboardSearch, noticeboardResultCount;
const announcementFilterLabel=node('label','Show messages',null,'announcement-list-filter');const announcementFilter=node('select',null,announcementFilterLabel);announcementFilter.id='announcementFilter';for(const [value,label]of [['all','All messages'],['published','Published'],['draft','Drafts']])node('option',label,announcementFilter).value=value;$('announcementList').before(announcementFilterLabel);announcementFilter.addEventListener('change',()=>{announcementPage=0;if(detail)renderPublications('announcement');});
const announcementTabs=node('div',null,null,'announcement-filter-tabs');announcementTabs.setAttribute('role','group');announcementTabs.setAttribute('aria-label','Filter saved announcements');const announcementTabButtons=new Map();for(const [value,label]of [['published','Published'],['draft','Drafts']]){const control=button(label,announcementTabs,()=>{announcementFilter.value=value;announcementFilter.dispatchEvent(new Event('change'));});control.dataset.filter=value;announcementTabButtons.set(value,control);}announcementFilterLabel.after(announcementTabs);
if(hasAnnouncementBoard)for(const panel of document.querySelectorAll('#teacher-announcements .teacher-editor-card,#teacher-announcements .teacher-library-card')){const header=node('header',null,null,'announcement-panel-header');for(const child of [...panel.children])if(child.matches('.eyebrow,h3,p.teacher-note'))header.append(child);panel.prepend(header);}

if(hasAnnouncementBoard){
    const editor=$('announcementForm').closest('.teacher-editor-card');editor.querySelector('.announcement-panel-header>.teacher-note').textContent='Share an update with your classroom.';
    const form=$('announcementForm');
    const visibility=form.elements.namedItem('status').closest('label');
    visibility.hidden=true;
    const publish=form.querySelector('button[type=submit]');
    publish.value='published';
    const draft=node('button','Save private draft',null,'secondary');
    draft.id='announcementSaveDraft';
    draft.type='submit';
    draft.value='draft';
    publish.after(draft);
    announcementPreviewToggle.querySelector('summary').textContent='Preview student message';
}
let announcementDialog=null,announcementNewButton=null,announcementCloseButton=null,announcementReturnFocus=null;
function openAnnouncementComposer(origin=announcementNewButton){
    if(!announcementDialog||busy||!workspaceReady)return;
    if (classroomHome && detail?.classroom.status !== 'active') return;
    announcementReturnFocus=origin;
    if (!announcementDialog.open) {
        if (classroomHome) {
            announcementPreviewToggle.open = window.matchMedia('(min-width: 850px)').matches;
            announcementDialog.querySelector('.classroom-announcement-composer-body').scrollTop = 0;
        }
        announcementDialog.showModal();
    }
    $('announcementForm').closest('.teacher-editor-card').dispatchEvent(new Event('announcement-edit-start',{bubbles:true}));
    $('announcementForm').elements.namedItem('title').focus({preventScroll:true});
}
function closeAnnouncementComposer(keepText=true){
    if(!announcementDialog?.open||busy)return;
    announcementDialog.close();
    const destination=announcementReturnFocus?.isConnected?announcementReturnFocus:announcementNewButton;
    const form=$('announcementForm');
    if(keepText&&(form.elements.namedItem('title').value.trim()||form.elements.namedItem('body').value.trim())){
        message('Message closed. Your unsent text is kept on this page.');
    }
    syncAnnouncementTabs();syncPublicationIndicators('announcement');
    destination?.focus({preventScroll:true});
}
if(hasAnnouncementBoard){
    if (!classroomHome) document.body.classList.add('announcement-board-page');
    const toolbar=node('div',null,null,'announcement-board-toolbar');
    announcementTabs.before(toolbar);
    toolbar.append(announcementContext,announcementTabs);
    if (classroomHome) announcementContext.hidden = true;
    const editor=$('announcementForm').closest('.teacher-editor-card'),library=document.querySelector('#teacher-announcements .teacher-library-card');
    announcementDialog=node('dialog',null,$('teacher-announcements'),'announcement-compose-dialog');announcementDialog.id='announcementComposeDialog';editor.querySelector('h3').id='announcementComposeTitle';announcementDialog.setAttribute('aria-labelledby','announcementComposeTitle');announcementDialog.append(editor);
    announcementCloseButton=button('Close',editor,()=>closeAnnouncementComposer());announcementCloseButton.classList.add('announcement-compose-close');announcementCloseButton.setAttribute('aria-label','Close message and keep unsent text');editor.querySelector('.announcement-panel-header').append(announcementCloseButton);
    announcementNewButton=button('New announcement',library.querySelector('.announcement-panel-header'),()=>openAnnouncementComposer(),false);announcementNewButton.id='announcementNew';announcementNewButton.setAttribute('aria-haspopup','dialog');announcementNewButton.setAttribute('aria-controls',announcementDialog.id);
    announcementDialog.addEventListener('cancel',event=>{event.preventDefault();closeAnnouncementComposer();});
    if (classroomHome) {
        const boardHeading = library.querySelector('.announcement-panel-header');
        const boardTitle = boardHeading.querySelector('h3');
        boardTitle.id = 'classroomNoticeboardTitle';
        library.setAttribute('aria-labelledby', boardTitle.id);
        const boardIdentity = node('div', null, boardHeading, 'classroom-noticeboard-identity');
        addAccountIcon(node('span', null, boardIdentity, 'classroom-catalog-icon'), navigationIcons.announcements);
        const copy = node('div', null, boardIdentity);
        copy.append(boardTitle, $('announcementSummary'));
        boardHeading.prepend(boardIdentity);
        const searchLabel = node('label', 'Search announcements', toolbar, 'classroom-noticeboard-search');
        noticeboardSearch = node('input', null, searchLabel);
        noticeboardSearch.type = 'search';
        noticeboardSearch.placeholder = 'Search titles and messages';
        noticeboardSearch.setAttribute('aria-controls', 'announcementList');
        noticeboardSearch.addEventListener('input', () => {
            announcementPage = 0;
            if (detail) renderPublications('announcement');
        });
        noticeboardResultCount = node('p', '', null, 'classroom-noticeboard-results');
        noticeboardResultCount.setAttribute('role', 'status');
        noticeboardResultCount.tabIndex = -1;
        $('announcementList').before(noticeboardResultCount);

        const composerHeading = editor.querySelector('.announcement-panel-header');
        const composerTitle = $('announcementComposeTitle');
        const recipient = composerHeading.querySelector('.teacher-note');
        recipient.id = 'classroomAnnouncementAudience';
        const identity = node('div', null, composerHeading, 'classroom-noticeboard-identity');
        addAccountIcon(node('span', null, identity, 'classroom-catalog-icon'), navigationIcons.announcements);
        node('div', null, identity).append(composerTitle, recipient);
        composerHeading.prepend(identity);

        announcementDialog.setAttribute('aria-describedby', recipient.id);
        announcementRecipientHelp.hidden = true;
        const previewSummary = announcementPreviewToggle.querySelector('summary');
        previewSummary.replaceChildren();
        const icon = node('span', null, previewSummary, 'classroom-announcement-preview-icon');
        addAccountIcon(icon, 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z');
        node('strong', 'Student preview', previewSummary);
        $('announcementForm').elements.namedItem('body').rows = 5;
        $('announcementForm').querySelector('button[value="published"]').classList.add('announcement-publish-button');
    }
    announcementFilter.value='published';
}
function syncAnnouncementTabs(){
    const refreshNeeded = publicationRefreshNeeded.has('announcement');
    if(announcementNewButton){const form=$('announcementForm');announcementNewButton.textContent=form.dataset.recordId?'Continue editing':form.elements.namedItem('title').value.trim()||form.elements.namedItem('body').value.trim()?'Resume message':'New announcement';announcementNewButton.disabled=busy||!workspaceReady||refreshNeeded||detail?.classroom.status==='archived'||!classes.some(classroom=>classroom.status==='active');announcementCloseButton.disabled=busy;}
    if (noticeboardSearch) noticeboardSearch.disabled = busy || refreshNeeded;
    if (classroomHome) $('announcementList').querySelectorAll('[data-announcement-page-boundary]').forEach(control => { control.disabled = true; });
    const rows=detail?.announcements||[];
    for(const [value,control]of announcementTabButtons){
        const count=rows.filter(row=>row.status===value).length;
        const active=announcementFilter.value===value;
        const label = value === 'published' ? 'Published' : 'Private drafts';
        if (classroomHome) {
            if (control.dataset.count !== String(count)) {
                control.dataset.count = String(count);
                control.replaceChildren();
                node('span', label, control);
                node('span', String(count), control, 'classroom-announcement-tab-count');
            }
        } else control.textContent = `${label} (${count})`;
        control.hidden=!classroomHome&&hasAnnouncementBoard&&value==='draft'&&count===0&&!active;
        control.setAttribute('aria-pressed',String(active));
        control.disabled=!detail||busy||refreshNeeded;
    }
}
function renderAnnouncementPreview() {
    const form = $('announcementForm'), published = form.elements.namedItem('status').value === 'published';
    const editing = Boolean(form.dataset.recordId);
    const editor=form.closest('.teacher-editor-card');if(editor.dataset.editing!==String(editing)){editor.dataset.editing=String(editing);if(editing)editor.dispatchEvent(new Event('announcement-edit-start',{bubbles:true}));}
    syncAnnouncementTabs();
    announcementCount.textContent=form.elements.namedItem('body').value.length+' / 3000 characters';
    editor.querySelector('h3').textContent=editing?(published?'Edit published announcement':'Edit private draft'):'New announcement';
    const draft=$('announcementSaveDraft');
    const recipient=classes.find(c=>c.id===announcementRecipient.value&&c.status==='active');
    if (classroomHome) {
        $('classroomAnnouncementAudience').textContent = recipient ? 'To ' + recipient.name : 'Classroom announcement';
        $('classroomAnnouncementVisibility').textContent = published ? 'Students will see your edits.' : 'Drafts are private.';
    }
    if(draft){
        draft.hidden=published;
        draft.textContent = classroomHome ? 'Save draft' : 'Save private draft';
        draft.type=published?'button':'submit';
        form.querySelector('button[value="published"]').textContent=published?(classroomHome?'Save changes':'Update published post'):'Publish to class';
    }else{
        form.querySelector('[type="submit"]').textContent=published?'Publish to class':'Save draft';
    }
    announcementPreview.replaceChildren();
    if (classroomHome) {
        const title = form.elements.namedItem('title').value.trim();
        const body = form.elements.namedItem('body').value.trim();
        node('p', 'My Class → Announcements', announcementPreview, 'classroom-preview-destination');
        if (title || body) {
            const post = node('article', null, announcementPreview, 'classroom-announcement-preview-post');
            node('h4', title || 'Untitled announcement', post);
            node('p', body || 'Your message will appear here.', post);
        } else {
            const empty = node('div', null, announcementPreview, 'classroom-announcement-preview-empty');
            node('p', 'Start writing to see how your post will look to students.', empty);
        }
        return;
    }
    node('span', 'STUDENT MESSAGE PREVIEW', announcementPreview, 'eyebrow');
    node('p',recipient?'For '+recipient.name:'Message not addressed yet. Choose a receiving class before saving or publishing.',announcementPreview,'teacher-note');
    node('h4', form.elements.namedItem('title').value.trim() || 'Your announcement title', announcementPreview);
    node('p', form.elements.namedItem('body').value.trim() || 'Write a message to preview it here. Line breaks are preserved.', announcementPreview);
    node('p', published ? 'Saving updates the announcement students see in My Class → Announcements.' : 'Students can see this message in My Class → Announcements after you publish it.', announcementPreview, 'teacher-visibility');
}
$('announcementForm').elements.namedItem('title').placeholder='Give your message a clear title';$('announcementForm').elements.namedItem('body').placeholder='Share a reminder, learning prompt, or an update for your class.';
if (classroomHome) {
    $('announcementForm').elements.namedItem('title').placeholder = 'Example: Bring your history notes';
    $('announcementForm').elements.namedItem('body').placeholder = 'What should students know or do?';
}
$('announcementForm').addEventListener('input', renderAnnouncementPreview);
$('announcementForm').addEventListener('change', renderAnnouncementPreview);
let directoryPage=0;
function classDirectoryStorageKey(){
    const uid=auth.currentUser?.uid;
    return uid ? 'lakbay:teacher-class-directory:'+uid : null;
}
function restoreClassDirectory(){
    let saved;
    const key=classDirectoryStorageKey();
    try{if(key)saved=JSON.parse(sessionStorage.getItem(key));}catch{}
    $('classroomDirectorySearch').value=typeof saved?.search==='string'?saved.search.slice(0,100):'';
    $('classroomDirectoryState').value=['active','archived','all'].includes(saved?.state)?saved.state:'active';
    directoryPage=Number.isSafeInteger(saved?.page)&&saved.page>=0?saved.page:0;
}
function setupClassDirectory(){
    if($('classroomDirectoryFilters'))return;
    const hero=document.querySelector('.teacher-intro');hero.classList.add('classroom-directory-hero');
    const directoryHeader=node('header',null,null,'directory-list-header');
    node('h2','Your classes',directoryHeader);
    const panel = node('section', null, null, 'directory-create-panel');
    panel.id = 'classroomCreatePanel';
    panel.hidden = true;
    const heading=node('div',null,panel,'new-class-heading');
    heading.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V9l7-5 7 5v12M2 11l10-8 10 8M9 21v-7h6v7M12 8v3M10.5 9.5h3"/></svg>';
    node('h3','Create a Grade 5 class',heading).id='classroomCreateTitle';
    panel.setAttribute('aria-labelledby', 'classroomCreateTitle');
    const form = $('createClassForm');
    form.querySelectorAll('.create-class-intro, .create-class-helper, .create-class-close').forEach(element => element.remove());
    const grade=$('createClassGrade');
    grade.hidden=true;
    const entry=node('div',null,form,'new-class-entry');
    const field=newSectionInput.closest('label');
    entry.append(field);
    newSectionInput.placeholder='e.g. Sampaguita';
    node('p','Enter just the section name. We’ll add Grade 5 for you.',entry,'new-class-help').id='sectionNameHelp';
    newSectionInput.setAttribute('aria-describedby','sectionNameHelp createClassError');
    const submit = form.querySelector('button[type="submit"]');
    submit.textContent = 'Create class';
    const actions = node('div', null, entry, 'directory-create-actions');
    button('Cancel', actions, () => {
        form.reset();
        rememberEdits(['createClassForm']);
        $('createClassError').textContent = '';
        panel.hidden = true;
        create.setAttribute('aria-expanded', 'false');
        create.focus();
    });
    actions.append(submit);
    const error = node('p', '', form, 'directory-create-error');
    error.id = 'createClassError';
    error.setAttribute('role', 'alert');
    entry.insertBefore(error,actions);
    const preview=node('div',null,form,'new-class-preview');
    node('span','Class name',preview);
    const name=node('strong','Grade 5',preview);
    node('p','After creating your class, you can invite students with a class code.',preview);
    function updateClassName(){
        const section=newSectionInput.value.trim();
        error.textContent='';
        newSectionInput.removeAttribute('aria-invalid');
        name.textContent='Grade 5';
        if(!section)return;
        try{
            name.textContent=gradeFiveClassName(section);
        }catch{
            error.textContent='Remove the grade level. For example, enter “Sampaguita”.';
            newSectionInput.setAttribute('aria-invalid','true');
        }
    }
    form.addEventListener('input',updateClassName);
    form.addEventListener('reset',()=>queueMicrotask(updateClassName));
    newSectionInput.addEventListener('invalid',()=>{
        error.textContent='Enter a section name to create your class.';
        newSectionInput.setAttribute('aria-invalid','true');
    });
    panel.append(form);
    classCreation.replaceWith(panel);
    const create = button('Create class', directoryHeader, async () => {
        if (planLimitReached()) {
            const variant='class-limit';
            if(hasPremiumTools()){
                await appAlert(
                    `Teacher Lakbay Plus includes up to ${teacherPlan.classLimit} active classes. Archive an active class to make room for a new one.`,
                    {title:'Active class limit reached',variant}
                );
            }else if(await appConfirm(
                'Teacher Lakbay Free includes one active class. Upgrade to Teacher Lakbay Plus to keep up to five active classes, or archive your current class to make room.',
                {title:'Need another active class?',confirmLabel:'View Teacher Lakbay Plus',variant}
            )){
                if(await allowDiscard()){
                    rememberEdits();
                    location.assign(myPlanURL);
                }
            }
            return;
        }
        panel.hidden = false;
        create.setAttribute('aria-expanded', 'true');
        updateClassName();
        $('newClassName').focus();
    }, false);
    create.id = 'directoryCreateClassroom';
    create.setAttribute('aria-controls', panel.id);
    create.setAttribute('aria-expanded', 'false');
    const limitNotice=node('div',null,null,'directory-class-limit');
    limitNotice.id='classroomPlanUsage';
    limitNotice.hidden=true;
    create.setAttribute('aria-describedby','classSlotSummary');
    const filters=node('div',null,null,'classroom-directory-filters');filters.id='classroomDirectoryFilters';
    const searchLabel=node('label','Find a class',filters);
    const searchField=node('span',null,searchLabel,'directory-search-field');
    addAccountIcon(searchField,'M20 20l-4-4m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z');
    const search=node('input',null,searchField);
    search.type='search';
    search.id='classroomDirectorySearch';
    search.placeholder='Search by class name';
    search.maxLength=100;
    const statusLabel=node('label','Status',filters),state=node('select',null,statusLabel);state.id='classroomDirectoryState';for(const [value,label] of [['active','Active classes'],['archived','Archived classes'],['all','All classes']])node('option',label,state).value=value;
    const results=node('div',null,null,'directory-results-line');
    const resultCount=node('span','',results,'directory-result-count');resultCount.id='directoryResultCount';resultCount.tabIndex=-1;resultCount.setAttribute('role','status');
    const clear=button('Clear search',results,()=>{
        search.value='';
        directoryPage=0;
        renderClassDirectory();
        search.focus();
    });
    clear.id='directoryClearSearch';
    clear.hidden=true;
    $('teacherClasses').before(directoryHeader,limitNotice,panel,filters,results);const empty=node('section',null,null,'classroom-directory-empty');empty.id='classroomDirectoryEmpty';empty.hidden=true;results.after(empty);
    const pager=node('nav',null,null,'classroom-directory-pagination');pager.id='classroomDirectoryPagination';pager.setAttribute('aria-label','Classroom pages');$('teacherClasses').after(pager);
    for(const control of [search,state])control.addEventListener('input',()=>{directoryPage=0;renderClassDirectory();});
    classPicker.querySelector('summary').addEventListener('click',event=>event.preventDefault());
}
function syncClassSlots(){
    const host=$('classroomPlanUsage');
    if(!host)return;
    const create=$('directoryCreateClassroom');
    if(planLimitReached())create.setAttribute('aria-haspopup','dialog');
    else create.removeAttribute('aria-haspopup');
    host.hidden=!teacherPlan?.enabled;
    if(host.hidden)return;
    const plus=hasPremiumTools(), limit=plus?teacherPlan.classLimit:1;
    const used=classes.filter(room=>room.status==='active').length;
    const remaining=limit-used;
    const key=[plus,limit,used,teacherPlan.checkoutCheckFailed].join('/');
    if(host.dataset.usage===key)return;
    host.dataset.usage=key;
    host.dataset.plan=plus?'plus':'free';
    host.replaceChildren();
    const summary=node('div',null,host,'class-slot-summary');
    summary.id='classSlotSummary';
    summary.setAttribute('role','status');
    if(!plus&&teacherPlan.checkoutCheckFailed){
        node('span','Class slots unavailable. Open My Plan to check your access.',summary);
    }else{
        node('span',plus?'Plus plan':'Free plan',summary,'class-slot-badge');
        const meter=node('div',null,summary,'class-slot-meter');
        const line=node('div',null,meter,'class-slot-line');
        node('strong','Active class slots · '+used+' of '+limit+' used',line);
        node('span',remaining>0?remaining+' available':remaining===0?'All slots used':(-remaining)+' over limit',line);
        const track=node('div',null,meter,'class-slot-track');
        track.setAttribute('aria-hidden','true');
        for(let i=0;i<limit;i++)node('span',null,track,i<used?'is-used':'is-open');
        if(remaining<=0)node('small',remaining<0?'Your existing classes are safe. Archive classes to free up space.':'Archive a class to free up a slot.',meter);
    }
    node('a','View My Plan',host,'class-slot-link').href=myPlanURL;
}
function renderClassDirectory(focusResults=false){
    if(routeName!=='classes'||classroomDetailPage||!$('classroomDirectoryFilters'))return;
    syncClassSlots();
    const create=$('directoryCreateClassroom');
    create.disabled=busy;
    const search=$('classroomDirectorySearch').value,query=search.trim().toLocaleLowerCase(),state=$('classroomDirectoryState').value,cards=[...$('teacherClasses').querySelectorAll('.teacher-class-card')];
    $('directoryClearSearch').hidden=!search;
    $('teacherClasses').dataset.directoryStatus=state;
    const matches=cards.filter(card=>(state==='all'||(card.dataset.archived==='true'?'archived':'active')===state)&&card.querySelector('.classroom-card-name').textContent.toLocaleLowerCase().includes(query));
    directoryPage=Math.min(directoryPage,Math.max(0,Math.ceil(matches.length/12)-1));
    const key=classDirectoryStorageKey();
    try{if(key)sessionStorage.setItem(key,JSON.stringify({search,state,page:directoryPage}));}catch{}
    $('directoryResultCount').textContent=matches.length>12
        ? 'Showing '+(directoryPage*12+1)+'–'+Math.min((directoryPage+1)*12,matches.length)+' of '+matches.length+' classes'
        : matches.length+' '+(matches.length===1?'class':'classes');
    for(const card of cards)card.hidden=true;for(const card of matches.slice(directoryPage*12,directoryPage*12+12))card.hidden=false;
    for(const group of $('teacherClasses').querySelectorAll('.teacher-class-group')){group.hidden=![...group.querySelectorAll('.teacher-class-card')].some(card=>!card.hidden);if(group.tagName==='DETAILS')group.open=true;}
    const empty=$('classroomDirectoryEmpty');empty.hidden=matches.length>0;empty.replaceChildren();
    if (!matches.length) {
        const title = !classes.length ? 'Create your first class' : query ? 'No matching classes' : state === 'archived' ? 'No archived classes' : 'No active classes';
        node('h3', title, empty);
        node('p', !classes.length ? 'Create a class to get an invitation code. Students use it to ask to join.' : query ? 'Try another class name or show all classes.' : 'You can switch to All classes to see the rest of your directory.', empty);
        button(classes.length ? 'Show all classes' : 'Create class', empty, () => {
            if (!classes.length) { $('directoryCreateClassroom').click(); return; }
            $('classroomDirectorySearch').value = '';
            $('classroomDirectoryState').value = 'all';
            directoryPage = 0;
            renderClassDirectory();
            $('classroomDirectorySearch').focus();
        });
    }
    const pager=$('classroomDirectoryPagination');pager.replaceChildren();pager.hidden=matches.length<=12;
    const changePage=delta=>{directoryPage+=delta;renderClassDirectory(true);};
    if(directoryPage>0)button('Previous',pager,()=>changePage(-1));if((directoryPage+1)*12<matches.length)button('Next',pager,()=>changePage(1));
    if(focusResults){const count=$('directoryResultCount');count.scrollIntoView({block:'center',behavior:'instant'});count.focus({preventScroll:true});}
}
async function refresh(classId = lessonLibraryPage?null:selected || (routeName === 'classes'&&!classroomDetailPage ? null : routeParameters.get('class'))) {
    if(routeName==='classes'&&!classroomHome){const workspace=classManagement.querySelector('.classroom-workspace'),invitation=$('activeClassTools');classManagement.append(workspace,invitation);}
    classListLoaded = false;
    $('teacherContentLoading').hidden = false;
    if (!classroomHome) {
        detail = null;
        $('teacherClassDetail').hidden = true;
        clearStudentReport();
    }
    const generation=epoch,overview=routeName==='overview';
    const result=await loadTeacherClasses({includeProfile:overview});
    if (generation !== epoch) return;
    if(overview)accountNameBaseline=approvedTeacherName(result.application,result.profile);
    const next=overview?result.classes:result;
    classes = next.sort((a, b) => a.name.localeCompare(b.name));
    classListLoaded = true;
    const activeClasses = classes.filter(classroom => classroom.status === 'active');
    resetJoinCounts(activeClasses);
    if (joinInbox) {
        await tab('classes');
        renderJoinInbox(activeClasses,classes);
        return;
    }
    loadJoinBadgeCounts(joinRequestsPage ? classId : null);
    classPicker.open = !classes.length;
    const list = $('teacherClasses'); list.replaceChildren();
    if(routeName==='classes'&&!classroomDetailPage){setupClassDirectory();restoreClassDirectory();}
    if (!classes.length&&!(routeName==='classes'&&!classroomDetailPage)) node('p', 'No classes yet. Create your first class below.', list);
    for (const archived of [false, true]) {
        const group = classes.filter(c => (c.status === 'archived') === archived);
        if (!group.length) continue;
        const section = node(archived ? 'details' : 'section', null, list, 'teacher-class-group');
        node(archived ? 'summary' : 'h3', `${archived ? 'Archived' : 'Active'} classes (${group.length})`, section);
        if (archived) section.open = group.some(c => c.id === classId);
        const cards = node('div', null, section, 'teacher-class-cards');
        for (const classroom of group) {
            const card = node('article', null, cards, 'teacher-class-card');
            card.dataset.classId=classroom.id;card.dataset.selected=String(classroom.id===classId);card.dataset.archived=String(archived);
            node('span',classroom.name.replace(/^grade\s*/i,'').split(/[\s-]+/).filter(Boolean).slice(0,2).map(word=>word[0]).join('').toLocaleUpperCase(),card,'teacher-class-initial').setAttribute('aria-hidden','true');
            node('span', archived ? 'Archived' : 'Active', card, 'teacher-class-badge');
            let el;
            if(routeName==='classes'){
                node('h3',classroom.name,card,'classroom-card-name');
                if (classroom.description) node('p',classroom.description,card,'directory-card-description');
                el=node('a',classroom.name,card,'classroom-card-toggle');
                el.href=classroomURL(classroom.id);
                el.setAttribute('aria-label','Open classroom '+classroom.name);
                el.dataset.classId=classroom.id;
                const footer=node('div',null,card,'directory-card-footer');
                node('span',archived?'View archived class':'Open classroom',footer).setAttribute('aria-hidden','true');
                const arrow=node('span',null,footer,'directory-card-arrow');
                addAccountIcon(arrow,'M4 12h15m-6-6 6 6-6 6');
                if (!archived) {
                    const pending = node('span', '', footer, 'directory-join-status');
                    pending.id = 'directoryJoinStatus-' + classroom.id;
                    pending.hidden = true;
                    el.setAttribute('aria-describedby', pending.id);
                }
            }else{
                el=button(classroom.name,card,async ()=>{if(!(await allowDiscard()))return;task(async ()=>(await openClass(classroom.id)));});el.dataset.classId=classroom.id;el.setAttribute('aria-label','Open class '+classroom.name);el.setAttribute('aria-pressed',String(classroom.id===classId));
            }
            if(classroom.description&&routeName!=='classes')node('p',classroom.description,card,'teacher-note');
            else if(routeName!=='classes')node('p','View students and manage learning activities.',card,'teacher-note');
        }
    }
    renderClassDirectory();
    updateJoinBadge();
    if (classId && classes.some(c => c.id === classId)) await openClass(classId);
    else{
        selected=null;detail=null;classOverview.replaceChildren();applyArchiveState();
        $('teacherClassPickerLabel').textContent='Choose or create a class';
        await tab(activeTab);classPicker.open=activeTab==='classes';
        if(routeName==='students'){
            const url=new URL(location.href);
            const wasDirectReport=url.searchParams.has('student');
            for(const key of ['class','student','search','rosterPage','fromClassRoster','fromKind','fromRequest','fromClassroom'])url.searchParams.delete(key);
            history.replaceState(history.state,'',url.href);
            if(classId||wasDirectReport)message('This classroom is unavailable. Choose a class to view student progress.',true);
        }
    }
}
function watchJoinClass(classId,onUpdate){
    const counts=joinCounts;
    if(!counts.has(classId))return;
    joinWatches.get(classId)?.();
    const stop=watchTeacherJoinRequests(classId,requests=>{
        if(counts!==joinCounts||joinWatches.get(classId)!==stop)return;
        counts.set(classId,requests?.length);
        updateJoinBadge();
        onUpdate?.(requests);
    });
    joinWatches.set(classId,stop);
}
function loadJoinBadgeCounts(excludedClassId=null){
    for(const id of joinCounts.keys())if(id!==excludedClassId)watchJoinClass(id);
}
function updateJoinBadge() {
    const counts = [...joinCounts.values()];
    const total = counts.reduce((sum, count) => sum + (count ?? 0), 0);
    const partial=counts.some(count=>count==null);
    joinRequestsBadge.hidden = !total;
    joinRequestsBadge.textContent = String(total)+(partial?'+':'');
    if (joinRequestsBadge.hidden) joinRequestsLink.removeAttribute('aria-label');
    else joinRequestsLink.setAttribute('aria-label', `Join Requests, ${partial?'at least ':''}${total} pending ${total === 1 ? 'request' : 'requests'}`);
    const dashboardStatus = $('dashboardJoinStatus');
    if (dashboardStatus) {
        dashboardStatus.textContent = counts.includes(null) ? 'Checking for requests…'
            : counts.includes(undefined) ? 'Some requests could not load. Open the inbox to check.'
            : total === 1 ? '1 student is waiting to join.'
            : total ? total + ' students are waiting to join.' : 'No students are waiting to join.';
        const summary=dashboardStatus.closest('.dashboard-join-summary');
        summary.dataset.waiting=String(total>0);
        summary.querySelector('a').textContent=total?'Review requests':'Open join requests';
    }
    if (routeName === 'classes' && !classroomDetailPage) {
        for (const [id, count] of joinCounts) {
            const status = $('directoryJoinStatus-' + id);
            if (!status) continue;
            status.hidden = !(count > 0);
            status.textContent = count > 0 ? count + (count === 1 ? ' student waiting to join' : ' students waiting to join') : '';
        }
    }
}
function classroomDisclosure(panel, title, description, icon) {
    const summary = node('summary', null, null, 'classroom-disclosure');
    const emblem = node('span', null, summary, 'active-room-action-icon');
    emblem.setAttribute('aria-hidden', 'true');
    addAccountIcon(emblem, icon);
    const copy = node('span', null, summary, 'classroom-disclosure-copy');
    node('strong', title, copy);
    node('small', description, copy);
    const chevron = node('span', null, summary, 'classroom-disclosure-chevron');
    chevron.setAttribute('aria-hidden', 'true');
    addAccountIcon(chevron, 'M6 9l6 6 6-6');
    panel.prepend(summary);
    return summary;
}
let stopRosterNames;
function renderClassroomMembership(parent, classId, classDetail, expanded) {
    stopRosterNames?.();
    const panel = node('details', null, parent, 'classroom-membership');
    panel.open = expanded;
    const count = classDetail.members.length;
    const title = classroomDisclosure(panel, 'Class roster', count === 1 ? '1 enrolled student' : `${count} enrolled students`, navigationIcons.students);
    title.id = 'classroomRosterTitle';
    const content = node('div', null, panel, 'classroom-disclosure-content');
    if (!count) {
        const empty = node('div', null, content, 'classroom-roster-empty');
        node('strong', 'No students have joined yet', empty);
        node('p', 'Approved students will appear here.', empty);
        node('a', 'Open Join Requests', empty, 'classroom-roster-progress').href = joinRequestsURL(classId);
        return panel;
    }
    const toolbar = node('div', null, content, 'classroom-roster-toolbar');
    const searchForm = node('form', null, toolbar, 'classroom-roster-search');
    searchForm.setAttribute('role', 'search');
    const searchLabel = node('label', 'Find a student', searchForm);
    const field = node('span', null, searchLabel, 'classroom-roster-search-field');
    addAccountIcon(field, 'M15.5 15.5 21 21 M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0z');
    const search = node('input', null, field);
    search.type = 'search';
    search.placeholder = 'Search by name';
    search.maxLength = 100;
    search.autocomplete = 'off';
    const searchButton = node('button', 'Search', searchForm, 'secondary');
    searchButton.type = 'submit';
    const progress = node('a', 'View class progress', toolbar, 'classroom-roster-progress');
    const progressURL = new URL(teacherRoutes.students, location.href);
    progressURL.searchParams.set('class', classId);
    progressURL.searchParams.set('fromClassroom', classId);
    progressURL.hash = 'classLearningSnapshot';
    progress.href = progressURL.href;
    const status = node('p', '', content, 'classroom-roster-status');
    status.setAttribute('role', 'status');
    status.tabIndex = -1;
    const roster = node('ul', null, content, 'classroom-membership-list');
    const pagination = node('nav', null, content, 'teacher-actions classroom-roster-pagination');
    pagination.setAttribute('aria-label', 'Class roster pages');
    const pageSize = 10;
    const returningStudent = routeParameters.get('rosterStudent');
    const returningIndex = classDetail.members.findIndex(member => member.userId === returningStudent);
    let page = Math.floor(Math.max(0, returningIndex) / pageSize);
    let restoreFocus = returningIndex >= 0;
    let query = '', requestId = 0;
    const identities = new Map();
    let corrections = new Map();
    const correctionRows = new Map();
    function drawCorrections() {
        for (const [uid, container] of correctionRows) {
            const request = corrections.get(uid);
            if (container.dataset.request === (request?.id || '')) continue;
            container.replaceChildren();
            container.dataset.request = request?.id || '';
            if (request?.classId !== classId) continue;
            const name = studentFullName(request.name);
            const review = node('details', null, container, 'roster-name-review');
            node('summary', 'Review name change', review);
            node('p', 'Current name · ' + request.currentName, review);
            node('strong', 'Requested name · ' + name, review);
            node('p', request.reason, review);
            const actions = node('div', null, review, 'teacher-actions');
            const feedback = node('p','',review);
            feedback.setAttribute('role','status');
            for (const decision of ['approved','declined']) {
                const approve = decision === 'approved';
                button(approve ? 'Approve name' : 'Decline',actions,async () => {
                    if (!await appConfirm(approve ? 'Change ' + request.currentName + ' to ' + name + '?' :
                        'Keep ' + request.currentName + ' and decline the request for ' + name + '?',
                        {title:'Review name change',confirmLabel:approve?'Approve name':'Decline request'})) return;
                    if (actions.inert || !review.isConnected || corrections.get(uid)?.id !== request.id) return;
                    actions.inert = true;
                    feedback.textContent = 'Saving decision…';
                    try {
                        const {studentAccessRequest} = await import('./student-access-client.js');
                        await studentAccessRequest({action:'review-student-name',classId,studentUid:uid,
                            id:request.id,joinedAt:enrollmentTime(request.joinedAt),decision});
                        if (!panel.isConnected || selected !== classId) return;
                        identities.delete(uid);
                        await showPage();
                        status.textContent = approve ? 'Name updated to ' + name + '.' : 'Request declined. The student’s name stayed the same.';
                    } catch (error) {
                        actions.inert = false;
                        const output = feedback.isConnected ? feedback : status;
                        output.textContent = nameErrorMessage(error,true);
                    }
                }, !approve);
            }
            if (returningStudent === uid) review.open = true;
        }
    }
    stopRosterNames = watchTeacherNames(auth.currentUser.uid, requests=>{
        corrections = requests;
        drawCorrections();
    },()=>{status.textContent='Could not check name requests. Reload the roster to try again.';});
    const normalizeName = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim();
    searchForm.addEventListener('submit', event => {
        event.preventDefault();
        query = normalizeName(search.value);
        page = 0;
        void showPage();
    });
    search.addEventListener('input', () => {
        if (search.value.trim() || !query) return;
        query = '';
        page = 0;
        void showPage();
    });
    async function showPage(focusStatus = false, retry = false) {
        correctionRows.clear();
        const request = ++requestId;
        const current = () => request === requestId && panel.isConnected && selected === classId && detail === classDetail;
        const words = query.split(/\s+/).filter(Boolean);
        const candidates = query ? classDetail.members : classDetail.members.slice(page * pageSize, (page + 1) * pageSize);
        const missing = candidates.filter(member => !identities.has(member.userId) || (retry && !identities.get(member.userId)?.name));
        roster.replaceChildren();
        pagination.replaceChildren();
        status.textContent = query ? 'Searching the class roster…' : 'Loading student names…';
        if (focusStatus) status.focus({preventScroll:true});
        roster.setAttribute('aria-busy', 'true');
        try {
            for (let offset = 0; offset < missing.length; offset += 20) {
                const results = await loadTeacherRosterNames(classId, missing.slice(offset, offset + 20).map(member => member.userId), {includeAvatar:true});
                if (!current()) return;
                for (const record of results) identities.set(record.userId, record);
            }
            let matches = classDetail.members;
            if (query) matches = matches.filter(member => {
                const name = normalizeName(identities.get(member.userId)?.name || '');
                return words.every(word => name.includes(word));
            });
            page = Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1));
            const start = page * pageSize;
            const members = matches.slice(start, start + pageSize);
            const missingNames = candidates.some(member => !identities.get(member.userId)?.name);
            const range = matches.length > pageSize ? `Showing ${start + 1}–${start + members.length} of ${matches.length}`
                : query && matches.length ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}` : '';
            status.textContent = [range, missingNames ? 'Some names could not load.' : ''].filter(Boolean).join(' · ');
            if (!members.length) {
                const empty = node('li', null, roster, 'classroom-roster-no-matches');
                const copy = node('div', null, empty);
                node('strong', missingNames ? 'Search results are incomplete' : 'No matching students', copy);
                node('p', missingNames ? 'Retry the missing names to finish searching the roster.' : 'Check the spelling or try part of a name.', copy);
                button('Clear search', empty, () => {
                    search.value = query = '';
                    page = 0;
                    search.focus();
                    void showPage();
                });
            }
            const portraits = [];
            for (const member of members) {
                const row = node('li', null, roster);
                const identity = node('div', null, row, 'classroom-roster-person');
                const record = identities.get(member.userId);
                const name = record?.name;
                const avatar = node('span', Array.from(name || 'S')[0].toLocaleUpperCase(), identity, 'teacher-roster-avatar teacher-student-portrait');
                avatar.setAttribute('aria-hidden', 'true');
                portraits.push({userId:member.userId, element:avatar, avatarId:record?.avatarId});
                const copy = node('div', null, identity);
                node('strong', name || 'Name unavailable', copy);
                if (!name) node('small', 'Account ' + member.userId.slice(-8), copy, 'roster-account-reference');
                const joined = member.joinedAt?.toMillis?.();
                if (Number.isFinite(joined) && joined > 0) node('span', 'Joined ' + rosterCompletionDate.format(joined), copy, 'teacher-note');
                correctionRows.set(member.userId,node('div',null,copy,'roster-name-slot'));
                const actions = node('div', null, row, 'classroom-roster-actions');
                const next = button('View report', actions, () => tab('students', {student:member.userId, fromClassRoster:'1'}));
                next.setAttribute('aria-label', 'View report for ' + (name || 'this student'));
                renderMembershipActions(actions, roster, member, name || 'account ' + member.userId.slice(-8));
                if (restoreFocus && member.userId === returningStudent) {
                    restoreFocus = false;
                    const url = new URL(location.href);
                    url.searchParams.delete('rosterStudent');
                    routeParameters.delete('rosterStudent');
                    history.replaceState(null, '', url.href);
                    next.focus();
                }
            }
            drawCorrections();
            void showTeacherStudentPortraits(classId, portraits);
            if (missingNames) button('Retry missing names', pagination, () => showPage(true, true));
            if (page > 0) button('Previous', pagination, () => { page--; return showPage(true); });
            if (start + pageSize < matches.length) button('Next', pagination, () => { page++; return showPage(true); });
        } catch {
            if (!current()) return;
            status.textContent = query ? 'The roster search could not finish.' : 'The class roster could not load.';
            button('Try again', pagination, () => showPage(true, true));
        } finally {
            if (current()) roster.setAttribute('aria-busy', 'false');
        }
    }
    if (restoreFocus || panel.open) {
        panel.open = true;
        void showPage();
    } else {
        const loadRoster = () => {
            if (!panel.open) return;
            panel.removeEventListener('toggle', loadRoster);
            void showPage();
        };
        panel.addEventListener('toggle', loadRoster);
    }
    return panel;
}
function renderClassroomStudentSupport(parent,classDetail,kind){
    const {classroom,members}=classDetail;
    const panel=node('section',null,parent,'classroom-student-support');
    const header = node('header', null, panel, 'classroom-support-heading');
    addAccountIcon(node('span', null, header, 'classroom-catalog-icon'), 'M4 5h16v11H9l-5 4V5z M8 9h8m-8 3h5');
    const copy = node('div', null, header);
    const heading = node('h2','Student support',copy);
    node('p', 'Answer questions and give private feedback on student reflections.', copy);
    heading.id = `classroomSupportHeading-${kind}`;
    panel.setAttribute('aria-labelledby', heading.id);
    const navigation=node('nav',null,panel,'classroom-support-navigation');
    navigation.setAttribute('aria-label','Student support inboxes');
    for (const [type, label, hint, icon] of [
        ['help','Help requests','Questions about class activities','M4 5h16v11H9l-5 4V5z M8 9h8m-8 3h5'],
        ['explanation','Review responses','Reflections after a personal review',navigationIcons.assignments]
    ]) {
        const link=node('a',null,navigation,'teacher-class-link');
        addAccountIcon(node('span', null, link, 'classroom-catalog-icon'), icon);
        const labelGroup = node('span', null, link, 'classroom-support-nav-copy');
        node('strong', label, labelGroup);
        node('small', hint, labelGroup);
        link.href=classroomSupportURL(classroom.id,type);
        link.addEventListener('click', event => followClassroomToolLink(event, link));
        if(type===kind)link.setAttribute('aria-current','page');
    }
    const status=node('p',null,panel,'teacher-note');
    status.classList.add('classroom-support-status');
    status.setAttribute('role','status');
    const studentNames=new Map(),loadingNames=new Set();
    const studentName=id=>studentNames.get(id)||'Student account '+id.slice(-8);
    const current=()=>panel.isConnected&&detail?.classroom.id===classroom.id&&detail.classroom.status==='active';
    if(kind==='help')renderFeedbackRequests(panel,classroom.id,current,studentName,studentNames);
    const inbox=kind==='explanation'?renderTeacherReflectionQueue:renderTeacherHelp;
    const host=inbox(panel,classroom,members,studentName,current,{
        standalone:true,
        loadMembers: async () => (await loadTeacherClassRoster(classroom.id)).members,
        activityTitle: activityId => detail?.assignments.find(item => item.id === activityId)?.title
    });
    host?.addEventListener('followups:loaded',async()=>{
        const cards=[...host.querySelectorAll('[data-followup-user-id]')];
        const ids=[...new Set(cards.map(card=>card.dataset.followupUserId))].filter(id=>!studentNames.has(id)&&!loadingNames.has(id));
        for(const id of ids)loadingNames.add(id);
        try{
            for(let index=0;index<ids.length&&current();index+=20){
                const results=await loadTeacherRosterNames(classroom.id,ids.slice(index,index+20));
                if(!current())return;
                for(const {userId,name} of results)if(name)studentNames.set(userId,name);
                for(const card of host.querySelectorAll('[data-followup-user-id]')){const heading=card.querySelector('h4');if(heading)heading.textContent=studentName(card.dataset.followupUserId);}
            }
        }catch{/* Keep the account reference if a name cannot load. */}
        finally{for(const id of ids)loadingNames.delete(id);}
    });
    return panel;
}
function connectClassroomSupportInbox(panel, kind){
    const host=panel.querySelector('[data-followup-kind]');
    if (!host) return;
    const status=panel.querySelector('.classroom-support-status');
    const reveal=()=>{
        const cards=[...host.querySelectorAll('[data-followup-id]')];
        for(const card of cards)if(card.dataset.followupUserId&&!card.querySelector('.followup-evidence-link')){
            const actions = card.querySelector('.classroom-followup-actions') || card;
            const evidence=node('a','View student report',actions,'teacher-class-link followup-evidence-link');
            evidence.href=teacherRouteURL('students',{student:card.dataset.followupUserId,fromKind:kind,fromRequest:card.dataset.followupId});
        }
        const requestId = panel.dataset.requestId;
        if(!requestId || panel.hidden) return;
        const item=cards.find(card=>card.dataset.followupId===requestId);
        if(!item)return;
        if (item.classList.contains('teacher-followup-target')) return;
        item.classList.add('teacher-followup-target');
        status.textContent='Showing the selected message.';
        const reply = item.querySelector('.classroom-followup-reply');
        if (reply) reply.open = true;
        item.scrollIntoView({block:'center',behavior:'instant'});
        const control=item.querySelector('textarea')||item.querySelector('h4');
        if(control){if(control.tagName==='H4')control.tabIndex=-1;control.focus({preventScroll:true});}
    };
    host.addEventListener('followups:loaded',reveal);
    host.addEventListener('followups:updated',()=>{status.textContent=kind === 'help' ? 'Reply sent. The student can read it in My Class.' : 'Guidance sent. The student can read it beside their response.';});
}

function renderJoinInbox(activeClasses,historyClasses) {
    joinInbox.replaceChildren();
    renderJoinRequests(activeClasses,joinInbox,null,historyClasses);
}

function renderJoinRequests(classrooms,parent,joinedCount,historyClasses=classrooms) {
    const panel=node('section',null,parent,'teacher-join-requests');
    const generation=epoch;
    const isCurrent=()=>generation===epoch&&panel.isConnected&&(joinRequestsInbox||selected===classrooms[0].id);
    const header=node('header',null,panel,'teacher-join-heading');
    const copy=node('div',null,header,'join-queue-title');
    const queueIcon=node('span',null,copy,'join-queue-icon');
    addAccountIcon(queueIcon,'M4 5h16v14H4zM4 8l8 6 8-6');
    const heading=node('h2','Pending requests',copy);
    heading.tabIndex=-1;
    const count=node('span','Checking…',copy,'teacher-join-status');
    count.setAttribute('role','status');

    const filters=node('div',null,panel,'teacher-join-filter');
    filters.hidden=!classrooms.length;
    let classFilter;
    if(classrooms.length>1){
        const label=node('label','Class',filters);
        classFilter=node('select',null,label);
        node('option','All classes',classFilter).value='';
        for(const classroom of classrooms)node('option',classroom.name,classFilter).value=classroom.id;
        classFilter.addEventListener('change',renderRows);
    }
    const searchLabel=node('label','Student',filters);
    const searchField=node('span',null,searchLabel,'join-search-field');
    addAccountIcon(searchField,'M21 21l-4.5-4.5m2-5.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z');
    const search=node('input',null,searchField);
    search.type='search';
    search.placeholder='Search by name';
    search.maxLength=100;
    search.addEventListener('input',renderRows);
    const clearFilters=button('Clear filters',filters,()=>{
        if(classFilter)classFilter.value='';
        search.value='';
        renderRows();
        search.focus({preventScroll:true});
    });
    clearFilters.classList.add('join-clear-filters');
    clearFilters.hidden=true;

    const feedback=node('p',null,panel,'teacher-join-feedback');
    feedback.setAttribute('role','status');
    const listStatus=node('p',null,panel,'join-list-status');
    listStatus.setAttribute('role','status');
    if(!classrooms.length)node('a','Go to My Classes',panel,'teacher-class-link join-classes-link').href=teacherRoutes.classes;
    const retry=button('Retry loading requests',panel,()=>refreshAll());
    retry.classList.add('join-load-retry');
    retry.hidden=true;
    const rows=node('ul',null,panel,'join-request-list');
    rows.setAttribute('role','list');
    rows.setAttribute('aria-label','Pending classroom join requests');
    rows.hidden=true;
    const decisionHistory=node('section',null,parent,'teacher-join-history');
    const historyHeader=node('header',null,decisionHistory,'join-history-header');
    const historyIcon=node('span',null,historyHeader,'join-queue-icon');
    addAccountIcon(historyIcon,'M4 13a8 8 0 1 0 2-6m-2-3v5h5m3-2v5l3 2');
    const historyTitle=node('h2','Recent history',historyHeader);
    historyTitle.id='join-history-title';
    historyTitle.tabIndex=-1;
    decisionHistory.setAttribute('aria-labelledby',historyTitle.id);
    const historyContent=node('div',null,decisionHistory,'join-history-body');
    const historyStatus=node('p',null,historyContent,'join-list-status');
    historyStatus.setAttribute('role','status');
    const historyRows=node('ul',null,historyContent,'join-history-list');
    historyRows.setAttribute('role','list');
    const historyRetry=button('Retry loading decisions',historyContent,()=>loadHistory(true));
    historyRetry.hidden=true;
    const byClass=new Map();
    const queuedUpdates=new Map();
    function watchInbox(){
        for(const classroom of classrooms)watchJoinClass(classroom.id,requests=>{
            if(!isCurrent())return;
            if(working){queuedUpdates.set(classroom.id,requests);return;}
            const focused=rows.contains(document.activeElement)?document.activeElement:null;
            const focusedId=focused?.closest('li')?.dataset.requestId;
            byClass.set(classroom.id,requests);
            renderRows();
            if(focusedId){
                const index=[...rows.children].findIndex(row=>row.dataset.requestId===focusedId);
                if(index>=0)focusRow(index,focused.dataset.decision);
                else heading.focus({preventScroll:true});
            }
        });
    }
    let working=false,loaded=false;
    let historyRequest=0;
    const displayName=request=>(typeof request.displayName==='string'&&request.displayName.trim())||'Student '+request.userId.slice(-8);
    const requestedTime=request=>{
        const time=request.requestedAt?.toMillis?.();
        return Number.isFinite(time)&&time>0?time:Number.POSITIVE_INFINITY;
    };
    const decisionTime=request=>{
        const time=request.reviewedAt?.toMillis?.();
        return Number.isFinite(time)&&time>0?time:0;
    };
    function renderHistory(decisions,failedHistory){
        historyRows.replaceChildren();
        historyRows.hidden=!decisions.length;
        historyStatus.textContent=failedHistory?'Some decisions could not load.'
            :decisions.length?'':'No join requests have been reviewed yet.';
        for(const {classroom,request} of decisions){
            const row=node('li',null,historyRows,'join-history-row');
            const approved=request.status==='approved';
            const marker=node('span',null,row,'join-history-marker');
            marker.dataset.decision=request.status;
            addAccountIcon(marker,approved?'m5 12 4 4L19 6':'m6 6 12 12M18 6 6 18');
            const identity=node('div',null,row,'join-history-identity');
            node('strong',displayName(request),identity);
            node('span',classroom.name,identity);
            const result=node('span',approved?'Approved':'Declined',row,'join-history-result');
            result.dataset.decision=request.status;
            const timing=node('div',null,row,'join-history-date');
            const reviewedAt=decisionTime(request);
            if(reviewedAt)node('time',date(request.reviewedAt)+' PHT',timing).dateTime=new Date(reviewedAt).toISOString();
            else timing.textContent='Review date unavailable';
        }
        historyRetry.hidden=failedHistory===0;
    }
    async function loadHistory(restoreFocus=false){
        const operation=++historyRequest;
        const focused=restoreFocus&&document.activeElement===historyRetry;
        historyContent.setAttribute('aria-busy','true');
        historyRetry.hidden=true;
        historyStatus.textContent='Loading recent decisions…';
        const results=await Promise.allSettled(historyClasses.map(classroom=>loadTeacherJoinRequests(classroom.id,{reviewed:true})));
        if(!isCurrent()||operation!==historyRequest)return;
        historyContent.setAttribute('aria-busy','false');
        const failedHistory=results.filter(result=>result.status==='rejected').length;
        const decisions=results.flatMap((result,index)=>result.status==='fulfilled'
            ?result.value.map(request=>({classroom:historyClasses[index],request})):[]);
        decisions.sort((a,b)=>decisionTime(b.request)-decisionTime(a.request)||a.request.id.localeCompare(b.request.id));
        renderHistory(decisions,failedHistory);
        if(focused)(historyRetry.hidden?historyTitle:historyRetry).focus({preventScroll:true});
    }
    const focusRow=(index,decision='approved')=>{
        const row=rows.children[Math.min(index,rows.childElementCount-1)];
        (row?.querySelector('[data-decision="'+decision+'"]')||(retry.hidden?heading:retry)).focus({preventScroll:true});
    };
    function setWorking(value) {
        working=value;
        retry.disabled=value;
        clearFilters.disabled=value;
        search.disabled=value;
        if(classFilter)classFilter.disabled=value;
        rows.setAttribute('aria-busy',String(value));
        for(const control of rows.querySelectorAll('button'))control.disabled=value;
    }
    async function loadClasses(group){
        await Promise.all(group.map(async classroom=>{
            try{
                const requests=await loadTeacherJoinRequests(classroom.id);
                if(!isCurrent())return;
                byClass.set(classroom.id,requests);
                if(joinCounts.has(classroom.id))joinCounts.set(classroom.id,requests.length);
            }catch{
                if(!isCurrent())return;
                byClass.set(classroom.id,null);
                if(joinCounts.has(classroom.id))joinCounts.set(classroom.id,undefined);
            }
        }));
        if(isCurrent())updateJoinBadge();
    }
    async function refreshAll(){
        if(working||!isCurrent())return;
        const focused=document.activeElement===retry;
        feedback.textContent='';
        setWorking(true);
        count.textContent='Checking…';
        await loadClasses(classrooms);
        if(!isCurrent())return;
        queuedUpdates.clear();
        loaded=true;
        watchInbox();
        renderRows();
        setWorking(false);
        if(focused)(retry.hidden?heading:retry).focus({preventScroll:true});
    }
    async function decide(classroom,request,decision,index){
        if(working||!isCurrent())return;
        const name=displayName(request);
        const approving=decision==='approved';
        setWorking(true);
        feedback.textContent='';
        let reviewed=false;
        try{
            const confirmed=await appConfirm(approving
                ?'Approve '+name+'’s request to join '+classroom.name+'?\n\nThe student will get access to this class and its activities.'
                :`Decline the request from ${name} to join ${classroom.name}?`,
            approving?{title:'Approve join request',confirmLabel:'Approve'}:{title:'Decline join request',confirmLabel:'Decline request'});
            if(!confirmed)return;
            if(!isCurrent())return;
            feedback.dataset.state='progress';
            feedback.textContent=approving?'Adding '+name+' to '+classroom.name+'…':`Declining the request from ${name}…`;
            await reviewTeacherJoinRequest(classroom.id,request,decision);
            if(!isCurrent())return;
            reviewed=true;
            const latestRequests=queuedUpdates.has(classroom.id)?queuedUpdates.get(classroom.id):byClass.get(classroom.id);
            queuedUpdates.delete(classroom.id);
            const pending=latestRequests?.filter(item=>item.id!==request.id||item.requestedAt?.isEqual?.(request.requestedAt)===false)??null;
            byClass.set(classroom.id,pending);
            if(joinCounts.has(classroom.id))joinCounts.set(classroom.id,pending?.length);
            updateJoinBadge();
            void loadHistory();
            feedback.dataset.state='success';
            feedback.textContent=decision==='approved'
                ?name+' now has access to '+classroom.name+'.'
                :`Declined the request from ${name} to join ${classroom.name}.`;
            if(decision==='approved'&&joinedCount){
                try{
                    const roster=await loadTeacherClassRoster(classroom.id);
                    if(isCurrent()){
                        detail.members=roster.members;
                        joinedCount.textContent=roster.members.length;
                    }
                }catch{
                    if(isCurrent())feedback.textContent+=' Reopen the class to update its student count.';
                }
            }
        }catch(error){
            if(!isCurrent())return;
            const limit=classroomPlanLimitMessage(error);
            queuedUpdates.delete(classroom.id);
            await loadClasses([classroom]);
            if(!isCurrent())return;
            feedback.dataset.state='attention';
            const pending=byClass.get(classroom.id);
            const latest=pending?.find(item=>item.id===request.id);
            const changed=latest&&request.requestedAt?.isEqual?.(latest.requestedAt)===false;
            if (workspaceErrorCode(error) === 'failed-precondition' && /^Restore this class(?:room)? before (?:reviewing|approving) (?:join )?requests\.$/.test(error.message)) {
                feedback.textContent = 'This classroom was archived. Restore it before reviewing requests.';
            } else if(pending===null)feedback.textContent='The decision could not be confirmed. Reload the requests before trying the decision again.';
            else if(!latest)feedback.textContent=`The request from ${name} for ${classroom.name} is no longer pending.`;
            else if(changed)feedback.textContent=name+' sent a newer request for '+classroom.name+'. Review it before deciding.';
            else if(limit)feedback.textContent=limit;
            else if(workspaceErrorCode(error)==='failed-precondition'&&/^This student (?:has already joined another class|is already in the class|is no longer eligible to join)\.$/.test(error.message)){
                feedback.textContent=error.message;
            }else feedback.textContent=`The request from ${name} for ${classroom.name} is still pending. Try again.`;
            reviewed=pending!==null&&!latest;
            if(reviewed)void loadHistory();
        }finally{
            if(isCurrent()){
                for(const [id,requests] of queuedUpdates)byClass.set(id,requests);
                queuedUpdates.clear();
                renderRows();
                setWorking(false);
                focusRow(index,reviewed?'approved':decision);
            }
        }
    }
    function renderRows(){
        rows.replaceChildren();
        const classId=classFilter?.value||'';
        const query=search.value.trim().toLocaleLowerCase();
        clearFilters.hidden=!classId&&!search.value;
        const selectedClasses=classrooms.filter(classroom=>!classId||classroom.id===classId);
        const pending=classrooms.flatMap(classroom=>(byClass.get(classroom.id)||[]).map(request=>({classroom,request})));
        const incomplete=classrooms.some(classroom=>byClass.get(classroom.id)===null);
        retry.hidden=!incomplete;
        count.textContent=loaded
            ?incomplete?(pending.length?pending.length+'+':'Count unavailable'):String(pending.length)
            :'Checking…';
        count.setAttribute('aria-label',loaded&&!incomplete?pending.length+' pending requests':count.textContent);
        count.dataset.waiting=String(pending.length>0);
        const scoped=pending.filter(({classroom})=>!classId||classroom.id===classId);
        const matches=scoped.filter(({request})=>displayName(request).toLocaleLowerCase().includes(query));
        matches.sort((a,b)=>requestedTime(a.request)-requestedTime(b.request)||a.request.id.localeCompare(b.request.id));
        const failed=selectedClasses.filter(classroom=>byClass.get(classroom.id)===null).length;
        rows.hidden=!matches.length;
        listStatus.dataset.state=failed?'error':loaded&&!matches.length?'empty':'summary';
        listStatus.textContent=failed
            ?failed===selectedClasses.length?'Requests couldn’t load.':'Some classes couldn’t load.'
            :!loaded?'':matches.length?(classId||query?matches.length+' '+(matches.length===1?'matching request':'matching requests'):'')
            :!classrooms.length?'No active classes. Requests appear here when students ask to join an active class.'
            :scoped.length&&query?'No students match this search.':classId?'No pending requests for this class.':'No pending requests.';
        for(const [index,{classroom,request}] of matches.entries()){
            const row=node('li',null,rows,'join-request-card');
            row.dataset.requestId=request.id;
            const name=displayName(request);
            const person=node('div',null,row,'join-request-person');
            const initial=name.split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join('').toLocaleUpperCase();
            node('span',initial,person,'join-request-initials').setAttribute('aria-hidden','true');
            const identity=node('div',null,person,'join-request-identity');
            node('h3',name,identity);
            const requested=node('p',null,identity,'join-request-time');
            const time=requestedTime(request);
            if(Number.isFinite(time)){
                node('span','Requested',requested);
                node('time',date(request.requestedAt)+' PHT',requested).dateTime=new Date(time).toISOString();
            }else node('span','Date unavailable',requested);
            const destination=node('div',null,row,'join-class-destination');
            const classLabel=node('span','Requested class',destination);
            addAccountIcon(classLabel,'M3 10 12 4l9 6M5 10v10h14V10M10 20v-5h4v5');
            node('strong',classroom.name,destination);
            const actions=node('div',null,row,'teacher-actions');
            for(const [label,decision] of [['Add to class','approved'],['Decline','declined']]){
                const control=button(label,actions,()=>decide(classroom,request,decision,index),decision!=='approved');
                control.dataset.decision=decision;
                control.setAttribute('aria-label',decision==='approved'
                    ?'Add to class: '+name+' to '+classroom.name
                    :`Decline the request from ${name} for ${classroom.name}`);
                control.disabled=working;
            }
        }
    }
    void refreshAll();
    void loadHistory();
}
function renderClassMilestones(parent, classRecord){
    const {classroom, assignments}=classRecord;
    const goals = assignments.filter(item => item.status === 'published' && item.assignmentType !== 'targeted-review');
    const disclosure = node('details', null, parent, 'classroom-milestones');
    const subtitle = goals.length ? `${goals.length} published ${goals.length === 1 ? 'class goal' : 'class goals'}` : 'No published class goals yet';
    classroomDisclosure(disclosure, 'Class goal completion', subtitle, navigationIcons.assignments).id = 'classroomGoalCompletionTitle';
    const panel = node('div', null, disclosure, 'classroom-disclosure-content classroom-goal-completion');
    if (!goals.length) {
        const empty = node('div', null, panel, 'classroom-goal-completion-empty');
        node('strong', 'No published class goals yet', empty);
        node('p', 'Publish a class goal to track student completion here.', empty);
        const activities = node('a', 'Go to Learning activities', empty, 'classroom-roster-progress');
        activities.href = classroomToolURL(classroom.id, 'assignments');
        activities.addEventListener('click', event => followClassroomToolLink(event, activities));
        return disclosure;
    }
    const options = node('div', null, panel, 'teacher-milestone-controls');
    const label = node('label', 'Choose a class goal', options);
    const goalPicker = node('select', null, label);
    for (const goal of goals) node('option', goal.title, goalPicker).value = goal.id;
    const status = node('p', '', panel, 'classroom-goal-completion-status');
    status.setAttribute('role', 'status');
    const announcement = node('p', '', panel, 'classroom-goal-completion-announcement');
    announcement.setAttribute('role', 'status');
    const result = node('section', null, panel, 'classroom-goal-completion-result');
    result.setAttribute('aria-labelledby', 'classroomGoalResultTitle');
    result.hidden = true;
    let checking = false;
    goalPicker.addEventListener('change', () => {
        result.hidden = true;
        status.textContent = '';
        announcement.textContent = '';
        check.textContent = 'Check completion';
    });
    const check = button('Check completion', options, async () => {
        if (busy || checking || !panel.isConnected) return;
        const goalId = goalPicker.value;
        const generation = epoch;
        const current = () => generation === epoch && panel.isConnected && selected === classroom.id;
        checking = goalPicker.disabled = check.disabled = true;
        check.textContent = 'Checking…';
        result.hidden = true;
        announcement.textContent = '';
        status.textContent = 'Checking saved quiz results…';
        try {
            const latest = await loadTeacherClass(classroom.id);
            if (!current()) return;
            const goal = latest.assignments.find(item => item.id === goalId && item.status === 'published' && item.assignmentType !== 'targeted-review');
            if (latest.classroom.status !== 'active' || !goal) {
                status.textContent = 'This goal is no longer published. Refresh the classroom to see available goals.';
                return;
            }
            const studentIds = [...new Set(latest.members.map(member => member.userId))];
            if (!studentIds.length) {
                status.textContent = 'No students have joined this class yet.';
                return;
            }
            const records = new Map();
            for (let offset = 0; offset < studentIds.length; offset += 20) {
                const results = await loadTeacherAssignmentProgress(classroom.id, goal, studentIds.slice(offset, offset + 20));
                if (!current()) return;
                for (const entry of results) records.set(entry.userId, entry);
            }
            let completed = 0, unavailable = 0;
            for (const studentId of studentIds) {
                const entry = records.get(studentId);
                if (!entry?.progress || entry.unavailable) unavailable++;
                else if (entry.progress.completed) completed++;
            }
            const total = studentIds.length;
            result.replaceChildren();
            const header = node('div', null, result, 'classroom-goal-completion-heading');
            const summary = node('div', null, header, 'classroom-goal-completion-summary');
            node('h3', goal.title, summary).id = 'classroomGoalResultTitle';
            const headingCount = total === 1
                ? (completed ? 'The student completed this goal' : 'The student has yet to complete this goal')
                : `${completed} of ${total} students completed this goal`;
            const summaryText = unavailable ? `Results available for ${total - unavailable} of ${total} enrolled` : headingCount;
            node('p', summaryText, summary);
            if (!unavailable) {
                const percent = node('div', null, header, 'classroom-goal-completion-rate');
                node('strong', `${Math.round(completed / total * 100)}%`, percent, 'classroom-goal-completion-percent');
                node('span', 'Completion rate', percent);
                const meter = node('progress', null, result, 'teacher-milestone-meter');
                meter.setAttribute('aria-label', 'Class goal completion');
                meter.max = total;
                meter.value = completed;
            }
            const metrics = node('dl', null, result, 'classroom-goal-completion-metrics');
            for (const [state, caption, value] of [['completed', 'Completed', completed], ['pending', 'Not yet completed', total - completed - unavailable], ['unavailable', 'Unavailable', unavailable]]) {
                if (state === 'unavailable' && !unavailable) continue;
                const metric = node('div', null, metrics, `classroom-goal-metric-${state}`);
                const term = node('dt', caption, metric);
                const marker = node('span', null, term);
                marker.setAttribute('aria-hidden', 'true');
                term.prepend(marker);
                node('dd', String(value), metric);
            }
            if (unavailable) node('p', 'The completion rate appears when results are available for all students.', result, 'classroom-goal-completion-note');
            status.textContent = '';
            result.hidden = false;
            announcement.textContent = unavailable ? `${summaryText}. ${completed} completed.` : `${headingCount}.`;
        } catch {
            if (current()) status.textContent = 'Completion could not load. Try checking again.';
        } finally {
            if (current()) {
                checking = goalPicker.disabled = check.disabled = false;
                check.textContent = result.hidden ? 'Check completion' : 'Check again';
            }
        }
    }, false);
    return disclosure;
}

async function openClass(classId,{resetAnnouncementFilter=false}={}) {
    const generation=epoch;
    const sameClassroom = classroomHome && selected === classId;
    const editClassForm = $('editClassForm');
    const keepClassEdits = sameClassroom && formBaselines.has(editClassForm.id) && formSignature(editClassForm) !== formBaselines.get(editClassForm.id);
    const loadedClass = classroomHome || ['announcements','students'].includes(routeName) ? await loadTeacherClass(classId) : null;
    if(generation!==epoch)return;
    if(resetAnnouncementFilter){announcementFilter.value='published';announcementPage=0;}
    if (noticeboardSearch && !sameClassroom) {
        noticeboardSearch.value = '';
        announcementPage = 0;
    }
    for(const kind of ['announcement','assignment']){const notice=$(kind+'SaveNotice');if(notice)notice.hidden=true;}
    assignmentPage=0;
    assignmentFilter.value = 'all';
    $('teacherContentLoading').hidden = false;
    detail = null;
    applyArchiveState();
    for (const kind of sameClassroom ? [] : ['announcement', 'assignment']) {
        $(kind + 'Form').reset(); delete $(kind + 'Form').dataset.recordId;delete $(kind + 'Form').dataset.operationError;
        $(kind + 'Cancel').hidden = true;
    }
    clearStudentReport();
    if(routeName==='students')clearClassReport();
    $('teacherClassDetail').hidden = true;
    const next=loadedClass??await loadTeacherClass(classId);
    if (generation !== epoch) return;
    const changedClass = selected !== classId;
    const switchingClass = changedClass && selected !== null;
    detail = next; selected = classId;
    publicationRefreshNeeded.clear();
    rosterProgress.clear();
    if(routeName==='classes'){
        if (!classroomHome) classManagement.append(classManagement.querySelector('.classroom-workspace'),$('activeClassTools'));
        if (!classroomHome || changedClass) classSettings.open=classSafety.open=false;
    }
    const currentURL = new URL(location.href);
    currentURL.searchParams.set('class', classId);
    if (switchingClass || (changedClass && routeParameters.get('class') !== classId)) {
        currentURL.searchParams.delete('student'); currentURL.searchParams.delete('assignment');
        currentURL.searchParams.delete('search');currentURL.searchParams.delete('rosterPage');for(const key of ['followup','request','fromRequest','fromKind','fromClassRoster','fromClassroom'])currentURL.searchParams.delete(key);
        if (currentURL.hash === '#classLearningSnapshot') currentURL.hash = '';
    }
    history.replaceState(null, '', currentURL.href);
    const c = detail.classroom;
    const keepRosterOpen = classroomHome && !changedClass && !!classroomManagementGroup.querySelector('.classroom-membership[open]');
    const invitation = $('activeClassTools').querySelector('.teacher-invitation');
    const keepInvitationOpen = classroomHome && !changedClass && invitation.open;
    if (classroomHome && changedClass) classroomSettingsPanel.open = false;
    classOverview.replaceChildren();
    const identity=node('header',null,classOverview,'active-room-identity');node('span',c.name.trim().slice(0,1).toLocaleUpperCase(),identity,'active-room-emblem').setAttribute('aria-hidden','true');const identityCopy=node('div',null,identity);node('span',c.status==='active'?'ACTIVE CLASSROOM':'ARCHIVED CLASSROOM',identityCopy,'eyebrow');node('h2',classroomDetailPage?'Classroom overview':c.name,identityCopy);
    if (c.description && !classroomHome) node('p',c.description,classOverview,'teacher-note');
    const classStats=node('div',null,classOverview,'teacher-class-stats');
    for (const [value, label, icon, destination] of [
        [detail.members.length, classroomHome ? 'Enrolled students' : 'Joined students', navigationIcons.students, 'roster'],
        [detail.assignments.filter(a => a.status === 'published').length, classroomHome ? 'Published activities' : 'Learning activities', navigationIcons.assignments, 'assignments'],
        [detail.announcements.filter(a => a.status === 'published').length, 'Announcements', navigationIcons.announcements, 'announcements']
    ]) {
        const linked = classroomHome && (c.status === 'active' || destination !== 'roster');
        const stat = node(linked ? 'a' : 'div', null, classStats);
        node('strong', String(value), stat);
        node('span', label, stat, 'classroom-stat-label');
        if (linked) {
            if (destination === 'roster') {
                stat.href = classroomURL(classId) + '#classroomRosterTitle';
                stat.addEventListener('click', event => {
                    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    const roster = classroomManagementGroup.querySelector('.classroom-membership');
                    if (!roster) return;
                    event.preventDefault();
                    if (!busy) openProgressSection(roster);
                });
            } else {
                stat.href = classroomToolURL(classId, destination);
                stat.addEventListener('click', event => followClassroomToolLink(event, stat));
            }
        }
        if (classroomHome) {
            const glyph = node('span', null, stat, 'classroom-stat-icon');
            glyph.setAttribute('aria-hidden', 'true');
            addAccountIcon(glyph, icon);
        }
    }
    if (classroomHome) {
        identity.remove();
        const intro = document.querySelector('.teacher-intro');
        intro.dataset.classroomStatus = c.status;
        intro.querySelector('.eyebrow').textContent = c.status === 'archived' ? 'Archived classroom' : 'Active classroom';
        $('classroomHeroStats')?.remove();
        classStats.id = 'classroomHeroStats';
    }
    if (joinRequestsPage) {
        identity.remove();
        classOverview.querySelector(':scope > .teacher-note')?.remove();
        classStats.replaceChildren(classStats.firstElementChild);
        if (c.status === 'active') renderJoinRequests([c], classOverview, classStats.querySelector('strong'));
        else node('p', 'Restore this class before reviewing join requests.', classOverview, 'teacher-note');
    } else if (classroomDetailPage && c.status === 'archived') {
        const notice = node('div', null, null, 'classroom-welcome');
        node('p', 'This classroom is archived. Restore it to invite students or publish activities and announcements.', notice);
        if (classroomHome) {
            const settings = node('a', 'Open Classroom settings', notice, 'classroom-roster-progress');
            settings.href = classroomURL(classId) + '#classroomSettingsTitle';
            settings.addEventListener('click', event => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || busy) return;
                event.preventDefault();
                openProgressSection(classroomSettingsPanel);
            });
        }
        classStats.before(notice);
    }
    const archivedClassroom=classroomDetailPage&&c.status==='archived';
    const tools = classroomHome ? node('section', null, classOverview, 'classroom-teaching-tools') : classOverview;
    const toolsHeading = node(classroomHome ? 'h2' : 'h3',archivedClassroom?'Class records':classroomHome?'Classroom tools':'Teach and support this class',tools,'active-room-tools-label');
    if (classroomHome) {
        toolsHeading.id = 'classroomToolsHeading';
        tools.setAttribute('aria-labelledby', toolsHeading.id);
    }
    const classActions=node('div',null,tools,'teacher-actions active-room-actions');
    for(const [label,description,destination,parameters] of [
        ['Learning activities',archivedClassroom?'View saved class goals and reviews.':'Assign missions and plan reviews.','assignments',{}],
        ['Announcements',archivedClassroom?'View saved classroom announcements.':'Post class updates and reminders.','announcements',{}],
        ['Student support','Answer questions and review explanations.','students',{followup:'help'}]
    ]){
        if(archivedClassroom&&destination==='students')continue;
        const control=button('',classActions,async()=>{
            if (classroomHome) {
                if (busy) return;
                openClassroomToolURL(classroomToolURL(classId, parameters.followup ? 'support' : destination));
                return;
            }
            if(parameters.followup){
                if(!(await allowDiscard()))return;
                location.assign(classroomSupportURL(classId,parameters.followup));
            }else await tab(destination,parameters);
        });
        control.dataset.classroomTool=destination;
        const emblem=node('span',null,control,'active-room-action-icon');
        emblem.setAttribute('aria-hidden','true');
        addAccountIcon(emblem,navigationIcons[destination]);
        const copy=node('span',null,control,'active-room-action-copy');
        const title = node('strong', label, copy);
        const detailText = node('span', description, copy);
        const arrow = node('span', classroomHome ? null : '→', control, 'active-room-action-arrow');
        arrow.setAttribute('aria-hidden', 'true');
        if (classroomHome) {
            title.id = `classroomTool-${destination}-label`;
            detailText.id = `classroomTool-${destination}-description`;
            control.setAttribute('aria-labelledby', title.id);
            control.setAttribute('aria-describedby', detailText.id);
            addAccountIcon(arrow, 'M5 12h14m-6-6 6 6-6 6');
        }
    }
    if (classroomHome) document.querySelector('.teacher-intro').append(classStats);
    if(classroomManagementGroup){
        classroomManagementGroup.dataset.lifecycle = c.status;
        classroomManagementGroup.querySelectorAll('.classroom-membership, .classroom-milestones').forEach(panel => panel.remove());
        if(c.status==='active'){
            const roster = renderClassroomMembership(classroomManagementGroup, classId, detail, keepRosterOpen || location.hash === '#classroomRosterTitle');
            const milestones = renderClassMilestones(classroomManagementGroup,detail);
            $('activeClassTools').before(roster);
            if (milestones) $('activeClassTools').before(milestones);
        }
    }
    invitation.open = routeName === 'classes' && c.status === 'active' &&
        (keepInvitationOpen || location.hash === '#activeClassTools' || (!classroomHome && !detail.members.length));
    for(const card of document.querySelectorAll('.teacher-class-card[data-class-id]')){card.dataset.selected='false';}
    $('teacherClassPickerLabel').textContent = `${c.name} · ${c.status === 'archived' ? 'Archived' : 'Active'} · Change class`;
    classPicker.open = routeName === 'classes';
    $('selectedClassTitle').textContent = c.name;
    $('classState').textContent = c.status === 'archived' ? 'Archived class' : 'Active class';
    const savedSection = gradeFiveSectionFromName(c.name);
    const editName = $('editClassName');
    if (!keepClassEdits) editName.value = savedSection ?? c.name;
    editName.maxLength = savedSection === null ? 100 : gradeFiveSectionLimit;
    editName.closest('label').firstChild.textContent = savedSection === null ? 'Class name' : 'Section name (Grade 5)';
    if (!keepClassEdits) $('editClassDescription').value = c.description || '';
    if (classroomHome) {
        editName.setCustomValidity('');
        updateClassroomDescriptionCount();
        if (location.hash === '#classroomSettingsTitle') classroomSettingsPanel.open = true;
        if (changedClass || c.status === 'archived') {
            classSettings.open = c.status === 'active';
            classSafety.open = true;
        }
    }
    const inviteClassName = invitation.querySelector('.invite-class-name');
    if (inviteClassName) inviteClassName.textContent = c.name;
    const inviteTitle = invitation.querySelector('.invite-title-copy > strong');
    if (inviteTitle) inviteTitle.textContent = 'Invite students to ' + c.name;
    $('rosterCount').textContent = `${detail.members.length} joined ${detail.members.length === 1 ? 'student' : 'students'}`;
    if(routeName==='classes'){
        (await tab('classes'));applyArchiveState();
        if (!sameClassroom) rememberEdits(['editClassForm','announcementForm','assignmentForm']);
        else if (!keepClassEdits) rememberEdits(['editClassForm']);
        return;
    }
    if(routeName==='announcements'){
        renderPublications('announcement');renderAnnouncementRecipients();renderAnnouncementPreview();(await tab('announcements'));applyArchiveState();rememberEdits(['editClassForm','announcementForm','assignmentForm']);return;
    }
    const rosterURL=new URL(location.href);
    rosterQuery=routeName==='students'?(rosterURL.searchParams.get('search')||'').slice(0,200).trim().toLocaleLowerCase():'';
    const requestedPage=Number(rosterURL.searchParams.get('rosterPage'));
    rosterPage=routeName==='students'&&Number.isSafeInteger(requestedPage)&&requestedPage>=0?Math.min(requestedPage,Math.max(0,Math.ceil(detail.members.length/20)-1)):0;
    $('rosterSearchForm').reset();$('rosterSearch').value=rosterQuery;$('rosterSearchStatus').textContent='';names.clear();rosterAvatarIds.clear();await loadRosterNames();
    if(rosterQuery&&detail.classroom.status==='active')for(let offset=0;offset<detail.members.length;offset+=20){
        const ids=detail.members.slice(offset,offset+20).map(m=>m.userId).filter(id=>!names.has(id));
        if(ids.length&&!(await loadRosterIdentities(classId,ids)))return;
    }
    rosterPage=Math.min(rosterPage,Math.max(0,Math.ceil(visibleMembers().length/20)-1));
    if (generation !== epoch) return;
    renderRoster(); renderPublications('announcement'); renderPublications('assignment'); renderOverview();renderAssignmentRecipients(); renderAssignmentPreview(); renderAnnouncementRecipients();renderAnnouncementPreview();
    document.querySelectorAll('#teacherClasses button').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.classId === classId)));
    (await tab(activeTab)); applyArchiveState();
    rememberEdits(['editClassForm', 'announcementForm', 'assignmentForm']);
}
async function loadRosterNames() {
    if (detail.classroom.status !== 'active') return;
    const ids=detail.members.slice(rosterPage*20,(rosterPage+1)*20).map(member=>member.userId).filter(id=>!names.has(id));
    if(!ids.length)return;
    await loadRosterIdentities(selected,ids);
}
async function loadRosterIdentities(classId,ids){
    const generation=epoch;
    const results=await loadTeacherRosterNames(classId,ids,{includeAvatar:routeName==='students'});
    if(generation!==epoch||selected!==classId)return false;
    for (const item of results) {
        if (item.name) names.set(item.userId,item.name);
        else names.delete(item.userId);
        if(Object.hasOwn(item,'avatarId'))rosterAvatarIds.set(item.userId,item.avatarId);
    }
    return true;
}
function visibleMembers() {
    return detail.members.filter(member => !rosterQuery || (names.get(member.userId) || '').toLocaleLowerCase().includes(rosterQuery));
}
function renderMembershipActions(parent, roster, member, studentName) {
    const record = detail;
    const {userId} = member;
    const management = node('details', null, parent, 'teacher-member-management');
    const more = node('summary', 'Manage access', management);
    more.setAttribute('aria-label', 'Manage access for ' + studentName);
    management.addEventListener('toggle', () => {
        if (management.open) for (const other of roster.querySelectorAll('.teacher-member-management[open]')) {
            if (other !== management) other.open = false;
        }
    });
    const remove = button('Remove from class', management, async () => {
        if (busy || detail !== record || !(await allowDiscard()) || detail !== record) return;
        const classroom = record?.classroom;
        if (!classroom || !(await appConfirm(`Remove ${studentName} from ${classroom.name}? This ends their access to class activities, announcements, and feedback. Their personal progress and rewards stay saved.`, {title:'Remove student'}))) return;
        if (detail !== record || !management.isConnected || busy) return;
        await runClassroomChange(
            () => removeTeacherClassMember(classroom.id, userId, member.joinedAt ?? null),
            'Student removed from this class. Personal learning progress and rewards were preserved.'
        );
        if (!pendingClassroomChange && selected === classroom.id) $('classroomRosterTitle')?.focus();
    });
    remove.classList.add('teacher-remove-member');
    remove.setAttribute('aria-label', 'Remove ' + studentName + ' from this class');
}
function rosterMissionSummary(progress){
    return {...missionProgressSummary(progress,missions),xp:missionRewardSummary({progress},missions).total};
}
async function fillRosterProgress(rows){
    const classDetail=detail;
    const missing=rows.map(row=>row.dataset.userId).filter(id=>!rosterProgress.has(id));
    if(missing.length){
        const batch=loadTeacherMissionProgressBatch(classDetail.classroom.id,missing).catch(()=>[]);
        missing.forEach((id,index)=>rosterProgress.set(id,batch.then(results=>{
            const result=results[index];
            return result?.status==='fulfilled'?rosterMissionSummary(result.value):null;
        })));
    }
    const results=await Promise.all(rows.map(row=>rosterProgress.get(row.dataset.userId)));
    if(detail!==classDetail||!rows[0]?.isConnected)return;
    rows.forEach((row,index)=>{
        const summary=results[index];
        const completion=row.querySelector('.roster-mission-count');
        const recent=row.querySelector('.roster-last-completion');
        row.dataset.progressState=summary?'ready':'unavailable';
        completion.replaceChildren();
        recent.replaceChildren();
        if(!summary||!summary.total){
            completion.textContent=summary?'No missions available':'Unavailable';
            recent.textContent='–';
            return;
        }
        const ratio=node('strong',String(summary.completed),completion,'roster-progress-ratio');
        node('span',' / '+summary.total,ratio);
        const bar=node('progress',null,completion,'roster-progress-bar');
        bar.max=summary.total;
        bar.value=summary.completed;
        if(summary.xp>0)node('span',summary.xp.toLocaleString('en-PH')+' XP',ratio,'roster-mission-xp');
        bar.setAttribute('aria-hidden','true');
        if(summary.lastCompletion){
            const stamp=new Date(summary.lastCompletion);
            node('time',rosterCompletionDate.format(stamp),recent).dateTime=stamp.toISOString();
        }else recent.textContent=summary.completed?'Date unavailable':'None yet';
    });
    const unavailable=results.filter(result=>!result).length;
    rosterProgressStatus.textContent=unavailable?'Progress could not load for '+unavailable+' '+(unavailable===1?'student.':'students.'):'';
    rosterProgressMessage.hidden=!unavailable;
}
async function openRosterReport(member,studentName,reportButton,showProgress){
    const focusWasOnRow=document.activeElement===reportButton;
    await task(async()=>{
        if(!(await allowDiscard()))return;
        const currentClass=detail;
        const generation=epoch,classId=selected;
        const report=await loadIndividualLearningReport(classId,member.userId);
        if(generation!==epoch||detail!==currentClass)return;
        const name=[report.profile?.firstName,report.profile?.middleName,report.profile?.lastName,report.profile?.nameSuffix].filter(Boolean).join(' ')||studentName||'Student';
        names.set(member.userId,name);
        if(showProgress){
            if(report.profile)rosterAvatarIds.set(member.userId,report.profile.avatarId||null);
            rosterProgress.set(member.userId,Promise.resolve(rosterMissionSummary(report.progress)));
        }
        await renderReport(name,report);
    });
    if(focusWasOnRow&&reportButton.isConnected&&document.activeElement===document.body)reportButton.focus({preventScroll:true});
}
async function checkClassSupport(){
    if(checkInRefresh.disabled||!detail||checkInPanel.hidden)return;
    const run=++checkInRun,record=detail,classId=record.classroom.id,generation=epoch;
    const current=()=>run===checkInRun&&record===detail&&generation===epoch&&selected===classId;
    checkInRefresh.disabled=true;
    checkInCount.textContent='';checkInPanel.dataset.state='loading';
    checkInList.replaceChildren();
    checkInStatus.textContent='Checking class membership…';
    try{
        const {members}=await loadTeacherClassRoster(classId);
        if(!current())return;
        const matches=[],now=Date.now();
        let incomplete=0;
        for(let i=0;i<members.length;i+=4){
            const group=members.slice(i,i+4);
            const results=await loadStudentCheckIns(classId,group.map(m=>m.userId));
            if(!current())return;
            group.forEach((member,index)=>{
                const {attempts,feedback}=results[index]?.value||{};
                if(!attempts||!feedback)incomplete++;
                const signal=studentCheckIn(missions,attempts||[],feedback||[],now);
                if(signal)matches.push({member,signal});
            });
            checkInStatus.textContent='Checked '+(i+group.length)+' of '+members.length+' students…';
        }
        const missing=matches.map(x=>x.member.userId).filter(id=>!names.has(id));
        for(let i=0;i<missing.length;i+=20){
            const profiles=await loadTeacherRosterNames(classId,missing.slice(i,i+20));
            if(!current())return;
            for(const profile of profiles)if(profile.name)names.set(profile.userId,profile.name);
        }
        matches.sort((a,b)=>a.signal.priority-b.signal.priority||b.signal.at-a.signal.at);
        checkInPanel.dataset.state=incomplete?'partial':matches.length?'ready':'empty';
        if(matches.length)checkInCount.textContent=String(matches.length);
        checkInStatus.textContent=(matches.length?matches.length+' of '+members.length+' may need support. Select a student to open their report.':
            incomplete?'No matches in the available records.':'No current help requests or recent missed goals found.')+
            (incomplete?' Incomplete records for '+incomplete+' of '+members.length+'. Check again to retry.':'');
        for(const {member,signal} of matches){
            const name=names.get(member.userId)||'Student account '+member.userId.slice(-8);
            const link=button(null,checkInList,()=>openRosterReport(member,name,link,true));
            link.dataset.priority=String(signal.priority);
            const initials=name.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join('').toLocaleUpperCase();
            node('span',initials,link,'check-in-initials').setAttribute('aria-hidden','true');
            const copy=node('span',null,link,'check-in-copy');
            node('strong',name,copy);
            node('span',signal.title+(signal.additional?' + '+signal.additional+' more':''),copy);
            const evidence=node('span',null,link,'check-in-evidence');
            const reason=node('span',signal.reason,evidence,'check-in-reason');
            addAccountIcon(reason,signal.priority===0?'M4 4h16v12H9l-5 4ZM8 9h8m-8 3h4':'M5 4h14v16H5ZM9 9h6m-6 4h4');
            if(signal.at&&Number.isFinite(signal.at)&&signal.at<=now){
                const when=new Date(signal.at);
                node('time',rosterCompletionDate.format(when),evidence).dateTime=when.toISOString();
            }
            node('span','›',link,'check-in-arrow').setAttribute('aria-hidden','true');
        }
    }catch{
        if(current()){
            checkInPanel.dataset.state='partial';checkInCount.textContent='';checkInList.replaceChildren();
            checkInStatus.textContent='The class check could not finish. Check again to retry.';
        }
    }finally{if(run===checkInRun)checkInRefresh.disabled=false;}
}
function renderRoster() {
    if(routeName==='students'&&selected){const url=new URL(location.href);if(rosterQuery)url.searchParams.set('search',rosterQuery);else url.searchParams.delete('search');if(rosterPage)url.searchParams.set('rosterPage',String(rosterPage));else url.searchParams.delete('rosterPage');history.replaceState(null,'',url.href);}
    const root = $('teacherRoster'); root.replaceChildren();
    rosterProgressMessage.hidden=true;
    rosterProgressStatus.textContent='';
    const canViewReports=detail.classroom.status==='active'&&detail.members.length>0;
    studentListScope.hidden=!canViewReports;
    checkInPanel.hidden=routeName!=='students'||!canViewReports;
    if(checkInClass!==detail||checkInPanel.hidden){
        checkInRun++;checkInClass=detail;checkInPanel.open=false;checkInCount.textContent='';delete checkInPanel.dataset.state;
        checkInStatus.textContent='';checkInList.replaceChildren();checkInRefresh.disabled=false;
    }
    updateSnapshotVisibility();
    if(routeName==='students')$('clearRosterSearch').hidden=!rosterQuery;
    $('rosterSearchForm').hidden=!canViewReports;
    if (detail.classroom.status !== 'active') {
        $('rosterSearchStatus').textContent = '';
        const empty=node('div',null,root,'progress-roster-empty');
        node('h3','This classroom is archived',empty);
        node('p','Restore this class to open student reports.',empty,'teacher-note');
        node('a','Open classroom settings',empty,'progress-open-class').href=classroomURL(selected);
        return;
    }
    if (!detail.members.length) {
        const empty=node('div',null,root,'progress-roster-empty');
        node('h3','Your class is ready for its first student',empty);
        node('p','Share the invitation code so students can join from My Class.',empty,'teacher-note');
        node('a','Invite students to this classroom',empty,'progress-open-class').href=classroomURL(selected);
    }
    const members = visibleMembers();
    if (rosterQuery) {
        const unavailable = detail.members.filter(member => !names.has(member.userId)).length;
        $('rosterSearchStatus').textContent = `${members.length} matching ${members.length === 1 ? 'student' : 'students'}.` + (unavailable ? ` ${unavailable} names could not be loaded. Search again to retry.` : '');
        if (!members.length) {
            const empty=node('div',null,root,'progress-roster-empty');
            node('h3','No matching students',empty);
            node('p','Try part of a name or clear the search to see the full class.',empty,'teacher-note');
        }
    }
    if (members.length > 20) {
        const navigation=node('nav',null,root,'progress-roster-pagination');navigation.setAttribute('aria-label','Student list pages');
        node('p', `Students ${rosterPage * 20 + 1}–${Math.min((rosterPage + 1) * 20, members.length)} of ${members.length}`, navigation);
        const actions = node('div', null, navigation, 'teacher-actions');
        const change = async delta => {
            let pageNotice;
            await task(async () => {
                const previousPage=rosterPage;
                rosterPage+=delta;
                try {
                    if(!rosterQuery)await loadRosterNames();
                } catch(error) {
                    rosterPage=previousPage;
                    throw error;
                }
                renderRoster();
                pageNotice=root.querySelector('.progress-roster-pagination p');
            });
            if(pageNotice?.isConnected){
                pageNotice.tabIndex=-1;
                pageNotice.focus();
            }
        };
        if (rosterPage > 0) button('Previous Students', actions, () => change(-1));
        if ((rosterPage + 1) * 20 < members.length) button('Next Students', actions, () => change(1));
    }
    if (!members.length)return;
    const showProgress=routeName==='students';
    const wrap = node('div', null, root, 'teacher-table-wrap teacher-roster-table');
    wrap.classList.toggle('roster-with-progress',showProgress);
    const roster = node('table', null, wrap);
    node('caption',showProgress?'Joined students, saved mission progress and learning reports':'Joined students and learning reports',roster);
    const headings = node('tr', null, node('thead', null, roster));
    const progressColumns=['Missions completed','Last completion','Joined class'];
    for(const heading of ['Student',...(showProgress?progressColumns:['Actions'])])node('th',heading,headings).scope='col';
    const rows = node('tbody', null, roster);
    const portraits=[];
    members.slice(rosterPage * 20, (rosterPage + 1) * 20).forEach(member => {
        const row = node('tr', null, rows);
        row.dataset.userId=member.userId;row.dataset.reportOpen=String($('studentReport').dataset.userId===member.userId&&!!$('studentReport').children.length);
        const identity = node('td', null, row);
        const studentName=names.get(member.userId);
        const openReport=()=>openRosterReport(member,studentName,reportButton,showProgress);
        const identityWrap=showProgress?button(null,identity,openReport):node('div',null,identity);
        identityWrap.classList.add('teacher-roster-identity');
        const initials=studentName?.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join('').toLocaleUpperCase()||'S';
        const portrait=node('span',initials,identityWrap,'teacher-roster-avatar teacher-student-portrait');
        portrait.setAttribute('aria-hidden','true');
        portrait.dataset.tone=String([...member.userId].reduce((n,c)=>n+c.charCodeAt(0),0)%3);
        portraits.push({userId:member.userId,element:portrait,avatarId:rosterAvatarIds.get(member.userId)});
        const identityCopy=node(showProgress?'span':'div',null,identityWrap,'roster-name-copy');
        node('strong',studentName||'Name unavailable',identityCopy);
        if(!studentName)node('small','Account '+member.userId.slice(-8),identityCopy,'roster-account-reference');
        let reportButton=identityWrap;
        if(showProgress){
            row.classList.add('roster-report-row');
            row.addEventListener('click',event=>{
                if(!event.target.closest('button,a')&&!window.getSelection()?.toString())identityWrap.click();
            });
            const missionCell=node('td',null,row,'roster-progress-cell');
            node('span',progressColumns[0],missionCell,'roster-mobile-label').setAttribute('aria-hidden','true');
            node('span','Loading…',missionCell,'roster-mission-count');
            const recentCell=node('td',null,row,'roster-progress-cell');
            node('span',progressColumns[1],recentCell,'roster-mobile-label').setAttribute('aria-hidden','true');
            node('span','Loading…',recentCell,'roster-last-completion');
            const joinedCell=node('td',null,row,'roster-progress-cell roster-joined-cell');
            const joinedCopy=node('span',null,joinedCell,'roster-joined-copy');
            node('span',progressColumns[2],joinedCopy,'roster-mobile-label').setAttribute('aria-hidden','true');
            const joined=member.joinedAt?.toMillis?.();
            if(Number.isFinite(joined)&&joined>0&&joined<=Date.now()){
                const dateJoined=new Date(joined);
                node('time',rosterCompletionDate.format(dateJoined),joinedCopy).dateTime=dateJoined.toISOString();
            }else node('span','Unavailable',joinedCopy);
            const arrow=node('span',null,joinedCell,'roster-report-chevron');
            arrow.setAttribute('aria-hidden','true');
            addAccountIcon(arrow,'m9 6 6 6-6 6');
        }else{
            const actions=node('div',null,node('td',null,row),'roster-row-actions');
            reportButton=button('View report',actions,openReport);
            renderMembershipActions(actions,root,member,studentName||'account '+member.userId.slice(-8));
        }
        reportButton.setAttribute('aria-label', 'View learning report for ' + (studentName || 'account ' + member.userId.slice(-8)));
        reportButton.dataset.reportOpen=member.userId;reportButton.setAttribute('aria-controls','studentReport');reportButton.setAttribute('aria-expanded',row.dataset.reportOpen);
    });
    if(showProgress){
        showTeacherStudentPortraits(selected,portraits);
        void fillRosterProgress([...rows.rows]);
    }
}
$('rosterSearchForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form=event.currentTarget;
    const focusTarget=form.contains(document.activeElement)?document.activeElement:null;
    if(busy||!(await allowDiscard()))return;
    await task(async () => {
        if (!detail || detail.classroom.status !== 'active') return;
        const generation = epoch, classId = selected;
        const query = $('rosterSearch').value.trim().toLocaleLowerCase();
        if (query) for (let offset = 0; offset < detail.members.length; offset += 20) {
            const ids = detail.members.slice(offset, offset + 20).map(member => member.userId).filter(id => !names.has(id));
            if (!ids.length) continue;
            message(`Loading student names: ${Math.min(offset + 20, detail.members.length)} of ${detail.members.length}...`);
            if(!(await loadRosterIdentities(classId,ids)))return;
        }
        rosterQuery = query; rosterPage = 0; clearStudentReport();
        if (!query) { $('rosterSearchStatus').textContent = ''; await loadRosterNames(); }
        if (generation === epoch) renderRoster();
    });
    if(focusTarget&&document.activeElement===document.body&&!form.hidden)focusTarget.focus({preventScroll:true});
});
$('clearRosterSearch').addEventListener('click', async () => {
    if(!(await allowDiscard()))return;
    const search=$('rosterSearch');
    search.value='';search.focus();rememberEdits();$('rosterSearchForm').requestSubmit();
});
function table(parent, caption, headings, rows) {
    const wrap = node('div', null, parent, 'teacher-table-wrap'), table = node('table', null, wrap);
    node('caption', caption, table);
    const head = node('tr', null, node('thead', null, table));
    headings.forEach(label => node('th', label, head).scope = 'col');
    const body = node('tbody', null, table);
    rows.forEach(values => { const row = node('tr', null, body); values.forEach(value => node('td', String(value), row)); });
    return wrap;
}
const rewardIcons={
    xp:'M12 2l3 6.3 7 1-5 4.9 1.2 7L12 18l-6.2 3.2 1.2-7-5-4.9 7-1Z',
    first:'M14 2 4 14h7l-1 8 10-12h-7Z',
    perfect:'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2v2q0 5 5 5m11-7h4v2q0 5-5 5m-5 3v6m-5 0h10'
};
function rewardLabel(parent,kind,text){
    const label=node('span',text,parent,'reward-'+kind);
    addAccountIcon(label,rewardIcons[kind]);
    return label;
}
function renderAttemptReward(parent,attempt){
    const reward=quizReward(attempt);
    if(!reward?.total)return;
    const line=node('span',null,parent,'teacher-attempt-xp');
    rewardLabel(line,'xp','+'+reward.total+' XP total');
    if(reward.firstTry)rewardLabel(line,'first','First try +'+reward.firstTry);
    if(reward.perfect)rewardLabel(line,'perfect','Perfect score +'+reward.perfect);
}
function reportRecordTable(parent,caption,headings,rows,quizAttempts){
    const pageSize=10;
    const body=node('div',null,parent,'report-record-table');
    let page=0;
    let status;
    const render=()=>{
        const offset=page*pageSize;
        body.replaceChildren();
        const wrap=table(body,caption,headings,rows.slice(offset,offset+pageSize));
        const grid=wrap.querySelector('table');
        grid.setAttribute('role','table');
        for(const edge of grid.querySelectorAll('thead,tbody'))edge.setAttribute('role','rowgroup');
        for(const row of grid.rows)row.setAttribute('role','row');
        for(const head of grid.querySelectorAll('th'))head.setAttribute('role','columnheader');
        for(const cell of grid.querySelectorAll('td')){
            cell.setAttribute('role','cell');
            const value=node('span',cell.textContent,null,'report-record-cell-value');
            const label=node('span',headings[cell.cellIndex],null,'report-record-cell-label');
            label.setAttribute('aria-hidden','true');
            cell.replaceChildren(label,value);
            if(quizAttempts && cell.cellIndex===0)renderAttemptReward(value,quizAttempts[offset+cell.parentElement.sectionRowIndex]);
        }
        if(status)status.textContent=(offset+1)+'–'+Math.min(offset+pageSize,rows.length)+' of '+rows.length+' records';
    };
    if(rows.length>pageSize){
        const paging=node('div',null,parent,'report-record-paging');
        status=node('p',null,paging);
        status.setAttribute('role','status');
        status.tabIndex=-1;
        const controls=node('div',null,paging);
        const move=offset=>{
            page+=offset;
            render();
            previous.hidden=page===0;
            next.hidden=(page+1)*pageSize>=rows.length;
            status.focus({preventScroll:true});
            body.scrollIntoView({block:'start',behavior:reportScrollBehavior()});
        };
        const previous=button('Previous',controls,()=>move(-1));
        const next=button('Next',controls,()=>move(1));
        previous.hidden=true;
    }
    render();
}
function reportRecordPanel(parent,title,description,className){
    const panel=node('details',null,parent,className+' report-record-panel');
    const summary=node('summary',null,panel);
    node('strong',title,summary);
    node('span',description,summary);
    return panel;
}
function loadIndividualLearningReport(classId,userId){
    return loadTeacherStudent(classId,userId,{includeStory:true,includeClassActivities:true});
}
function reportReturnDestination(classId,userId,params){
    const kind=params.get('fromKind'),request=params.get('fromRequest');
    if(request&&['help','explanation'].includes(kind)){
        return {label:'Back to student request',href:classroomSupportURL(classId,kind,request)};
    }
    if(params.get('fromClassRoster')==='1'){
        const url=new URL(classroomURL(classId));
        url.searchParams.set('rosterStudent',userId);
        return {label:'Back to class roster',href:url.href};
    }
    return null;
}
function reportScrollBehavior(){
    return matchMedia('(prefers-reduced-motion: reduce)').matches||document.body.classList.contains('lakbay-reduce-motion')?'instant':'smooth';
}
async function focusTeacherGuidance(root,missionId){
    const form=root.querySelector('#teacherFeedbackForm'),panel=form?.closest('.teacher-report-tool');
    if(!form||!panel)return;
    const select=form.elements.namedItem('missionId'),body=form.elements.namedItem('body');
    if(select?.value&&select.value!==missionId&&body?.value.trim()&&!(await appConfirm('Use your unsent guidance for this different mission? Cancel to finish the original message. Your text will be kept.')))return;
    panel.open=true;if(select){select.value=missionId;select.dispatchEvent(new Event('change',{bubbles:true}));}
    panel.scrollIntoView({block:'center',behavior:reportScrollBehavior()});body?.focus({preventScroll:true});
}
async function prepareEvidenceReview(classId,userId,missionId,topic=''){
    if(!hasAssignmentBoard||selected!==classId||detail?.classroom.status!=='active'||!detail.members.some(member=>member.userId===userId))throw Error('This student is no longer available in the selected class. Refresh the class before planning a review.');
    const mission=missions.find(item=>item.id===missionId);if(!mission)throw Error('This mission is no longer available. Choose an available lesson.');
    const hasTopic=topic&&mission.reviewTopics?.some(item=>item.key===topic);
    if(!(await allowDiscard()))return;
    const generation=epoch,form=$('assignmentForm');form.reset();delete form.dataset.recordId;delete form.dataset.expectedPublicationVersion;
    assignmentRecipient.value=classId;$('assignmentMission').value=missionId;assignmentPurpose.value='targeted-review';reviewTargets.clear();reviewTargets.add(userId);reviewPage=Math.floor(detail.members.findIndex(member=>member.userId===userId)/20);syncReviewTargets();renderReviewFocus();reviewTopic.value=hasTopic?topic:'';form.elements.namedItem('status').value='draft';
    await renderReviewTargets();if(generation!==epoch||selected!==classId)return;
    renderAssignmentPreview();form.dispatchEvent(new Event('input',{bubbles:true}));openAssignmentComposer();
    const notice=$('assignmentReviewHandoff');
    notice.hidden=false;
    notice.textContent=topic&&!hasTopic
        ?'This quiz topic has no linked lesson scene. Review the whole lesson or choose an available focus.'
        :'The student and mission are selected. Add your guidance and check the review before publishing.';
}
function renderStudentEncounter(anchor, catalog, checkpoints, signals, storyRecords, showMission) {
    const byId = new Map(catalog.map(mission => [mission.id, mission]));
    const missionTitle = id => byId.get(id)?.title || byId.get(id)?.name || id;
    const {record:story,tied:storyTie}=mostRecentDatedEvidence([...checkpoints.values()]
        .filter(record=>byId.has(record.missionId)&&byId.get(record.missionId).chapterId===record.chapterId&&record.checkpoint?.current?.title),record=>record.updatedAt);
    const {record:quiz,tied:quizTie}=mostRecentDatedEvidence(signals.attempts
        .filter(attempt=>validReportScore(attempt.score)),attempt=>attempt.completedAt);
    const panel = node('section', null, null, 'student-encounter');
    const title = node('h4', 'Recent learning', panel);
    title.id = 'studentEncounterHeading';
    panel.setAttribute('aria-labelledby', title.id);
    const grid = node('div', null, panel, 'student-encounter-grid');
    const storyCard = node('div', null, grid, 'student-encounter-card');
    node('h5', 'Latest classroom story checkpoint', storyCard);
    if (story) {
        const {current, total, completed, part, parts} = story.checkpoint;
        node('p', missionTitle(story.missionId), storyCard, 'student-encounter-mission');
        node('p', 'Scene ' + current.number + ' of ' + total + ' · ' + current.title +
            (part && parts > 1 ? ' · Part ' + part + ' of ' + parts : ''), storyCard);
        node('p', (completed ? 'Story finished' : 'Story in progress') + ' · ' + date(story.updatedAt), storyCard, 'teacher-note');
        button('View story progress', storyCard, () => showMission(story.missionId));
    } else {
        node('p', storyRecords === null ? 'Story checkpoints are unavailable. Reopen the report to try again.'
            : storyTie?'Several checkpoints share the latest timestamp. See individual checkpoints under Mission evidence.'
            : 'No dated story checkpoint for this classroom yet.', storyCard);
    }
    const quizCard = node('div', null, grid, 'student-encounter-card');
    node('h5', 'Latest dated quiz score', quizCard);
    if (quiz) {
        node('p', missionTitle(quiz.missionId) + ' · ' + quiz.score + '%', quizCard, 'student-encounter-mission');
        node('p', date(quiz.completedAt), quizCard, 'teacher-note');
        const topics=quizReviewTopics(quiz);
        if (signals.review.includes(quiz) && topics.length) {
            node('p', 'Topics flagged by this quiz: ' + topics.map(topic=>topic.replace(/[-_]+/g, ' ')).join(', '), quizCard);
        }
        button('View quiz history', quizCard, () => showMission(quiz.missionId, true));
    } else {
        node('p',quizTie?'Several quiz scores share the latest timestamp. Open Learning history to see them.':'No dated quiz score for a current mission yet.',quizCard);
    }
    anchor.after(panel);
}
function validReportScore(value){return Number.isFinite(value)&&value>=0&&value<=100;}
function datedQuizTime(attempt, now){
    const time=attempt.completedAt?.toMillis?.();
    return Number.isFinite(time)&&time>0&&time<=now?time:0;
}
function renderStudentLearningJourney(root,name,report,snapshot,support,signals) {
    const catalog=[...missions].sort((a,b)=>(a.chapterOrder??999)-(b.chapterOrder??999)||(a.order??999)-(b.order??999));
    const checkpoints = new Map((report.storyCheckpoints || []).map(record => [record.missionId, record]));
    const reviewIds=new Set(signals.review.map(a=>a.missionId));
    const completedIds=new Set(catalog.filter(m=>report.progress.some(p=>p.missionId===m.id&&p.chapterId===m.chapterId&&p.completed===true)).map(m=>m.id));
    const hero=node('header',null,null,'learning-profile');
    const avatar=node('span',name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>Array.from(part)[0]).join(''),hero,'learning-profile-avatar teacher-student-portrait');avatar.setAttribute('aria-hidden','true');
    const identity=node('div',null,hero,'learning-profile-identity');
    for(const element of [...root.children])if(element.matches('.eyebrow,h3'))identity.append(element);
    const context=node('div',null,identity,'learning-profile-context');
    const classroom=root.querySelector('.progress-report-class');
    addAccountIcon(classroom,'M3 10 12 4l9 6M5 10v10h14V10M10 20v-5h4v5');
    context.append(classroom);
    const validDates=[...report.progress.map(p=>p.completedAt),...report.attempts.map(a=>a.completedAt), ...Array.from(checkpoints.values(), record => record.updatedAt)].filter(t=>Number.isFinite(t?.toMillis?.())&&t.toMillis()>0&&t.toMillis()<=Date.now()).sort((a,b)=>b.toMillis()-a.toMillis());
    const recent=node('p',null,context,'learning-profile-date');
    addAccountIcon(recent,'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-15v5l3 2');
    if(validDates.length){
        const time=validDates[0];
        recent.append('Last activity');
        node('time',date(time),recent).dateTime=new Date(time.toMillis()).toISOString();
    }else recent.append('No dated activity yet');
    if(catalog.length){
        const missionMetric=snapshot.firstElementChild;
        node('span','of '+catalog.length,missionMetric.querySelector('.report-metric-value'),'report-metric-total');
        const percent=100*completedIds.size/catalog.length;
        const ring=node('div',null,null,'learning-coverage-ring');
        ring.setAttribute('aria-hidden','true');
        ring.style.setProperty('--coverage',percent+'%');
        const displayPercent=percent===100?100:Math.min(99,Math.round(percent));
        node('span',displayPercent===0&&percent>0?'<1%':displayPercent+'%',ring);
        missionMetric.querySelector('.report-metric-icon').replaceWith(ring);
    }
    const summaryHeading=node('header',null,null,'learning-summary-heading');
    node('h4','Overall learning',summaryHeading).id='learningSummaryHeading';
    node('p',catalog.length?'Mission progress from independent practice and classroom learning.':'The current mission catalog is unavailable.',summaryHeading);
    snapshot.setAttribute('aria-labelledby','learningSummaryHeading');
    snapshot.before(hero,summaryHeading);
    if(routeName==='students'&&report.userId){
        showTeacherStudentPortraits(selected,[{userId:report.userId,element:avatar,avatarId:report.profile?report.profile.avatarId||null:undefined}]);
    }
    const evidenceGuide=node('details',null,null,'learning-evidence-guide');
    node('summary','How to read this report',evidenceGuide);
    const scope=node('div',null,evidenceGuide,'report-guide-scope');
    node('p','Mission completions and quiz attempts come from the student’s overall learning record. Story checkpoints and classroom activity results are specific to this classroom.',scope);
    const definitions=node('dl',null,evidenceGuide,'report-guide-grid');
    for(const entry of learningEvidenceGuide){
        const item=node('div',null,definitions,'report-guide-entry');
        node('dt',entry.label,item);
        const meaning=node('dd',null,item);
        node('p',entry.meaning,meaning);
        node('p',entry.next,meaning,'report-guide-next');
    }
    const journey=node('section',null,null,'learning-journey');
    const heading=node('header',null,journey,'learning-journey-heading');node('h4','Mission evidence',heading);node('p','Explore mission progress, story checkpoints, and saved quiz attempts.',heading);
    const filters=node('div',null,journey,'learning-journey-filters');filters.setAttribute('role','group');filters.setAttribute('aria-label','Filter mission learning evidence');
    const summary=node('p','',journey,'learning-journey-summary');summary.setAttribute('role','status');
    const grid=node('div',null,journey,'learning-mission-grid'),paging=node('nav',null,journey,'learning-journey-paging');paging.setAttribute('aria-label','Mission evidence pages');
    const evidenceIds=new Set(catalog.filter(mission=>
        signals.attempts.some(record=>record.missionId===mission.id)||
        checkpoints.get(mission.id)?.chapterId===mission.chapterId||
        report.progress.some(record=>record.missionId===mission.id&&record.chapterId===mission.chapterId)
    ).map(mission=>mission.id));
    let filter=evidenceIds.size?'evidence':'all',page=0;
    const controls=new Map();
    const guide=async id=>(await focusTeacherGuidance(root,id));
    const showMission = (missionId, showAttempts) => {
        filter = 'evidence';
        const index = catalog.filter(mission => evidenceIds.has(mission.id)).findIndex(mission => mission.id === missionId);
        page = Math.max(0, Math.floor(index / 6));
        render();
        const card = Array.from(grid.children).find(element => element.dataset.missionId === missionId);
        const attempts = showAttempts && card?.querySelector('.learning-attempts');
        if (attempts) {
            attempts.open = true;
            attempts.querySelector('summary').focus();
            return;
        }
        const heading = card?.querySelector('h5');
        if (heading) {
            heading.tabIndex = -1;
            heading.focus();
        }
    };
    const render=()=>{
        grid.replaceChildren();paging.replaceChildren();for(const [key,control]of controls)control.setAttribute('aria-pressed',String(key===filter));
        const visible=catalog.filter(m=>filter==='all'||filter==='completed'&&completedIds.has(m.id)||filter==='review'&&reviewIds.has(m.id)||filter==='evidence'&&evidenceIds.has(m.id));
        summary.textContent=visible.length?'Showing '+(page*6+1)+'–'+Math.min((page+1)*6,visible.length)+' of '+visible.length+' missions':'No matching missions';
        if(!visible.length){
            const emptyCopy={
                evidence:'There are no saved records for current missions yet. Choose All missions to see the learning path.',
                completed:'No current missions are marked complete yet.',
                review:signals.ambiguous.size
                    ?'No missions are flagged by quizzes with clear dates. Open Learning history to check attempts with unclear dates.'
                    :signals.attempts.length?'The latest saved quiz attempts did not flag any current missions.'
                    :'No quiz attempts have been saved for current missions yet.'
            };
            node('p',catalog.length?emptyCopy[filter]:'The mission catalog is unavailable. You can still open Learning history.',grid,'learning-journey-empty');
        }
        for(const mission of visible.slice(page*6,page*6+6)){
            const history=signals.attempts.filter(a=>a.missionId===mission.id&&a.chapterId===mission.chapterId),uncertain=signals.ambiguous.has(mission.id),latest=uncertain?null:history[0];
            const done=completedIds.has(mission.id),review=reviewIds.has(mission.id),state=review?'review':done?'completed':evidenceIds.has(mission.id)?'started':'unrecorded';
            const card=node('article',null,grid,'learning-mission-card');card.dataset.learningState=state;card.dataset.missionId=mission.id;
            const top=node('div',null,card,'learning-mission-top');node('span',done&&review?'Completed / discuss together':({review:'Discuss together',completed:'Completed',started:'Learning started',unrecorded:'No saved evidence'})[state],top,'learning-state');node('span',done?'✓':review?'?':'↗',top,'learning-mission-symbol').setAttribute('aria-hidden','true');
            node('span',mission.chapterTitle||'History mission',card,'learning-mission-chapter');node('h5',mission.title||mission.name||mission.id,card);
            if(missionGoal(mission))node('p',missionGoal(mission),card,'learning-mission-goal');
            const savedStory = checkpoints.get(mission.id);
            if (savedStory?.chapterId === mission.chapterId && savedStory.checkpoint) {
                const {current, furthest, total, part, parts, completed} = savedStory.checkpoint;
                const reading = node('dl', null, card, 'learning-story-checkpoint');
                const entry = (label, value) => {
                    node('dt', label, reading);
                    node('dd', value, reading);
                };
                const sceneLabel = scene => `Scene ${scene.number} of ${total} · ${scene.title}`;
                entry('Last saved checkpoint', sceneLabel(current) + (part && parts > 1 ? ` · Part ${part} of ${parts}` : ''));
                entry('Furthest scene reached', sceneLabel(furthest));
                entry('Story status', completed ? 'Story finished' : 'Story in progress');
                entry('Last story update', date(savedStory.updatedAt));
            }
            const evidence=node('div',null,card,'learning-mission-evidence');node('strong',uncertain?'Check dates':validReportScore(latest?.score)?latest.score+'%':'—',evidence);node('span',uncertain?'Latest attempt cannot be determined':latest?'Latest saved quiz score':history.length?'No dated quiz score':'No quiz attempt recorded',evidence);
            if(latest)node('small',date(latest.completedAt),card,'learning-mission-date');
            if(review){const topics=quizReviewTopics(latest).map(t=>t.replace(/[-_]+/g,' '));node('p',topics.length?'Talk about: '+topics.join(', '):'Ask the student to explain a clue, then revisit the lesson together.',card,'learning-mission-prompt');}
            if(history.length){
                const attempts=node('details',null,card,'learning-attempts');
                node('summary','See saved attempts ('+history.length+')',attempts);
                const now=Date.now();
                const dated=history.filter(attempt=>datedQuizTime(attempt,now)).slice(0,4).reverse();
                node('p',dated.length?'Recent dated attempts, oldest to newest. See Learning history for the full record.':'None of these attempts has a usable date. See Learning history for the saved records.',attempts);
                for(const attempt of dated){
                    const row=node('div',null,attempts,'learning-score-row');
                    node('span',date(attempt.completedAt),row);
                    const track=node('span',null,row,'learning-score-track');
                    track.setAttribute('aria-hidden','true');
                    if(validReportScore(attempt.score))node('span',null,track).style.width=attempt.score+'%';
                    node('strong',validReportScore(attempt.score)?attempt.score+'%':'Unavailable',row);
                    renderAttemptReward(row,attempt);
                }
            }
            if(root.querySelector('#teacherFeedbackForm'))button('Plan guidance →',card,async ()=>(await guide(mission.id))).classList.add('learning-guide-action');
        }
        if(visible.length>6){
            const move=offset=>{page+=offset;render();summary.tabIndex=-1;summary.focus({preventScroll:true});summary.scrollIntoView({block:'start',behavior:reportScrollBehavior()});};
            if(page)button('Previous missions',paging,()=>move(-1));
            if((page+1)*6<visible.length)button('Next missions',paging,()=>move(1));
        }
    };
    for(const [key,label]of [['evidence','With records'],['completed','Completed'],['review','Flagged by quizzes'],['all','All missions']]){const control=button(label,filters,()=>{filter=key;page=0;render();});controls.set(key,control);}
    snapshot.after(journey);
    renderStudentEncounter(snapshot,catalog,checkpoints,signals,report.storyCheckpoints,showMission);
    const rewards=missionRewardSummary(report,catalog);
    if(rewards.total || rewards.first || rewards.perfect){
        const strip=node('section',null,null,'teacher-mission-rewards');
        strip.setAttribute('aria-label','Mission rewards');
        if(rewards.total!==null)rewardLabel(strip,'xp',rewards.total.toLocaleString('en-PH')+' mission XP');
        for(const [key,label] of [['first','First try'],['perfect','Perfect score']]){
            const count=rewards[key];
            if(!count)continue;
            const metric=rewardLabel(strip,key,label+' '+(count===1?'bonus':'bonuses'));
            node('strong',count,metric);
        }
        node('small','Mission XP includes bonuses. Quiz scores are shown separately.',strip);
        snapshot.after(strip);
    }
    const checkin=node('details',null,null,'learning-checkin');node('summary','Topics to discuss',checkin);support.before(checkin);checkin.append(support);
    journey.before(checkin);
    render();
    return {journey,checkin,evidenceGuide};
}
function reportTool(panel, icon, description, kind) {
    const summary=panel.querySelector(':scope > summary');
    const title=summary.textContent;
    panel.classList.add('student-report-disclosure');
    panel.dataset.reportTool=kind;
    summary.replaceChildren();
    const emblem=node('span',null,summary,'report-tool-icon');
    emblem.setAttribute('aria-hidden','true');
    addAccountIcon(emblem,icon);
    const copy=node('span',null,summary,'report-tool-copy');
    node('strong',title,copy);
    node('span',description,copy);
    const body=node('div',null,null,'report-tool-body');
    body.append(...[...panel.children].filter(child=>child!==summary));
    panel.append(body);
}
function reportToolSection(parent, title, description, kind) {
    const section=node('section',null,parent,'student-report-section');
    section.dataset.reportGroup=kind;
    const heading=node('header',null,section,'report-tool-heading');
    const label=node('h4',title,heading);
    label.id='student-report-'+kind;
    section.setAttribute('aria-labelledby',label.id);
    node('p',description,heading);
    return node('div',null,section,'student-report-tools-list');
}
async function renderReport(name, report, returnURL=null) {
    const root = $('studentReport');
    if (!root.matches(':empty') && !(await allowDiscard())) return;
    document.body.classList.add('student-report-focused');root.replaceChildren();
    node('span','Student progress report',root,'eyebrow');
    node('h3',name,root);
    root.dataset.userId=report.userId||'';for(const row of document.querySelectorAll('#teacherRoster tr[data-user-id]')){const open=row.dataset.userId===report.userId;row.dataset.reportOpen=String(open);row.querySelector('button[data-report-open]')?.setAttribute('aria-expanded',String(open));}
    const classHeading=node('p',detail?.classroom.name||'Student learning records',root,'progress-report-class');
    const signals=quizEvidenceByMission(missions,report.attempts);
    if (report.userId && detail?.classroom.status==='active') {
        const actions=node('div',null,root,'teacher-report-exports');
        const classId=selected,generation=epoch,className=detail.classroom.name;
        const exportReport=kind=>task(async()=>{
            const fresh=await loadTeacherStudent(classId,report.userId);
            await checkReportAccess();
            if(generation!==epoch||selected!==classId||!root.isConnected||!root.querySelector('.teacher-report-exports')?.isSameNode(actions))return;
            const rows=learningReportRows({studentName:[fresh.profile?.firstName,fresh.profile?.middleName,fresh.profile?.lastName,fresh.profile?.nameSuffix].filter(Boolean).join(' ')||name,className,report:fresh,missions});
            if(kind==='csv')downloadLearningReport(rows);
            else printLearningReport(rows,missionProgressSummary(fresh.progress,missions));
        },'Learning report prepared from freshly loaded records.');
        if(hasPremiumTools()) {
            const formats=node('div',null,actions,'report-download-formats');
            for(const [kind,title,description,label,icon] of [
                ['csv','CSV spreadsheet','Sort and filter mission completions and quiz attempts.','Download CSV','M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4'],
                ['print','Printable report','Open the print dialog to print or save a PDF.','Print Learning Report','M6 8V3h12v5M6 17H4V9h16v8h-2M6 14h12v7H6z']
            ]){
                const format=node('section',null,formats,'report-download-format');
                node('h5',title,format);
                node('p',description,format);
                addAccountIcon(button(label,format,()=>exportReport(kind),kind!=='csv'),icon);
            }
            node('p','The export uses the latest saved records. Private notes and feedback stay in LakbayPanahon.',actions,'report-download-note');
        } else if(teacherPlan?.enabled) {
            const plan=node('div',null,actions,'report-download-plan');
            const copy=node('div',null,plan);
            node('h5','Teacher Lakbay Plus',copy);
            node('p','Download a CSV or print a copy of this student’s mission completions and quiz attempts.',copy);
            node('a','View Teacher Lakbay Plus',plan,'teacher-class-link').href=myPlanURL;
        } else {
            node('p','Download options could not load. Reload the page to try again.',actions,'report-download-note');
        }
    }
    const reportControls=node('div',null,null,'learning-report-controls');
    const returnButton=button(returnURL?.label||'Back to Student List',reportControls,async()=>{
        if(!(await allowDiscard()))return;
        if(returnURL){
            rememberEdits();
            location.assign(returnURL.href);
            return;
        }
        const returningUser=root.dataset.userId;
        clearStudentReport();
        if(routeName==='students'){
            const url=new URL(location.href);
            for(const key of ['student','fromClassRoster','fromRequest','fromKind'])url.searchParams.delete(key);
            history.replaceState(history.state,'',url.href);
        }
        if(detail&&routeName==='students')renderRoster();
        const roster=$('teacherRoster');
        const returningButton=[...roster.querySelectorAll('button[data-report-open]')].find(control=>control.dataset.reportOpen===returningUser);
        if(returningButton){
            returningButton.scrollIntoView({block:'center',behavior:'instant'});
            returningButton.focus({preventScroll:true});
        }else{
            roster.scrollIntoView({block:'start',behavior:'instant'});
            if(!$('rosterSearchForm').hidden)$('rosterSearch').focus();
        }
    });
    returnButton.classList.add('teacher-report-return');
    addAccountIcon(returnButton,'M19 12H5m6 6-6-6 6-6');
    if (report.userId && detail?.members.some(m=>m.userId===report.userId)) {
        void renderTeacherSupport(root,report.userId,signals.attempts);
        renderTeacherFeedback(root,report.userId,name);
    }
    const completed = report.progress.filter((p,index,rows) => p.completed === true && missions.some(m=>m.id===p.missionId&&m.chapterId===p.chapterId) && rows.findIndex(item=>item.completed===true&&item.missionId===p.missionId&&item.chapterId===p.chapterId)===index);
    const snapshot=node('section',null,root,'teacher-report-snapshot');
    for(const [value,label,icon] of [
        [completed.length,'Missions completed','m4 12 5 5L20 6'],
        [signals.attempts.length,'Quiz attempts',navigationIcons.assignments],
        [signals.review.length,'Missions flagged by quizzes','M12 3 3 7v6c0 5 9 8 9 8s9-3 9-8V7l-9-4Zm0 6v4m0 3h.01']
    ]){
        const card=node('div',null,snapshot);
        const emblem=node('span',null,card,'report-metric-icon');
        emblem.setAttribute('aria-hidden','true');
        addAccountIcon(emblem,icon);
        const copy=node('div',null,card,'report-metric-copy');
        const metricValue=node('div',null,copy,'report-metric-value');
        const total=node('strong',missions.length?String(value):'—',metricValue);
        if(!missions.length)total.setAttribute('aria-label','Unavailable');
        node('span',label,copy,'report-metric-label');
    }
    const title = id => missions.find(m => m.id === id)?.title || missions.find(m => m.id === id)?.name || id || 'Unknown mission';
    const topicLabel = value => String(value).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    const topics = attempt => quizReviewTopics(attempt).map(topicLabel).join(', ') || 'None recorded';
    const records=node('details',null,root,'teacher-report-records');
    node('summary','Learning history',records);
    const recordList=node('div',null,records,'report-record-list');
    const reportTime=Date.now();
    const attempts=[...report.attempts].sort((a,b)=>datedQuizTime(b,reportTime)-datedQuizTime(a,reportTime));
    const {ambiguous,review}=signals;
    const quizHistory=reportRecordPanel(recordList,'All saved quiz attempts','Dated results appear first · '+attempts.length+' saved','teacher-report-history report-quiz-attempts');
    quizHistory.open=attempts.length>0;
    if(attempts.length)reportRecordTable(quizHistory,'Quiz attempts',['Mission','Submitted (Philippine time)','Score','Result','Topics to revisit'],attempts.map(a=>[
        missions.some(m=>m.id===a.missionId&&m.chapterId===a.chapterId)?title(a.missionId):'Outside current catalog · '+(a.missionId||'Unknown mission'),
        datedQuizTime(a,reportTime)?date(a.completedAt):'Date unavailable',
        validReportScore(a.score)?a.score+'%':'Unavailable',
        a.passed===true?'Passed':a.passed===false?'Review and retry':'Unavailable',
        topics(a)
    ]),attempts);
    else node('p','No quiz attempts are saved yet.',quizHistory,'report-record-note');
    const completionHistory=reportRecordPanel(recordList,'Completed missions','Current catalog · '+completed.length+' completed','teacher-report-history');
    completionHistory.open=!attempts.length&&completed.length>0;
    if(completed.length)reportRecordTable(completionHistory,'Completed missions',['Mission','Best score','Completed'],completed.map(p=>[title(p.missionId),validReportScore(p.bestScore)?p.bestScore+'%':'Unavailable',date(p.completedAt)]));
    else node('p','No completed missions are saved yet.',completionHistory,'report-record-note');
    const support = node('section', null, root, 'teacher-next report-checkin-content');
    const checkinHeader=node('header',null,support,'report-checkin-heading');
    node('h4','Plan a learning check-in',checkinHeader);
    const supportStatus=missions.length?quizSupportLabel(signals):{
        state:'unavailable',label:'Mission catalog unavailable',next:'Open Learning history to see saved records, or refresh the report to try again.'
    };
    if (review.length) {
        node('p','Use a question to hear the student’s reasoning before deciding what support to give.',checkinHeader);
        const list = node('ul',null,support,'report-checkin-list');
        for (const attempt of review) {
            const mission = missions.find(m => m.id === attempt.missionId);
            const item=node('li',null,list,'report-checkin-mission');
            const heading=node('header',null,item,'report-checkin-mission-heading');
            node('h5',title(attempt.missionId),heading);
            const meta=node('div',null,heading,'report-checkin-mission-meta');
            node('span','Latest practice quiz · '+date(attempt.completedAt)+' PHT',meta);
            if(validReportScore(attempt.score))node('span',attempt.score+'% saved score',meta,'report-checkin-score');
            const detailGrid=node('div',null,item,'report-checkin-detail');
            const ask=node('section',null,detailGrid,'report-checkin-question');
            const askHeading=node('h6',null,ask);
            addAccountIcon(askHeading,'M20 11.5a8 8 0 0 1-8 8 8.6 8.6 0 0 1-3.5-.8L4 20l1.3-4.3A8 8 0 1 1 20 11.5Z');
            askHeading.append('Ask the student');
            const question=typeof mission?.learningGuide?.question==='string'?mission.learningGuide.question.trim():'';
            node('p',question||'What happened, and which clue supports your explanation?',ask);
            const goal=missionGoal(mission);
            if(goal)node('p','Lesson goal: '+goal,ask,'report-checkin-goal');
            const evidence=node('section',null,detailGrid,'report-checkin-evidence');
            node('h6','Topics flagged by the quiz',evidence);
            const flagged=quizReviewTopics(attempt);
            if(flagged.length){
                const topicsList=node('ul',null,evidence,'report-checkin-topics');
                for(const topic of new Set([...flagged].map(topicLabel)))node('li',topic,topicsList);
            }else node('p','This attempt did not flag a specific topic. Start by asking which part was difficult.',evidence);
            const mapped=(mission?.reviewTopics||[]).filter(topic=>flagged.includes(topic.key)&&topic.sceneId);
            if(mapped.length===1)node('p','Lesson review focus: '+mapped[0].label,evidence,'report-checkin-goal');
            if(mission&&report.userId&&detail?.classroom.status==='active'){
                const followup=node('footer',null,item,'report-checkin-followup');
                node('p','After the conversation, write guidance the student can read or prepare a personal review.',followup);
                const actions=node('div',null,followup,'teacher-actions teacher-evidence-actions');
                button('Write guidance',actions,async ()=>(await focusTeacherGuidance(root,mission.id)));
                const reviewLink=node('a',mapped.length===1?'Plan review for '+mapped[0].label:'Plan personal review',actions,'teacher-class-link');
                const reviewTopicKey=mapped.length===1?mapped[0].key:flagged.length===1?flagged[0]:'';
                reviewLink.href=teacherRouteURL('assignments',{planReview:'1',student:report.userId,mission:mission.id,reviewTopic:reviewTopicKey});
                if(mapped.length===1)reviewLink.setAttribute('aria-label','Plan personal review for '+mapped[0].label);
            }
        }
    } else node('p',supportStatus.next,checkinHeader);
    if(ambiguous.size)node('p','The latest attempt cannot be determined for some missions because quiz dates are missing, tied, or in the future. See Learning history for those records.',support,'report-checkin-data-note');
    const resultIds=[...new Set(signals.attempts.map(a=>a.missionId))];
    if(resultIds.length){
        const comparison=reportRecordPanel(recordList,'Recent results by mission','Compare the two latest dated attempts','teacher-report-comparison');
        node('p','Quiz questions can differ between attempts. Use score changes as a starting point for discussion.',comparison,'report-record-note');
        reportRecordTable(comparison,'Latest and previous quiz results',['Mission','Latest score','Previous score','Change'],resultIds.map(id=>{
            const history = signals.attempts.filter(a => a.missionId === id);
            const first = history[0], previous = history[1];
            const uncertain = ambiguous.has(id) || (previous && (!Number.isFinite(previous.completedAt?.toMillis?.()) || history[2]?.completedAt?.toMillis?.() === previous.completedAt?.toMillis?.()));
            const score = a => validReportScore(a?.score) ? a.score + '%' : 'Unavailable';
            const delta = first?.score - previous?.score;
            return [title(id), uncertain ? 'Order unavailable' : score(first), uncertain ? 'Order unavailable' : previous ? score(previous) : 'No previous attempt', uncertain ? 'Check attempt dates' : previous && validReportScore(first.score) && validReportScore(previous.score) ? (delta > 0 ? '+' : '') + delta + ' percentage points' : 'Not enough evidence'];
        }));
    }
    const topicCounts=new Map();
    for(const attempt of attempts)for(const topic of quizReviewTopics(attempt))topicCounts.set(topic,(topicCounts.get(topic)||0)+1);
    if(topicCounts.size){
        const recurring=reportRecordPanel(recordList,'Recorded review topics','See how often a topic appeared in quiz history','teacher-report-topics');
        node('p','These counts include past attempts. Open Topics to discuss for the latest review suggestions.',recurring,'report-record-note');
        reportRecordTable(recurring,'Topics recorded across quiz history',['Topic','Saved attempts'],[...topicCounts].sort((a,b)=>b[1]-a[1]).map(([topic,count])=>[topicLabel(topic),count]));
    }
    // Keep the useful teaching summary first; editing tools and records follow.
    classHeading.after(snapshot);snapshot.after(support);
    const feedbackPanel=root.querySelector('.teacher-feedback-panel');
    let feedbackDetails;
    if(feedbackPanel){
        feedbackDetails=node('details',null,root,'teacher-report-tool');
        node('summary','Send guidance to the student',feedbackDetails);
        feedbackDetails.append(feedbackPanel);
    }
    const privatePanel=root.querySelector('.teacher-support-panel');if(privatePanel)root.append(privatePanel);
    const reviewPanel=detail?.classroom.status==='active'&&detail.members.some(member=>member.userId===report.userId)?renderReviewOutcomes(root,report.userId):null;
    const exports=root.querySelector('.teacher-report-exports');
    const {journey,checkin,evidenceGuide}=renderStudentLearningJourney(root,name,report,snapshot,support,signals);
    if(report.classActivities!==undefined){
        const activity=report.classActivities;
        const classroom=node('section',null,null,'student-report-section report-class-activities');
        node('h4','Class goals',classroom).id='reportClassworkHeading';
        classroom.setAttribute('aria-labelledby','reportClassworkHeading');
        if(!activity)node('p','Classroom activity results are unavailable. Reopen the report to try again.',classroom,'teacher-note');
        else if(!activity.assigned)node('p','No class goals have been published for this classroom yet.',classroom,'teacher-note');
        else{
            node('p','Students complete a class goal by passing its quiz through My Class.',classroom,'teacher-note');
            const counts=node('dl',null,classroom);
            const hasVerifiedRecords=activity.unavailable<activity.assigned;
            for(const [label,count] of [['Assigned',activity.assigned],['Completed',hasVerifiedRecords?activity.completed:'—'],['Overdue',hasVerifiedRecords?activity.overdue:'—']]){
                const metric=node('div',null,counts);node('dt',label,metric);node('dd',String(count),metric);
            }
            if(activity.unavailable)node('p',activity.unavailable+' '+(activity.unavailable===1?'activity has':'activities have')+' results that could not be confirmed.',classroom,'teacher-note');
            if(activity.dueBeforeJoining)node('p',activity.dueBeforeJoining+' '+(activity.dueBeforeJoining===1?'activity was':'activities were')+' due before this student joined.',classroom,'teacher-note');
        }
        checkin.before(classroom);
    }
    const workbench=node('div',null,root,'student-report-workbench');
    if(feedbackDetails||privatePanel||reviewPanel){
        const followups=reportToolSection(workbench,'Student follow-up','Send guidance, keep private notes, and check assigned reviews.','followups');
        if(feedbackDetails&&detail.classroom.status==='active')renderRecognition(followups,report.userId,name);
        if(feedbackDetails){
            reportTool(feedbackDetails,'M21 3 3 10l8 3 3 8 7-18ZM11 13l6-6','Send a mission-specific message the student can read.','guidance');
            followups.append(feedbackDetails);
        }
        if(privatePanel){
            reportTool(privatePanel,'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3','Save a plan or discussion note only you can see.','private');
            followups.append(privatePanel);
        }
        if(reviewPanel){
            reportTool(reviewPanel,'M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5','Check results and explanations from assigned personal reviews.','reviews');
            followups.append(reviewPanel);
        }
    }
    const recordTools=reportToolSection(workbench,'Records and downloads','Review saved learning activity and prepare a copy of the report.','records');
    reportTool(records,'M4 16v4h16M7 14V9m5 5V6m5 8V3','See completed missions, quiz attempts, and recorded review topics.','history');
    recordTools.append(records);
    if(exports){
        const exportPanel=node('details',null,recordTools,'teacher-report-tool');
        node('summary','Report downloads',exportPanel);
        exportPanel.append(exports);
        reportTool(exportPanel,'M6 3h8l4 4v14H6zM14 3v5h4M9 13h6m-6 4h6','CSV and printable versions of the student’s learning records.','exports');
    }
    reportTool(evidenceGuide,'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm-2-13a2 2 0 1 1 3 1.7c-.7.5-1 1-1 2.3m0 3h.01','Understand what the progress and quiz evidence means.','guide');
    recordTools.append(evidenceGuide);
    if(routeName==='students'){
        const nextStep=node('section',null,null,'teacher-report-next-step');
        nextStep.dataset.signal=supportStatus.state;
        const main=node('div',null,nextStep,'teacher-report-recommendation');
        const icon=node('span',null,main,'report-recommendation-icon');
        addAccountIcon(icon,'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm4-14-2 6-6 2 2-6 6-2Z');
        const summary=node('div',null,main,'report-recommendation-copy');
        node('h4',supportStatus.label,summary).id='reportRecommendationHeading';
        nextStep.setAttribute('aria-labelledby','reportRecommendationHeading');
        const reviewing=supportStatus.state==='review';
        if(reviewing){
            const evidence=node('p',null,summary,'report-recommendation-evidence');
            if(review.length===1){
                evidence.append('The latest saved quiz for ');
                node('strong',title(review[0].missionId),evidence);
                evidence.append(' suggests a review.');
            }else evidence.textContent='The latest attempts flagged '+review.length+' missions.';
        }
        node('p',reviewing?'Ask the student to explain one clue from the lesson.':supportStatus.next,summary,'teacher-note');
        const primarySection=reviewing?checkin:['uncertain','unavailable'].includes(supportStatus.state)?records:journey;
        const primaryLabel=reviewing?'Topics to discuss':primarySection===records?'Check learning history':'Explore missions';
        const primary=button(primaryLabel,main,()=>openProgressSection(primarySection),false);
        primary.classList.add('report-recommendation-action');
        addAccountIcon(primary,'M5 12h14m-6-6 6 6-6 6');
        const shortcuts=node('div',null,nextStep,'teacher-report-shortcuts');
        shortcuts.setAttribute('role','group');
        shortcuts.setAttribute('aria-label','Other report sections');
        for(const [label,section] of [['Mission evidence',journey],['Learning history',records],['Student follow-up',root.querySelector('[data-report-group=followups]')]]){
            if(section&&section!==primarySection)button(label,shortcuts,()=>openProgressSection(section));
        }
        snapshot.after(nextStep);
    }
    root.prepend(reportControls);
    if(routeName==='students'&&report.userId){
        const url=new URL(location.href);
        url.searchParams.set('student',report.userId);
        history.replaceState(history.state,'',url.href);
        root.scrollIntoView({block:'start',behavior:reportScrollBehavior()});
    }
    const reportHeading=root.querySelector('.learning-profile h3')||root.querySelector('h3');if(reportHeading){reportHeading.tabIndex=-1;reportHeading.focus({preventScroll:true});}
}
function renderReviewOutcomeCard(parent,review,result,classId){
    const item=node('article',null,parent,'teacher-dashboard-entry');node('strong',review.title,item);
    if(review.reviewTopic)node('p','Review focus: '+review.reviewTopic.replace(/[-_]+/g,' '),item,'teacher-note');
    const stages=result?.progress?.reviewStages||reviewLearningStages(null,null,{requested:!!review.reflectionQuestion,reflectionAvailable:false});
    const steps=node('ol',null,item,'teacher-review-stages');for(const [key,title,label]of [['practice','Practice',stages.practiceLabel],['explanation','Explanation',stages.explanationLabel],['guidance','Teacher guidance',stages.guidanceLabel]]){const step=node('li',null,steps);step.dataset.reviewStage=key;step.dataset.state=stages[key];node('strong',title,step);node('span',label,step);}const intervention=result?.progress?.reviewIntervention||reviewInterventionSummary(result?.progress?.reviewEvidence,stages);node('p',intervention.next,item,'teacher-review-next-step');
    const timeline=node('details',null,item,'teacher-review-intervention');timeline.dataset.state=intervention.state;node('summary','Before, support and follow-up',timeline);
    const timelineList=node('dl',null,timeline);for(const [title,copy]of [['Before',intervention.before],['Support',intervention.support],['Follow-up',intervention.after]]){node('dt',title,timelineList);node('dd',copy,timelineList);}node('p',intervention.limit,timeline,'teacher-note');
    if(stages.explanation==='shared'){const respond=node('a',stages.guidance==='sent'?'Read explanation and guidance':'Respond to explanation',item,'teacher-class-link');respond.href=classroomSupportURL(classId,'explanation',review.id);}const link=node('a','Open review evidence',item,'teacher-class-link');
    const url=new URL(teacherRoutes.assignments,location.href);url.searchParams.set('class',classId);url.searchParams.set('assignment',review.id);link.href=url.href;
}
function renderReviewOutcomes(parent,userId){
 const classId=selected,generation=epoch,reviews=detail.assignments.filter(a=>a.assignmentType==='targeted-review'&&a.status==='published'&&a.userId===userId);
 if(!reviews.length)return;
 const host=node('details',null,parent,'teacher-report-tool');node('summary','Personal review outcomes',host);const content=node('div',null,null,'report-review-results');content.setAttribute('aria-live','polite');let page=0,busy=false;
 const load=async()=>{if(busy)return;busy=true;loadButton.disabled=true;content.replaceChildren();node('p','Checking this group of reviews...',content,'teacher-note');try{const group=reviews.slice(page*10,(page+1)*10),results=[];for(const review of group){const result=(await loadTeacherAssignmentProgress(classId,review,[review.userId]))[0];if(generation!==epoch||selected!==classId||!host.isConnected)return;results.push({review,result});}content.replaceChildren();node('p','Reviews '+(page*10+1)+'–'+Math.min((page+1)*10,reviews.length)+' of '+reviews.length+'. Results loaded now.',content,'teacher-note');for(const {review,result} of results){renderReviewOutcomeCard(content,review,result,classId);}const actions=node('div',null,content,'teacher-actions');if(page>0)button('Previous reviews',actions,()=>{page--;load();});if((page+1)*10<reviews.length)button('Next reviews',actions,()=>{page++;load();});}catch{if(host.isConnected){content.replaceChildren();node('p','Review outcomes could not load. Try again.',content,'teacher-note');}}finally{busy=false;if(host.isConnected)loadButton.disabled=false;}};
 const loadButton=button('Check review outcomes',host,load);
 host.append(content);
 return host;
}
async function renderTeacherSupport(parent,userId,attempts) {
    const host=node('details',null,parent,'teacher-support-panel');host.id='teacherPrivateFollowup';
    node('summary','Private teacher follow-up',host);
    node('p','Only you can read these notes. Use Planned or Discussed to record your next action. These statuses do not change the student’s review signals or learning results.',host,'teacher-note');
    const classId=selected,generation=epoch,current=()=>generation===epoch&&selected===classId&&host.isConnected;
    const notice=node('p','Loading private follow-ups...',host,'teacher-note');notice.setAttribute('role','status');
    const form=node('form',null,host);form.id='teacherSupportForm';form.hidden=true;
    const missionLabel=node('label','Mission',form),mission=node('select',null,missionLabel);mission.name='missionId';mission.required=true;
    node('option','Choose a mission',mission).value='';for(const item of missions)node('option',item.title||item.name||item.id,mission).value=item.id;
    const statusLabel=node('label','Follow-up status',form),status=node('select',null,statusLabel);status.name='status';
    node('option','Follow-up planned',status).value='planned';node('option','Discussed with student',status).value='discussed';
    const noteLabel=node('label','Private note',form),note=node('textarea',null,noteLabel);note.name='note';note.maxLength=1500;note.required=true;note.placeholder='Plan a short discussion about the evidence the student used.';
    const save=node('button','Save Private Follow-up',form);save.type='submit';
    const history=node('div',null,host,'teacher-support-history');history.setAttribute('aria-live','polite');
    let rows=[],loaded=false,lastMission='';
    const dirty=()=>formBaselines.has(form.id)&&formSignature(form)!==formBaselines.get(form.id);
    const discard=async ()=>!dirty()||(await appConfirm('Discard unsaved changes to this private follow-up?'));
    const selectMission=async id=>{
        mission.value=lastMission;
        if(!(await discard()))return;
        const saved=rows.find(item=>item.missionId===id);
        mission.value=id;lastMission=id;status.value=saved?.status||'planned';note.value=saved?.note||'';
        save.textContent=saved?'Update Private Follow-up':'Save Private Follow-up';rememberEdits(['teacherSupportForm']);
    };
    mission.addEventListener('change',async ()=>(await selectMission(mission.value)));
    const load=async()=>{
        notice.textContent='Loading private follow-ups...';loaded=false;
        try{
            const records=await loadTeacherSupportNotes(classId,userId);if(!current())return;
            rows=records;loaded=true;form.hidden=false;history.replaceChildren();
            notice.textContent=rows.length?'Private to your teacher account. Quiz evidence is from the report you opened; reopen the report to check for later attempts.':'No private follow-up recorded yet.';
            for(const item of rows.sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0))){
                const row=node('article',null,history,'teacher-dashboard-entry');
                node('strong',missions.find(m=>m.id===item.missionId)?.title||item.missionId,row);
                node('p',(item.status==='discussed'?'Discussed':'Follow-up planned')+' · '+date(item.statusAt),row,'teacher-support-state');
                node('p',item.note,row,'class-feedback-body');
                node('p','Note updated '+date(item.updatedAt),row,'teacher-note');
                const evidence=followupQuizEvidence(item,attempts);
                if(!evidence.available)node('p','Follow-up date unavailable. Compare the attempt history manually.',row,'teacher-note');
                else if(!evidence.attempts.length)node('p','No dated quiz attempts are saved after this follow-up status yet. This does not establish understanding or inactivity.',row,'teacher-note');
                else {
                    node('p',`${evidence.attempts.length} saved quiz attempts after this status change. Questions can differ; scores do not prove that the discussion caused learning gains.`,row,'teacher-note');
                    table(row,'Recent quiz evidence after follow-up',['Submitted','Score','Saved result'],evidence.attempts.slice(0,3).map(a=>[date(a.completedAt),Number.isFinite(a.score)?a.score+'%':'Unavailable',a.passed===true?'Passed':a.passed===false?'Review suggested':'Unavailable']));
                }
                if(evidence.uncertain)node('p','Some attempt dates are missing, identical or in the future. A definite latest result cannot be inferred.',row,'teacher-note');
                button('Edit Follow-up',row,async ()=>{(await selectMission(item.missionId));host.open=true;note.focus();});
            }
            if(!dirty())(await selectMission(lastMission));
        }catch{
            if(!current())return;
            notice.textContent='Private follow-ups could not load. Your learning report and student feedback remain available.';
            history.replaceChildren();button('Retry Private Follow-ups',history,async ()=>{if((await discard()))(await load());});
        }
    };
    button('Reload Private Follow-ups',host,async ()=>{if((await discard())){form.reset();lastMission='';rememberEdits(['teacherSupportForm']);(await load());}});
    form.addEventListener('submit',event=>{
        event.preventDefault();if(!current()||!loaded){message('Load private follow-ups before saving.',true);return;}
        const missionId=mission.value,noteText=note.value,nextStatus=status.value,revision=rows.find(item=>item.missionId===missionId)?.revision||0;
        task(async()=>{
            await saveTeacherSupportNote(classId,userId,missionId,nextStatus,noteText,revision);if(!current())return;
            form.reset();lastMission='';rememberEdits(['teacherSupportForm']);await load();host.open=true;
        },'Private follow-up saved. It is not visible to the student.');
    });
    rememberEdits(['teacherSupportForm']);(await load());
}
function feedbackAnswer(item){
    return item.responseRevision===item.revision?item.understanding:null;
}
function showFeedbackAnswer(parent,item){
    const answer=feedbackAnswer(item);
    const label=answer==='needs-help'?'Still needs help':answer==='understood'?'Understood':item.readAt?'Read · No response yet':'Not read yet';
    const badge=node('span',label,parent,'feedback-response-badge');
    badge.dataset.response=answer||'waiting';
    if(answer&&item.understandingAt)node('small',' · '+date(item.understandingAt),badge);
}
function renderFeedbackRequests(parent,classId,current,studentName,names){
    const box=node('details',null,parent,'teacher-feedback-requests');
    node('summary','Students who need help with feedback',box);
    const refresh=button('Check for updates',box,load);
    const list=node('div',null,box);
    list.setAttribute('aria-live','polite');
    let target=null;
    box.addEventListener('feedback:target',event=>{
        target=event.detail;
        box.open=true;
        void load();
    });
    box.addEventListener('toggle',()=>{if(box.open&&!list.childElementCount)load();});
    async function load(){
        if(!current()||refresh.disabled)return;
        refresh.disabled=true;
        list.replaceChildren();
        node('p','Checking student responses…',list);
        try{
            const {rows,incomplete}=await loadFeedbackRequests(classId);
            if(!current())return;
            const ids=[...new Set(rows.map(row=>row.userId))];
            for(let i=0;i<ids.length;i+=20){
                const group=await loadTeacherRosterNames(classId,ids.slice(i,i+20));
                if(!current())return;
                for(const person of group)if(person.name)names.set(person.userId,person.name);
            }
            list.replaceChildren();
            if(incomplete)node('p','Some responses could not load. Check for updates to try again.',list);
            else if(!rows.length)node('p','No students have asked for another explanation of your feedback.',list);
            for(const row of rows.sort((a,b)=>a.understandingAt.toMillis()-b.understandingAt.toMillis())){
                const card=node('article',null,list,'teacher-dashboard-entry');
                card.dataset.feedbackRequest=row.id;
                const name=studentName(row.userId), title=missions.find(m=>m.id===row.missionId)?.title||row.missionId;
                node('h4',name,card);
                node('strong',title,card);
                showFeedbackAnswer(card,row);
                node('p',row.body,card,'class-feedback-body');
                const action=button('Give another explanation',card,()=>openAssignmentFeedback(
                    {missionId:row.missionId,title},{userId:row.userId,name},action,load,row));
            }
            if(target&&!parent.hidden){
                const match=[...list.children].find(card=>card.dataset.feedbackRequest===target);
                if(!match&&!incomplete&&rows.length)list.prepend(node('p','That request is no longer pending.',null,'teacher-note'));
                const focus=match||box.querySelector('summary');
                if(match){match.tabIndex=-1;match.classList.add('teacher-followup-target');}
                focus.focus({preventScroll:true});
                focus.scrollIntoView({block:'center',behavior:'instant'});
                target=null;
            }
        }catch{
            if(current()){list.replaceChildren();node('p','Responses could not load. Check for updates to try again.',list);}
        }finally{refresh.disabled=false;}
    }
}
function renderRecognition(parent,userId,name){
    const classId=selected,generation=epoch;
    const panel=node('details',null,parent,'teacher-report-tool');
    node('summary','Give a recognition badge',panel);
    const host=node('div',null,panel,'recognition-giver');
    node('h4','Recognize '+name,host);
    node('p','Choose a badge to celebrate something you noticed. Only you and this student can see it. Each badge can be given once in this class.',host,'teacher-note');
    const choices=node('div',null,host,'recognition-options');
    const controls=new Map();
    let selectedBadge=null,loaded=false,pending=false;
    const current=()=>generation===epoch&&classId===selected&&panel.isConnected;
    for(const badge of recognitionBadges){
        const option=button(null,choices,()=>{
            if(busy||pending||!loaded||!current()||controls.get(badge.id).awarded.textContent)return;
            selectedBadge=badge;
            for(const [id,item] of controls)item.option.setAttribute('aria-pressed',String(id===badge.id));
            send.disabled=false;
            send.textContent='Give '+badge.title;
            status.textContent='';
        });
        option.disabled=true;option.setAttribute('aria-pressed','false');
        recognitionIcon(option,badge);
        const copy=node('span',null,option);
        node('strong',badge.title,copy);
        node('span',badge.reason,copy);
        const awarded=node('small',null,copy);
        controls.set(badge.id,{option,awarded});
    }
    const label=node('label','Personal note (optional)',host);
    const note=node('textarea',null,label);
    note.maxLength=180;note.rows=2;note.placeholder='I liked how you used the map to explain your answer.';
    const status=node('p',null,host,'teacher-note');status.setAttribute('role','status');
    const retry=button('Check badges again',host,load);
    const send=button('Choose a badge',host,async()=>{
        if(busy||!current()||pending||!loaded||!selectedBadge)return;
        const badge=selectedBadge,text=note.value.trim();
        pending=true;lock();
        try{
            if(!await appConfirm('Give '+badge.title+' to '+name+'?'+(text?' Your note: “'+text+'”':'')+' This award cannot be undone.',{title:'Give recognition badge',confirmLabel:'Give badge'})||!current())return;
            status.textContent='Sending badge…';
            await teacherRecognition(classId,userId,{badge:badge.id,note:text});
            if(!current())return;
            mark(badge.id,'Awarded');
            note.value='';selectedBadge=null;send.textContent='Choose a badge';
            status.textContent=badge.title+' awarded. '+name+' can find it in My Class.';
        }catch{
            loaded=false;retry.hidden=false;
            status.textContent='Could not confirm the award. Check saved badges before trying again. Your note is still here.';
        }finally{pending=false;lock();}
    },false);
    function mark(id,text){
        const item=controls.get(id);if(!item)return;
        item.awarded.textContent=text;item.option.setAttribute('aria-pressed','false');
    }
    function lock(){
        const complete=[...controls.values()].every(item=>item.awarded.textContent);
        for(const {option,awarded} of controls.values())option.disabled=pending||!loaded||!!awarded.textContent;
        note.disabled=pending||!loaded||complete;
        send.disabled=pending||!loaded||!selectedBadge||complete;
        send.hidden=complete;label.hidden=complete&&!note.value;
    }
    async function load(){
        if(!current()||pending)return;
        pending=true;retry.hidden=true;lock();status.textContent='Checking saved badges…';
        try{
            const awards=await teacherRecognition(classId,userId);
            if(!current())return;
            for(const row of awards)mark(row.badge,'Awarded · '+date(row.awardedAt)+(row.note?' · '+row.note:''));
            loaded=true;
            if(selectedBadge&&controls.get(selectedBadge.id).awarded.textContent){selectedBadge=null;send.textContent='Choose a badge';}
            status.textContent=awards.length===recognitionBadges.length?'All four badges have been awarded.':'Badges do not change scores or XP.';
        }catch{retry.hidden=false;status.textContent='Badges could not load. Check your connection and try again.';}
        finally{pending=false;lock();}
    }
    retry.hidden=true;lock();
    reportTool(panel,'M12 16a7 7 0 1 0 0-14 7 7 0 1 0 0 14ZM7 14l-2 8 7-3 7 3-2-8','Celebrate effort, improvement, curiosity or a clear explanation.','recognition');
    panel.addEventListener('toggle',()=>{if(panel.open&&!loaded)void load();});
}
function renderTeacherFeedback(parent,userId,name) {
    const host=node('section',null,parent,'teacher-feedback-panel');
    node('h4','Give '+name+' a next step',host);
    node('p','The student can read this in My Class. Sending new guidance for the same mission replaces the previous message and marks it unread.',host,'teacher-note');
    const classId=selected,generation=epoch;
    const current=()=>generation===epoch&&selected===classId&&host.isConnected;
    const form=node('form',null,host);form.id='teacherFeedbackForm';
    const missionLabel=node('label','Mission',form),mission=node('select',null,missionLabel);mission.name='missionId';mission.required=true;
    node('option','Choose a mission',mission).value='';
    for(const item of missions)node('option',item.title||item.name||item.id,mission).value=item.id;
    const label=node('label','Your guidance',form),body=node('textarea',null,label);body.name='body';body.required=true;body.maxLength=1500;body.placeholder='Revisit the boat-building clue. Explain how boats helped communities trade.';
    const submit=node('button','Send Feedback',form);submit.type='submit';
    let sent=null;
    const history=node('div',null,host);history.setAttribute('aria-live','polite');
    const load=async()=>{
        sent=null;submit.disabled=true;
        history.replaceChildren();node('p','Loading sent feedback...',history,'teacher-note');
        try{
            const rows=await loadTeacherFeedback(classId,userId);if(!current())return;
            sent=rows;submit.disabled=false;
            history.replaceChildren();node('h4','Sent feedback',history);
            button('Check responses',history,load);
            if(!rows.length)node('p','No feedback has been sent to this student yet.',history,'teacher-note');
            for(const item of rows.sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0))){
                const row=node('article',null,history,'teacher-dashboard-entry');
                node('strong',missions.find(m=>m.id===item.missionId)?.title||item.missionId,row);
                showFeedbackAnswer(row,item);
                node('p',item.body,row,'class-feedback-body');
                if(feedbackAnswer(item)==='needs-help'){
                    const action=button('Give another explanation',row,()=>openAssignmentFeedback(
                        {missionId:item.missionId,title:missions.find(m=>m.id===item.missionId)?.title||item.missionId},
                        {userId,name},action,load,item));
                }
                node('p','Updated '+date(item.updatedAt)+' · '+(item.readAt?'Marked read '+date(item.readAt):'Not yet marked as read'),row,'teacher-note');
            }
        }catch{if(current()){history.replaceChildren();node('p','Sent feedback could not load. Refresh to retry; your learning report is still available.',history,'teacher-note');button('Retry Feedback',history,load);}}
    };
    form.addEventListener('submit',event=>{
        event.preventDefault();if(!current())return;
        if(!sent)return;
        const missionId=mission.value,message=body.value;
        const previous=sent.find(row=>row.missionId===missionId);
        task(async()=>{
            await sendTeacherFeedback(classId,userId,missionId,message,previous?.revision||0,previous?.understanding??null);
            if(!current())return;
            form.reset();rememberEdits(['teacherFeedbackForm']);await load();
        },'Feedback sent. '+name+" can read it in My Class > Overview > Your teacher's guidance.");
    });
    rememberEdits(['teacherFeedbackForm']);load();
}
let assignmentPage=0;
const assignmentFilterLabel = node('label',classroomHome ? 'Activity status' : 'Status',null,'teacher-progress-filter');
const assignmentFilter = node('select',null,assignmentFilterLabel);
assignmentFilter.id = 'teacherAssignmentFilter';
for (const [value,label] of [['all',classroomHome ? 'All statuses' : 'All saved assignments'],['published','Published to students'],['draft','Drafts'],['closed','Closed activities'],['withdrawn','Withdrawn activities'],['past-due','Published · due date passed']]) node('option',label,assignmentFilter).value=value;
$('assignmentList').before(assignmentFilterLabel);
assignmentFilter.addEventListener('change',()=>{assignmentPage=0; if (detail) renderPublications('assignment'); });

let assignmentDialog=null,assignmentNew=null,assignmentClose=null,assignmentClassView=null,assignmentPurposeFilter=null;
let assignmentComposerOrigin = null;
let assignmentClearFilters=null,assignmentFilterStatus=null;
const activityPurposeCards = new Map();
function editingPublishedClassActivity() {
    const recordId = $('assignmentForm').dataset.recordId;
    return Boolean(recordId && detail?.assignments.some(item => item.id === recordId && item.status === 'published'));
}
function clearAssignmentFilters() {
    assignmentFilter.value='all';
    if (assignmentPurposeFilter) assignmentPurposeFilter.value='all';
    assignmentFilter.dispatchEvent(new Event('change'));
    assignmentFilter.focus();
}
function openAssignmentComposer(origin){
    if (!assignmentDialog || busy || !workspaceReady || (classroomHome && !classroomCatalogReady)) return;
    if (!assignmentDialog.open) {
        assignmentComposerOrigin = origin instanceof HTMLElement ? origin : assignmentNew;
        assignmentDialog.showModal();
    }
    const mission = $('assignmentMission');
    const purposeCard = activityPurposeCards.get(assignmentPurpose.value);
    const firstField = purposeCard && !purposeCard.disabled ? purposeCard : mission.disabled ? $('assignmentForm').elements.namedItem('instructions') : mission;
    firstField.focus({preventScroll:true});
    assignmentDialog.dispatchEvent(new Event('assignment-compose-open',{bubbles:true}));
}
function closeAssignmentComposer(){
    if (!assignmentDialog?.open || busy) return;
    assignmentDialog.close();
    const origin = assignmentComposerOrigin?.isConnected ? assignmentComposerOrigin : assignmentNew;
    origin.focus({preventScroll:true});
    syncAssignmentBoard();
    syncPublicationIndicators('assignment');
}
function syncAssignmentBoard(){
    if(!assignmentNew)return;
    const form=$('assignmentForm');assignmentNew.textContent=form.dataset.recordId?'Continue editing':form.elements.namedItem('missionId').value||form.elements.namedItem('instructions').value.trim()?'Resume activity':'Plan an activity';assignmentNew.disabled=busy||!workspaceReady||publicationRefreshNeeded.has('assignment')||detail?.classroom.status==='archived'||(classroomHome&&!classroomCatalogReady);assignmentClose.disabled=busy;
    if (classroomHome) {
        $('assignmentComposeTitle').textContent = form.dataset.recordId ? 'Edit activity' : 'Plan an activity';
        $('activityComposerClass').textContent = detail?.classroom.name || '';
        for (const [purpose, control] of activityPurposeCards) {
            control.setAttribute('aria-pressed', String(assignmentPurpose.value === purpose));
            control.disabled = busy || Boolean(form.dataset.recordId);
        }
    }
    if (assignmentClassView) {assignmentClassView.replaceChildren();node('option','Choose a classroom',assignmentClassView).value='';for(const classroom of classes)node('option',classroom.name+(classroom.status==='archived'?' (archived)':''),assignmentClassView).value=classroom.id;assignmentClassView.value=detail?.classroom.id||'';assignmentClassView.disabled=busy||!workspaceReady;}
    assignmentRecipientLabel.hidden=detail?.classroom.status==='active';if(detail?.classroom.status==='active'){assignmentRecipient.value=selected;assignmentRecipientHelp.textContent='For '+detail.classroom.name+'. Published activities appear in My Class.';}
    const personal = assignmentPurpose.value === 'targeted-review';
    if (classroomHome) {
        form.dataset.activityPurpose = assignmentPurpose.value;
        $('classGoalCompletionNote').hidden = personal;
        $('assignmentPurposeNote').hidden = !personal;
        $('personalReviewFocus').hidden = !personal;
        $('activityPurposeChoices').setAttribute('aria-describedby', personal ? 'assignmentPurposeNote' : 'classGoalCompletionNote');
        catalogResults.querySelectorAll('[data-catalog-mission]').forEach(setCatalogLessonAction);
    }
    else $('assignmentPurposeNote').textContent = personal
        ? 'Personal review: selected students revisit a topic. A new passing quiz result and their explanation help you check understanding.'
        : 'Class goal: students open the activity in My Class and pass a fresh quiz to reach the goal. Earlier solo completion stays in their personal journey.';
}
if(hasAssignmentBoard){
    if (!classroomHome) {
        document.body.classList.add('assignment-board-page');const hero=document.querySelector('.teacher-intro');
        const classLabel=node('label','Classroom',hero,'assignment-class-context');assignmentClassView=node('select',null,classLabel);assignmentClassView.id='assignmentClassView';assignmentClassView.addEventListener('change',()=>selectPublicationClass(assignmentClassView));
    } else {
        const status = node('p', '', null, 'teacher-note classroom-catalog-status');
        status.id = 'classroomCatalogStatus';
        status.hidden = true;
        status.setAttribute('role', 'status');
        lessonCatalog.before(status);
        const retry = button('Retry loading lessons', $('teacher-assignments'), loadClassroomCatalog);
        retry.id = 'classroomCatalogRetry';
        retry.hidden = true;
        lessonCatalog.before(retry);
    }
    const editor=$('assignmentForm').closest('.teacher-editor-card'),library=$('assignmentList').closest('.teacher-library-card');
    const boardHeader=node('header',null,null,'assignment-board-heading');for(const child of [...library.children])if(child.matches('.eyebrow,h3,p.teacher-note'))boardHeader.append(child);library.prepend(boardHeader);assignmentNew=button('Plan an activity',boardHeader,openAssignmentComposer,false);assignmentNew.id='assignmentNew';assignmentNew.setAttribute('aria-haspopup','dialog');assignmentNew.setAttribute('aria-controls','assignmentComposeDialog');
    if (classroomHome) {
        const heading = boardHeader.querySelector('h3');
        heading.id = 'classroomActivitiesHeading';
        library.setAttribute('aria-labelledby', heading.id);
        boardHeader.querySelector('.eyebrow')?.remove();
        const catalogSummary = lessonCatalog.querySelector('summary');
        const catalogLabel = catalogSummary.textContent;
        catalogSummary.replaceChildren();
        const catalogIcon = node('span', null, catalogSummary, 'classroom-catalog-icon');
        addAccountIcon(catalogIcon, 'M3 5c4-1 7 0 9 2v13c-2-2-5-3-9-2z M21 5c-4-1-7 0-9 2v13c2-2 5-3 9-2z');
        const catalogCopy = node('span', null, catalogSummary, 'classroom-catalog-copy');
        node('strong', catalogLabel, catalogCopy).id = 'classroomCatalogLabel';
        node('small', 'Find and preview lessons by era or chapter.', catalogCopy).id = 'classroomCatalogDescription';
        const catalogChevron = node('span', null, catalogSummary, 'classroom-catalog-chevron');
        catalogChevron.setAttribute('aria-hidden', 'true');
        addAccountIcon(catalogChevron, 'M6 9l6 6 6-6');
        catalogSummary.setAttribute('aria-labelledby', 'classroomCatalogLabel');
        catalogSummary.setAttribute('aria-describedby', 'classroomCatalogDescription');
    }
    assignmentDialog=node('dialog',null,$('teacher-assignments'),'assignment-compose-dialog');assignmentDialog.id='assignmentComposeDialog';editor.querySelector('h3').id='assignmentComposeTitle';assignmentDialog.setAttribute('aria-labelledby','assignmentComposeTitle');assignmentDialog.append(editor);assignmentClose=button('Close',editor,closeAssignmentComposer);assignmentClose.classList.add('assignment-compose-close');assignmentClose.setAttribute('aria-label','Close activity and keep unsaved work');assignmentDialog.addEventListener('cancel',event=>{event.preventDefault();closeAssignmentComposer();});
    const purposeNote=node('p','',null,'assignment-purpose-note');purposeNote.id='assignmentPurposeNote';purposeLabel.after(purposeNote);
    const reviewHandoff=node('p','',null,'assignment-purpose-note');
    reviewHandoff.id='assignmentReviewHandoff';
    reviewHandoff.setAttribute('role','status');
    reviewHandoff.hidden=true;
    purposeNote.after(reviewHandoff);
    const clearHandoff=()=>{reviewHandoff.hidden=true;reviewHandoff.textContent='';};
    $('assignmentForm').addEventListener('reset',clearHandoff);
    $('assignmentMission').addEventListener('change',clearHandoff);
    assignmentPurpose.addEventListener('change',clearHandoff);
    assignmentRecipient.addEventListener('change',clearHandoff);
    const briefing=node('section',null,null,'assignment-learning-brief');briefing.id='assignmentLearningBrief';briefing.setAttribute('aria-label','Activity learning brief');const preview=node('details',null,null,'assignment-preview-toggle');node('summary','Lesson preview and readiness check',preview);assignmentPreview.before(preview);preview.append(assignmentPreview);preview.before(briefing);
    const due=$('assignmentForm').elements.namedItem('dueDate').closest('label'),visibility=$('assignmentForm').elements.namedItem('status').closest('label'),options=node('div',null,null,'assignment-compose-options');due.before(options);options.append(due,visibility);
    const submitActions=$('assignmentForm').querySelector('.teacher-actions');
    const submitSummary=node('dl',null,null,'assignment-submit-summary');
    submitSummary.id='assignmentSubmitSummary';
    submitSummary.setAttribute('aria-label','Activity before saving');
    submitActions.before(submitSummary);
    if(!classroomHome){
        const dateInput=$('assignmentForm').elements.namedItem('dueDate');
        const controls=node('div',null,null,'activity-date-controls');
        due.before(controls);
        node('span','Due date (optional)',controls);
        controls.append(dateInput);
        syncDeadlineCalendar=mountDeadlineCalendar(dateInput,controls);
        controls.append($('assignmentDueHelp'));
        due.remove();
    }
    if (classroomHome) {
        const form = $('assignmentForm');
        const missionLabel = $('assignmentMission').closest('label');
        const instructions = form.elements.namedItem('instructions').closest('label');
        editor.querySelector('.eyebrow')?.remove();
        editor.querySelector(':scope > .teacher-note').remove();
        const header = node('header', null, null, 'activity-composer-header');
        const icon = node('span', null, header, 'activity-composer-icon');
        addAccountIcon(icon, navigationIcons.assignments);
        const copy = node('div', null, header, 'activity-composer-identity');
        const title = $('assignmentComposeTitle');
        title.textContent = 'Plan an activity';
        copy.append(title);
        node('p', '', copy).id = 'activityComposerClass';
        header.append(assignmentClose);
        editor.prepend(header);
        assignmentDialog.setAttribute('aria-describedby', 'activityComposerClass');
        assignmentRecipientHelp.hidden = true;
        assignmentPurpose.options[0].textContent = 'Class learning goal';
        assignmentPurpose.options[1].textContent = 'Personal review';
        visibility.hidden = true;
        const lesson = node('fieldset', null, null, 'classroom-activity-fields');
        node('legend', 'Lesson and audience', lesson);
        purposeLabel.before(lesson);
        purposeLabel.hidden = true;
        lesson.append(purposeLabel);
        const purposeHeading = node('p', 'Teaching purpose', lesson, 'activity-purpose-heading');
        purposeHeading.id = 'activityPurposeHeading';
        const choices = node('div', null, lesson, 'activity-composer-choices');
        choices.id = 'activityPurposeChoices';
        choices.setAttribute('role', 'group');
        choices.setAttribute('aria-labelledby', purposeHeading.id);
        for (const [value, label, hint, iconPath] of [
            ['class-goal', 'Class goal', 'Whole class', navigationIcons.assignments],
            ['targeted-review', 'Personal review', 'Selected students', navigationIcons.students]
        ]) {
            const card = button('', choices, () => {
                if (assignmentPurpose.value === value) return;
                assignmentPurpose.value = value;
                if (value === 'targeted-review') reviewPicker.open = true;
                assignmentPurpose.dispatchEvent(new Event('change', {bubbles:true}));
            });
            card.classList.add('activity-purpose-card');
            card.dataset.purpose = value;
            const glyph = node('span', null, card, 'activity-purpose-icon');
            addAccountIcon(glyph, iconPath);
            const cardCopy = node('span', null, card, 'activity-purpose-copy');
            node('strong', label, cardCopy);
            node('small', hint, cardCopy);
            activityPurposeCards.set(value, card);
        }
        missionLabel.firstChild.textContent = 'Choose a lesson';
        purposeNote.textContent = 'Students revisit the lesson, pass a fresh quiz, and share a short explanation.';
        const completion = node('div', null, lesson, 'class-goal-completion-note');
        completion.id = 'classGoalCompletionNote';
        const completionIcon = node('span', null, completion, 'class-goal-completion-icon');
        addAccountIcon(completionIcon, 'M5 12l4 4L19 6');
        const completionCopy = node('div', null, completion);
        node('strong', 'How students complete the goal', completionCopy);
        node('p', 'They open the activity in My Class and pass its quiz.', completionCopy);
        lesson.append(purposeNote, completion, missionLabel, briefing, reviewPicker, topicLabel, reflectionLabel, reviewHandoff);
        const guidance = node('fieldset', null, null, 'classroom-activity-fields activity-schedule-fields');
        node('legend', 'Instructions and schedule', guidance);
        lesson.after(guidance);
        const instructionCard = node('div', null, guidance, 'activity-instructions-card');
        const guidanceInput = form.elements.namedItem('instructions');
        guidanceInput.id = 'activityInstructions';
        guidanceInput.rows = 3;
        guidanceInput.setAttribute('aria-describedby', 'activityInstructionsHelp');
        instructions.htmlFor = guidanceInput.id;
        instructions.firstChild.remove();
        const instructionCopy = activityFieldHeader(instructionCard, instructions, 'M5 4h14v16H5z M8 8h8m-8 4h8m-8 4h5');
        node('span', 'Review guidance', instructions).id = 'activityInstructionsTitle';
        node('small', 'Required', instructions, 'activity-field-requirement').id = 'activityInstructionsRequirement';
        node('p', '', instructionCopy).id = 'activityInstructionsHelp';
        instructionCard.append(guidanceInput);
        node('p', '', instructionCard, 'activity-instructions-count').id = 'activityInstructionsCount';
        guidance.append(options);
        const deadline = node('div', null, null, 'class-goal-deadline');
        deadline.id = 'classGoalDeadline';
        due.before(deadline);
        const dateInput = form.elements.namedItem('dueDate');
        due.firstChild.remove();
        const help = $('assignmentDueHelp');
        const deadlineHeading = node('div', null, null, 'activity-deadline-heading');
        const deadlineCopy = activityFieldHeader(deadline, deadlineHeading, 'M4 6h16v14H4zM4 10h16M8 4v4m8-4v4');
        node('strong', 'Due date', deadlineHeading).id = 'activityDeadlineTitle';
        node('small', 'Optional', deadlineHeading, 'activity-field-requirement');
        help.textContent = 'A deadline does not lock the lesson.';
        deadlineCopy.append(help);
        dateInput.hidden = true;
        dateInput.removeAttribute('aria-describedby');
        deadline.append(dateInput);
        due.remove();
        const dateControls = node('div', null, deadline, 'activity-date-controls');
        dateControls.setAttribute('role', 'group');
        dateControls.setAttribute('aria-labelledby', 'activityDeadlineTitle');
        dateControls.setAttribute('aria-describedby', help.id);
        syncDeadlineCalendar=mountDeadlineCalendar(dateInput,dateControls);
        const deadlineFooter = node('div', null, deadline, 'class-goal-deadline-footer');
        const deadlineStatus = node('p', 'No deadline set', deadlineFooter);
        deadlineStatus.id = 'classGoalDeadlineStatus';
        deadlineStatus.setAttribute('role', 'status');
        const clearDeadline = button('Clear date', deadlineFooter, () => {
            if (busy || dateInput.disabled) return;

            dateInput.value = '';
            dateInput.dispatchEvent(new Event('input', {bubbles:true}));
            dateControls.querySelector('.nc-trigger').focus({preventScroll:true});
        });
        clearDeadline.id = 'clearClassGoalDeadline';
        clearDeadline.hidden = true;
        const reviewFocus = node('fieldset', null, null, 'classroom-activity-fields personal-review-focus');
        reviewFocus.id = 'personalReviewFocus';
        reviewFocus.hidden = true;
        node('legend', 'Review focus and question', reviewFocus);
        guidance.before(reviewFocus);
        const lockedFocus = node('p', 'The focus and question are fixed once the review is assigned.', reviewFocus, 'review-focus-lock');
        lockedFocus.id = 'personalReviewFocusLocked';
        lockedFocus.hidden = true;
        for (const [field, control, title, path] of [
            [topicLabel, reviewTopic, 'What to revisit', 'M3 5c4-1 7 0 9 2v14c-2-2-5-3-9-2z M21 5c-4-1-7 0-9 2v14c2-2 5-3 9-2z'],
            [reflectionLabel, reflectionQuestion, 'Reflection question', 'M3 5h18v12H9l-6 4z M7 9h10m-10 4h7']
        ]) {
            const card = node('div', null, reviewFocus, 'review-focus-card');
            field.firstChild.remove();
            const copy = activityFieldHeader(card, field, path);
            node('span', title, field);
            card.append(control);
            if (control === reviewTopic) {
                field.htmlFor = control.id;
                node('p', '', copy).id = 'personalReviewFocusHelp';
                control.setAttribute('aria-describedby', 'personalReviewFocusHelp');
            } else {
                control.id = 'personalReviewQuestion';
                field.htmlFor = control.id;
                control.rows = 3;
                control.placeholder = 'Write a question for this student…';
                node('p', 'Students answer after passing the review quiz.', copy);
                const meta = node('div', null, card, 'review-question-meta');
                meta.id = 'personalReviewQuestionMeta';
                const help = node('p', 'Leave blank to use the default question.', meta);
                help.id = 'personalReviewQuestionHelp';
                const count = node('span', '', meta);
                count.id = 'personalReviewQuestionCount';
                control.setAttribute('aria-describedby', help.id);
                const standard = node('div', null, card, 'review-default-question');
                standard.id = 'personalReviewDefaultQuestion';
                node('strong', 'Default question', standard);
                node('p', defaultReflectionQuestion, standard);
                const absent = node('p', 'This review was assigned without a reflection question.', card, 'review-question-absent');
                absent.id = 'personalReviewQuestionAbsent';
                absent.hidden = true;
            }
        }
        submitSummary.remove();
        const readiness = node('details', null, null, 'activity-readiness-toggle');
        preview.after(readiness);
        for (const [panel, label, hint, path] of [
            [preview, 'Preview student activity', 'Review the instructions and due date students will see.', 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'],
            [readiness, 'Check student readiness', 'See who can start the lesson and who needs earlier lessons.', 'M4 19V5m5 14v-5m5 5v-8m5 8V8 M3 19h18']
        ]) {
            const summary = panel.querySelector('summary') || node('summary', null, panel);
            summary.replaceChildren();
            addAccountIcon(node('span', null, summary, 'activity-check-icon'), path);
            const copy = node('span', null, summary, 'activity-check-copy');
            node('strong', label, copy);
            node('small', hint, copy);
        }
        classroomReadiness = node('section', null, readiness, 'activity-readiness-content');
    }
    const toolbar=node('div',null,null,'assignment-board-filters');assignmentFilterLabel.before(toolbar);toolbar.append(assignmentFilterLabel);const purpose=node('label','Teaching purpose',toolbar);assignmentPurposeFilter=node('select',null,purpose);assignmentPurposeFilter.id='assignmentPurposeFilter';for(const [value,label]of [['all','All activities'],['class-goal','Class goals'],['targeted-review','Personal reviews']])node('option',label,assignmentPurposeFilter).value=value;assignmentPurposeFilter.addEventListener('change',()=>{assignmentPage=0;if(detail)renderPublications('assignment');});
    toolbar.setAttribute('role','group');
    toolbar.setAttribute('aria-label','Filter learning activities');
    assignmentClearFilters=button('Clear filters',toolbar,clearAssignmentFilters);
    assignmentClearFilters.classList.add('lp-button','lp-button-secondary');
    assignmentClearFilters.disabled=true;
    assignmentFilterStatus=node('p','',toolbar,'teacher-note assignment-filter-status');
    assignmentFilterStatus.setAttribute('role','status');
    assignmentFilterStatus.setAttribute('aria-atomic','true');
}

function syncPublicationIndicators(kind){
    const form=$(kind+'Form'),state=$(kind+'FormState'),unsent=$(kind+'Unsent');if(!form||!state)return;
    const dirty=formBaselines.has(form.id)&&formSignature(form)!==formBaselines.get(form.id),dialog=form.closest('dialog');
    const pending=publicationWrites.get(kind),uncertain=pending?.uncertain===true;const error=form.dataset.operationError;
    const unsavedText = classroomHome ? 'Unsaved changes' : 'Unsaved changes. Save to keep these edits.';
    const text=uncertain?'Save not confirmed. Check save status before submitting again. Your text is kept.':error?error:dirty?unsavedText:form.dataset.recordId?'Saved record open for editing.':'Not saved yet. Students cannot see this work.';
    if(state.textContent!==text)state.textContent=text;state.dataset.state=uncertain||error?'error':dirty?'unsaved':'idle';const draft=form.querySelector('.publication-save-draft');if(draft)draft.hidden=classroomHome&&kind==='assignment'?editingPublishedClassActivity():form.elements.namedItem('status').value!=='published';const check=$(kind+'CheckSave');if(check){check.hidden=!uncertain;check.disabled=busy;}if(uncertain)for(const control of form.querySelectorAll('input,select,textarea,button[type=submit],.publication-save-draft'))control.disabled=true;
    if(kind==='announcement'){
        state.hidden=!uncertain&&!error&&!dirty;
        $('announcementCancel').hidden=dirty||!form.dataset.recordId;
    }
    unsent.hidden=!dirty||!!dialog?.open;
    for(const control of document.querySelectorAll('[data-discard-publication="'+kind+'"]')){control.hidden=!dirty;control.disabled=busy;}
}
function showPublicationSuccess(kind,values,recipientCount=1,updatedPublishedPost=false){
    const notice=$(kind+'SaveNotice');
    if(!notice)return;
    notice.querySelectorAll('.publication-refresh').forEach(node=>node.remove());
    notice.hidden=false;
    notice.dataset.state='success';
    const classroom=classes.find(c=>c.id===selected)?.name||'the selected classroom';
    const feedback=notice.querySelector('p');
    if(values.status==='draft')feedback.textContent=`Draft saved for ${classroom}. Hidden from students.`;
    else if(updatedPublishedPost)feedback.textContent=`Announcement updated for ${classroom}. Students can see the updated post.`;
    else if(kind==='assignment'&&values.assignmentType==='targeted-review')feedback.textContent=`Personal review published for ${recipientCount} ${recipientCount===1?'student':'students'} in ${classroom}. Students can find it in My Class > Activities.`;
    else feedback.textContent=`${kind==='announcement'?'Announcement':'Class goal'} published to ${classroom}. Students can see it in My Class.`;
}
for (const kind of [hasAnnouncementBoard && 'announcement', hasAssignmentBoard && 'assignment'].filter(Boolean)) {
    const form=$(kind+'Form'),library=$(kind+'List').closest('.teacher-library-card'),noun=kind==='announcement'?'message':'activity';
    const notice=node('section',null,null,'publication-save-notice lp-status-panel');notice.id=kind+'SaveNotice';notice.hidden=true;node('p','',notice).setAttribute('role','status');button('Dismiss',notice,()=>{notice.hidden=true;}).setAttribute('aria-label','Dismiss save confirmation');library.querySelector('header').after(notice);
    const unsent=node('section',null,null,'publication-unsent');unsent.id=kind+'Unsent';unsent.hidden=true;node('p','You have unsaved '+noun+' changes on this page. Use Resume to continue.',unsent);notice.after(unsent);
    const state=node('p','',null,'publication-form-state');state.id=kind+'FormState';state.setAttribute('role','status');form.querySelector('.teacher-actions').before(state);
    const checkSave=button('Check save status',form.querySelector('.teacher-actions'),()=>checkPublicationSave(kind));checkSave.id=kind+'CheckSave';checkSave.hidden=true;
    const discard=async ()=>{if(busy)return;if(publicationWrites.get(kind)?.uncertain){message('Check save status before discarding. The previous save may already have reached the server.',true);return;}if(!(await appConfirm('Discard unsaved '+noun+' changes? Your saved records stay unchanged.')))return;$(kind+'Cancel').click();$(kind==='announcement'?'announcementNew':'assignmentNew')?.focus({preventScroll:true});};
    const actions=form.querySelector('.teacher-actions');
    if(kind==='assignment'){
        const saveDraft=button('Save draft',actions,()=>{
            if (classroomHome) return;
            form.elements.namedItem('status').value='draft';form.dispatchEvent(new Event('change',{bubbles:true}));form.requestSubmit();
        });
        if (classroomHome) saveDraft.type = 'submit';
        saveDraft.classList.add('publication-save-draft');
    }
    for(const host of [actions,unsent]){const control=button('Discard changes',host,discard);control.dataset.discardPublication=kind;control.classList.add('publication-discard');}
    if (classroomHome && kind === 'assignment') {
        const body = node('div', null, null, 'activity-composer-body');
        const footer = node('div', null, null, 'activity-composer-footer');
        body.append(...[...form.children].filter(child => child !== state && child !== actions));
        footer.append(state, actions.querySelector('.publication-discard'), actions);
        form.append(body, footer);
        actions.setAttribute('aria-label', 'Save or publish activity');
    }
    if (classroomHome && kind === 'announcement') {
        const body = node('div', null, null, 'classroom-announcement-composer-body');
        const footer = node('div', null, null, 'classroom-announcement-composer-footer');
        const writing = node('div', null, body, 'classroom-announcement-writing');
        const messageField = form.elements.namedItem('body');
        const messageLabel = messageField.closest('label');
        writing.append(...[...form.children].filter(child => child !== state && child !== actions && child !== announcementPreviewToggle));
        messageField.id = 'classroomAnnouncementMessage';
        messageLabel.htmlFor = messageField.id;
        const messageHeader = node('div', null, null, 'classroom-announcement-message-header');
        messageLabel.replaceWith(messageHeader);
        messageHeader.append(messageLabel, announcementCount);
        messageHeader.after(messageField);
        body.append(announcementPreviewToggle);
        const changes = node('div', null, footer, 'classroom-announcement-changes');
        changes.append(state, actions.querySelector('.publication-discard'));
        node('p', 'Drafts are private.', footer, 'classroom-announcement-visibility').id = 'classroomAnnouncementVisibility';
        footer.append(actions);
        form.append(body, footer);
        actions.setAttribute('aria-label', 'Save or publish announcement');
    }
    form.addEventListener('reset',()=>{
        delete form.dataset.recordId;
        delete form.dataset.assignmentType;
        delete form.dataset.expectedPublicationVersion;
        publicationWrites.delete(kind);
        delete form.dataset.operationError;
    });
    for(const eventName of ['input','change'])form.addEventListener(eventName,()=>{delete form.dataset.operationError;const notice=$(kind+'SaveNotice');if(notice)notice.hidden=true;syncPublicationIndicators(kind);});
}

function currentPublication(kind,attempt){
    return publicationWrites.get(kind)===attempt && attempt.generation===epoch &&
        attempt.owner===auth.currentUser && attempt.recordId===($(kind+'Form').dataset.recordId||null);
}
async function finishPublicationSave(kind,attempt){
    if(!currentPublication(kind,attempt))return;
    const form=$(kind+'Form'),className=classes.find(c=>c.id===attempt.classId)?.name||'your classroom',generation=epoch;
    publicationWrites.delete(kind);form.reset();delete form.dataset.recordId;delete form.dataset.operationError;$(kind+'Cancel').hidden=true;rememberEdits([form.id]);
    const dialog=form.closest('dialog');if(dialog?.open)dialog.close();
    let refreshError=null;try{await refresh(attempt.classId);}catch(error){refreshError=error;}
    if(generation!==epoch)return refreshError;
    if (classroomHome && refreshError) {
        publicationRefreshNeeded.add(kind);
        if (kind === 'announcement' && noticeboardResultCount) noticeboardResultCount.hidden = true;
    }
    if (kind === 'announcement') {
        renderAnnouncementRecipients();
        renderAnnouncementPreview();
        announcementFilter.value = attempt.values.status;
        announcementPage = 0;
        if (noticeboardSearch) noticeboardSearch.value = '';
    } else {
        renderAssignmentRecipients();
        renderAssignmentPreview();
        assignmentFilter.value = attempt.values.status;
        const purpose = attempt.values.assignmentType || 'class-goal';
        if (assignmentPurposeFilter && assignmentPurposeFilter.value !== 'all') assignmentPurposeFilter.value = purpose;
        assignmentPage = 0;
    }
    const root=$(kind+'List');if(!refreshError&&detail?.classroom.id===attempt.classId)renderPublications(kind);else{root.replaceChildren();node('p','Your save was confirmed. This list could not refresh; refresh the saved list to view it.',root,'teacher-note');}
    rememberEdits([form.id]);showPublicationSuccess(kind,attempt.values,attempt.targets?.length||1,attempt.updatedPublishedPost);
    const notice=$(kind+'SaveNotice');
    if(refreshError&&notice){
        notice.dataset.state='refresh-needed';
        notice.querySelector('p').textContent='Saved successfully for '+className+'. Refresh the saved list to see your changes. Do not submit again.';
        const retry=button('Refresh saved list',notice,async ()=>{
            if(!(await allowDiscard()))return;
            await task(async()=>{
                await refresh(attempt.classId);
                notice.hidden=true;
            },'Saved list refreshed.');
            if(notice.hidden&&generation===epoch)$(kind==='announcement'?'announcementNew':'assignmentNew')?.focus();
        });
        retry.classList.add('publication-refresh');
    }
    if(kind==='assignment'){
        const confirmation=notice?.querySelector('[role=status]');
        if(confirmation){confirmation.tabIndex=-1;confirmation.focus();}
    }else if (classroomHome && notice) {
        const confirmation = notice.querySelector('[role="status"]');
        confirmation.tabIndex = -1;
        confirmation.focus({preventScroll:true});
    } else $('announcementNew')?.focus({preventScroll:true});
    return refreshError;
}
function checkPublicationSave(kind){const attempt=publicationWrites.get(kind);if(!attempt||busy)return;task(async()=>{
    const loaded=await loadTeacherClass(attempt.classId),rows=kind==='announcement'?loaded.announcements:loaded.assignments,found=attempt.ids.filter(id=>rows.some(row=>row.id===id));
    if(!currentPublication(kind,attempt))return;
    const expected=publishedDetails(kind,attempt.values);
    if(kind==='assignment'){
        if(attempt.values.assignmentType==='targeted-review')for(const key of ['reviewTopic','reviewSceneId','reflectionQuestion'])expected[key]=String(attempt.values[key]||'').trim();
        expected.dueAt=assignmentDueMillis(attempt.values.dueDate);
    }
    const matches=attempt.ids.every((id,index)=>{const row=rows.find(item=>item.id===id);return row&&Object.entries(expected).every(([key,value])=>key==='dueAt'?(row.dueAt?.toMillis?.()??null)===value:row[key]===value)&&(!attempt.targets||row.userId===attempt.targets[index]);});
    if(found.length===attempt.ids.length&&matches){
        const refreshError=await finishPublicationSave(kind,attempt);
        if(attempt.generation===epoch&&attempt.owner===auth.currentUser)message(refreshError?'Save confirmed. Refresh the saved list to see your changes.':'Save confirmed. Your record was not submitted again.');
    }
    else if(!found.length||(attempt.recordId&&found.length===1&&!matches)){attempt.uncertain=false;delete $(kind+'Form').dataset.operationError;if($(kind+'FormState'))$(kind+'FormState').textContent='Your changes were not confirmed in the saved record. Your text is kept; you may try saving again.';message('No saved record found. Your text is kept; you may try saving again.');}
    else throw Error('Some saved records were found. Do not submit again. Refresh the classroom to check these activities.');
});}
function showAssignmentResult(panel, student, assignment, focus=true) {
    const record=student.record;
    panel.replaceChildren();
    panel.hidden=false;
    panel.dataset.userId=student.userId;
    const title=node('h4','Saved result for '+student.name,panel);
    title.tabIndex=-1;
    if(Number.isFinite(record?.latest)){
        const outcome=record.latestPassed===true?' · Passed':record.latestPassed===false?' · Below the passing goal':'';
        node('p','Latest quiz: '+record.latest+'%'+outcome,panel,'teacher-assignment-result-score');
        if(record.latestAt)node('p','Saved '+date(record.latestAt)+' (Philippine time)',panel,'teacher-note');
    }else node('p','A submission is recorded. A single latest score could not be verified.',panel);
    node('p',record?.completed?'The student has met this assignment’s passing goal.':assignment.status==='published'?'The student can review the lesson and submit another attempt.':'The saved result stays in the activity history.',panel);
    if(focus)title.focus();
}
async function openAssignmentFeedback(item, student, trigger, onSaved, request) {
    const classId=selected,generation=epoch,user=auth.currentUser;
    if(busy||!classId||!user||detail?.classroom.status!=='active'||$('assignmentFeedbackForm'))return;
    const dialog=node('dialog',null,$('teacher-main'),'teacher-assignment-feedback-dialog');
    const title=node('h3','Feedback for '+student.name,dialog);title.id='assignmentFeedbackTitle';dialog.setAttribute('aria-labelledby',title.id);
    node('p',item.title+' · '+detail.classroom.name,dialog,'teacher-note');
    const status=node('p','Checking saved feedback…',dialog,'teacher-note');status.setAttribute('role','status');
    const form=node('form',null,dialog);form.id='assignmentFeedbackForm';
    const label=node('label','Your guidance',form),body=node('textarea',null,label);
    body.name='body';body.maxLength=1500;body.required=true;body.rows=5;body.disabled=true;
    const actions=node('div',null,form,'teacher-actions');
    const submit=node('button','Send feedback',actions);submit.type='submit';submit.disabled=true;
    let saving=false, revision=null, expectedResponse=null, baseline='';
    const current=()=>epoch===generation&&selected===classId&&auth.currentUser===user&&dialog.isConnected;
    async function close(){
        if(saving)return;
        if(body.value!==baseline&&!(await appConfirm('Discard your unsent guidance?')))return;
        dialog.close();
    }
    button('Close',actions,close);
    dialog.addEventListener('cancel',event=>{event.preventDefault();void close();});
    dialog.addEventListener('close',()=>{dialog.remove();formBaselines.delete(form.id);if(trigger.isConnected)trigger.focus();},{once:true});
    form.addEventListener('submit',async event=>{
        event.preventDefault();
        if(saving||revision===null||!current())return;
        if(!body.value.trim()){status.textContent='Write a short next step for this student.';body.focus();return;}
        saving=true;submit.disabled=body.disabled=true;status.textContent='Saving feedback…';
        try{
            await sendTeacherFeedback(classId,student.userId,item.missionId,body.value,revision,expectedResponse);
            if(current()){
                baseline=body.value;
                rememberEdits([form.id]);
                dialog.close();
                onSaved?.();
                message('Feedback saved for '+student.name+'. It appears in My Class under teacher guidance.',false,'success');
            }
        }catch(error){if(current())status.textContent=operationError(error);}
        finally{saving=false;if(current()){submit.disabled=body.disabled=false;}}
    });
    rememberEdits([form.id]);
    dialog.showModal();
    try{
        const previous=(await loadTeacherFeedback(classId,student.userId,item.missionId)).find(feedback=>feedback.missionId===item.missionId);
        if(!current())return;
        if(request&&(request.revision!==previous?.revision||feedbackAnswer(previous)!=='needs-help')){
            status.textContent='This request has changed. Close this window and check for updates.';
            return;
        }
        expectedResponse=previous?.understanding??null;
        if(previous){showFeedbackAnswer(dialog,previous);dialog.append(form);}
        revision=previous?.revision||0;
        body.value=baseline=previous?.body||'';
        rememberEdits([form.id]);
        submit.textContent=previous?'Update feedback':'Send feedback';
        submit.disabled=body.disabled=false;
        status.textContent=previous?'Updating this guidance replaces the earlier message for this mission.':'The student can read this guidance in My Class.';
        body.focus();
    }catch(error){if(current())status.textContent='Saved feedback could not be checked. Close this window and try again. '+operationError(error);}
}

let assignmentProgressFeed;
function closeAssignmentProgress(){
    if(!assignmentProgressFeed)return;
    assignmentProgressFeed.stop?.();
    clearTimeout(assignmentProgressFeed.timer);
    assignmentProgressFeed.host.hidden=true;
    const trigger = assignmentProgressFeed.trigger;
    if (trigger) {
        trigger.setAttribute('aria-expanded', 'false');
        trigger.textContent = 'View progress';
    }
    assignmentProgressFeed=null;
}
function renderPublishedClassroomActivity(row, item) {
    row.classList.add('classroom-published-activity');
    const personal = item.assignmentType === 'targeted-review';
    const mission = missions.find(entry => entry.id === item.missionId);
    const header = node('header', null, row, 'published-activity-heading');
    const artwork = chapterArtworkFor(item.chapterId)?.src;
    if (artwork) {
        const image = node('img', null, header, 'published-activity-art');
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        image.addEventListener('error', () => image.remove(), {once:true});
        image.src = artwork;
    }
    const type = node('div', null, header, 'published-activity-type');
    const purpose = node('p', null, type, 'published-activity-purpose');
    addAccountIcon(purpose, personal ? navigationIcons.students : navigationIcons.assignments);
    node('span', personal ? 'Personal review' : 'Class goal', purpose);
    node('span', 'Published', type, 'published-activity-status');
    node('h3', item.title, header);
    if (mission?.chapterTitle) node('p', mission.chapterTitle, header, 'published-activity-chapter');

    const metadata = node('dl', null, row, 'published-activity-meta');
    const audience = node('div', null, metadata);
    node('dt', 'Assigned to', audience);
    const recipient = node('dd', personal ? names.get(item.userId) || 'Student account ' + String(item.userId || '').slice(-8) : 'Whole class', audience);
    if (personal && item.userId) recipient.dataset.reviewRecipient = item.userId;
    const deadline = node('div', null, metadata);
    node('dt', 'Due date', deadline);
    const dueMillis = item.dueAt?.toMillis?.();
    const due = node('dd', Number.isFinite(dueMillis) ? rosterCompletionDate.format(dueMillis) : 'No due date', deadline);
    if (Number.isFinite(dueMillis)) {
        const time = classroomDeadlineTime.format(dueMillis);
        node('small', time + ' PHT', due, 'published-deadline-time');
        if (dueMillis < Date.now()) node('small', 'Deadline passed', due, 'published-deadline-past');
    }

    const goal = missionGoal(mission);
    const options = node('div', null, row, 'published-activity-options');
    if (goal || item.instructions || item.reflectionQuestion || !mission) {
        const handout = node('details', null, options, 'published-activity-details');
        node('summary', 'Activity details', handout);
        const content = node('div', null, handout);
        for (const [label, value] of [['Learning objective', goal], ['Instructions', item.instructions], ['Reflection question', item.reflectionQuestion]]) {
            if (!value) continue;
            node('h4', label, content);
            node('p', value, content);
        }
        if (!mission) node('p', 'This lesson is no longer available in the catalog.', content);
    }
    return options;
}
const publishedProgressLabels = {
    passed: 'Passed',
    review: 'Review suggested',
    waiting: 'Awaiting quiz',
    locked: 'Earlier lessons needed',
    ended: 'Ended',
    unavailable: 'Unavailable'
};
function renderPublishedProgressStudent(list, student, item, headings) {
    const row = node('li', null, list, 'published-progress-student');
    const top = node('div', null, row, 'published-student-heading');
    const identity = node('div', null, top);
    node('h5', student.name, identity);
    const status = node('span', student.values[1], identity, 'published-student-status');
    status.dataset.state = student.category;
    const review = item.assignmentType === 'targeted-review';
    const score = review ? student.record?.latest : student.record?.bestScore;
    if (student.submission === 'submitted' && Number.isFinite(score)) {
        const mark = node('div', null, top, 'published-student-score');
        node('strong', `${score}%`, mark);
        node('span', review ? 'Latest quiz' : 'Best quiz', mark);
    }
    const details = node('details', null, row, 'published-student-details');
    details.dataset.studentId = student.userId;
    const summary = node('summary', 'Details and follow-up', details);
    summary.setAttribute('aria-label', 'Details and follow-up for ' + student.name);
    const facts = node('dl', null, details, 'published-student-facts');
    headings.slice(3).forEach((heading, index) => {
        const fact = node('div', null, facts);
        node('dt', heading, fact);
        node('dd', student.values[index + 3], fact);
    });
    return details;
}
function renderNoticeboardPost(row, item) {
    row.classList.add('classroom-announcement-post');
    const post = node('details', null, row, 'classroom-announcement-post-detail');
    post.setAttribute('name', 'classroom-noticeboard-posts');
    const summary = node('summary', null, post, 'classroom-announcement-post-heading');
    const icon = node('span', null, summary, 'classroom-announcement-post-icon');
    icon.setAttribute('aria-hidden', 'true');
    addAccountIcon(icon, navigationIcons.announcements);
    const copy = node('span', null, summary, 'classroom-announcement-post-copy');
    const title = node('span', item.title, copy, 'classroom-announcement-post-title');
    title.id = 'classroom-announcement-title-' + item.id;
    row.setAttribute('aria-labelledby', title.id);
    summary.setAttribute('aria-labelledby', title.id);
    node('span', item.body, copy, 'classroom-announcement-post-preview').setAttribute('aria-hidden', 'true');
    const published = item.status === 'published';
    const stamp = (published ? item.publishedAt : item.updatedAt) || item.updatedAt;
    const milliseconds = stamp?.toMillis?.();
    if (Number.isFinite(milliseconds)) {
        const time = node('time', date(stamp) + ' PHT', summary, 'announcement-post-date');
        time.dateTime = new Date(milliseconds).toISOString();
        time.id = 'classroom-announcement-date-' + item.id;
        summary.setAttribute('aria-describedby', time.id);
    }
    const content = node('div', null, post, 'classroom-announcement-post-content');
    node('p', item.body, content, 'classroom-announcement-message');
    return content;
}
function renderPublications(kind) {
    if (kind === 'assignment') {
        activityCatalogRenderPending = false;
        closeAssignmentProgress();
    }
    const root = $(kind + 'List'); root.replaceChildren();
    if (publicationRefreshNeeded.has(kind)) {
        if (kind === 'announcement' && noticeboardResultCount) noticeboardResultCount.hidden = true;
        node('p', 'Your save was confirmed. Use Refresh saved list to see the new version.', root, 'teacher-note');
        return;
    }
    const rows = kind === 'announcement' ? detail.announcements : detail.assignments;
    if (kind === 'announcement') {
        if(!classroomHome&&hasAnnouncementBoard&&announcementFilter.value==='draft'&&!rows.some(item=>item.status==='draft'))announcementFilter.value='published';
        syncAnnouncementTabs();
        $('announcementSummary').textContent=classroomHome
            ? detail.classroom.status === 'archived' ? 'Saved posts for this archived classroom.' : 'Share reminders and updates with your class.'
            : 'Students see published posts in My Class → Announcements.';
    }
    if (kind === 'assignment') {
        const summary = $('assignmentSummary');
        const groups = ['published', 'draft', 'closed', 'withdrawn'].map(status => [status, rows.filter(item => item.status === status).length]);
        if (classroomHome) {
            summary.textContent = rows.length ? groups.filter(([, count]) => count > 0)
                .map(([status, count]) => `${count} ${status === 'draft' ? count === 1 ? 'private draft' : 'private drafts' : status}`).join(' · ')
                : detail.classroom.status === 'archived' ? 'Activity history for this archived classroom.' : 'Plan shared missions or personal reviews for this class.';
            assignmentFilterLabel.parentElement.hidden = rows.length === 0;
            if (!rows.length) {
                const empty = node('div', null, root, 'classroom-activity-empty');
                const icon = node('span', null, empty, 'classroom-catalog-icon');
                addAccountIcon(icon, navigationIcons.assignments);
                const copy = node('div', null, empty);
                node('h4', 'No saved activities yet', copy);
                node('p', detail.classroom.status === 'archived' ? 'This class has no saved activities to review.' : 'Select Plan an activity to choose a lesson and set a learning goal.', copy);
            }
        } else {
            summary.textContent = groups.map(([status, count]) => `${count} ${status === 'draft' ? 'drafts' : status}`).join(' · ');
            if (!rows.length) node('p', 'No activities yet. Select Plan an activity to get started.', root);
        }
    }
    const noticeboardQuery = kind === 'announcement' && noticeboardSearch ? noticeboardSearch.value.trim().toLocaleLowerCase() : '';
    const filteredRows = kind === 'assignment' ? rows.filter(item=>!assignmentPurposeFilter||assignmentPurposeFilter.value==='all'||(item.assignmentType||'class-goal')===assignmentPurposeFilter.value).filter(item => assignmentFilter.value === 'all' || assignmentFilter.value === item.status || (assignmentFilter.value === 'past-due' && item.status === 'published' && Number.isFinite(item.dueAt?.toMillis?.()) && item.dueAt.toMillis() < Date.now())) : rows.filter(item =>
        (announcementFilter.value === 'all' || item.status === announcementFilter.value)
        && (!noticeboardQuery || item.title?.toLocaleLowerCase().includes(noticeboardQuery) || item.body?.toLocaleLowerCase().includes(noticeboardQuery))
    );
    if (kind==='assignment' && assignmentFilterStatus) {
        const filtered=assignmentFilter.value!=='all'||assignmentPurposeFilter.value!=='all';
        assignmentClearFilters.disabled=!filtered;
        if (classroomHome) assignmentFilterStatus.hidden = !filtered;
        assignmentFilterStatus.textContent=filtered
            ? `${filteredRows.length} of ${rows.length} saved activities match.`
            : `${rows.length} saved ${rows.length===1?'activity':'activities'}.`;
    }
    if (noticeboardQuery && !filteredRows.length) {
        renderAnnouncementEmpty('No matching announcements', 'Try a different word or search in the other tab.');
    } else if (kind==='announcement'&&!filteredRows.length){
        const state=announcementFilter.value;
        const archived=detail.classroom.status==='archived';
        const title=state==='draft'?'No saved drafts':state==='published'?'No published announcements':'No saved announcements';
        const description=archived?'This classroom’s noticeboard is read-only.':state==='draft'?'Drafts you save will appear here for you to finish later.':'Use New announcement to share an update with this class.';
        renderAnnouncementEmpty(title,description);
    }
    if (kind === 'assignment' && rows.length && !filteredRows.length) {
        const empty=node('div',null,root,'teacher-assignment-no-matches');
        node('strong','No activities match',empty);
        node('p','Change the status or teaching purpose to see more activities.',empty,'teacher-note');
        if (!assignmentClearFilters) button('Clear assignment filters', empty, clearAssignmentFilters);
    }
    const sortedPublications=[...filteredRows].sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
    if(kind==='assignment')assignmentPage=Math.min(assignmentPage,Math.max(0,Math.ceil(sortedPublications.length/6)-1));
    const announcementPages = kind === 'announcement' ? Math.ceil(sortedPublications.length / announcementPageSize) : 0;
    if (kind === 'announcement') announcementPage = Math.min(announcementPage, Math.max(0, announcementPages - 1));
    const pageStart = kind === 'announcement' ? announcementPage * announcementPageSize : assignmentPage * 6;
    const pageRows = sortedPublications.slice(pageStart, pageStart + (kind === 'announcement' ? announcementPageSize : 6));
    if (kind === 'announcement' && noticeboardResultCount) {
        noticeboardSearch.closest('label').hidden = !rows.length;
        noticeboardResultCount.textContent = noticeboardQuery && announcementPages < 2
            ? `${pageRows.length} ${pageRows.length === 1 ? 'match' : 'matches'}`
            : pageRows.length ? `Showing ${pageStart + 1}–${pageStart + pageRows.length} of ${sortedPublications.length}` : '';
        noticeboardResultCount.hidden = !noticeboardResultCount.textContent;
    }
    pageRows.forEach((item, index) => {
        const row = node('article', null, root, 'teacher-item');
        row.dataset.publicationId = item.id;row.dataset.publicationStatus=item.status;row.dataset.activityPurpose=item.assignmentType||'class-goal';
        const publishedCard = classroomHome && kind === 'assignment' && item.status === 'published';
        const publishedOptions = publishedCard ? renderPublishedClassroomActivity(row, item) : null;
        const classroomPost = classroomHome && kind === 'announcement';
        let postContent;
        if (classroomPost) {
            postContent = renderNoticeboardPost(row, item);
        } else if (!publishedCard) {
            if (kind === 'assignment') {
                const meta = node('div', null, row, 'teacher-assignment-labels');
                node('span', item.assignmentType === 'targeted-review' ? 'PERSONAL REVIEW' : 'CLASS LEARNING GOAL', meta, 'eyebrow');
                const labels = {draft:'Private draft', published:'Published', closed:'Closed', withdrawn:'Withdrawn'};
                if (labels[item.status]) node('span', labels[item.status], meta, 'teacher-assignment-status');
            } else {
                const meta=node('div',null,row,'announcement-post-meta');
                node('span',item.status==='published'?'Published':'Private draft',meta,'announcement-post-status');
                const stamp=item.status==='published'?item.publishedAt:item.updatedAt;
                if(stamp)node('span',(item.status==='published'?'Posted or updated ':'Draft saved ')+date(stamp)+' PHT',meta,'announcement-post-date');
            }
            if (item.assignmentType === 'targeted-review') {
                const student = node('p', 'For ' + (names.get(item.userId) || 'student account ' + item.userId.slice(-8)), row, 'teacher-note assignment-recipient-name');
                student.dataset.reviewRecipient = item.userId;
            }
            node('h3', item.title, row);
            if(kind==='assignment')node('p', item.status === 'published' ? (item.assignmentType==='targeted-review'?'Private review for this student':'Shared learning goal for this class') : item.status==='closed'?'Closed - finished; earlier results and messages remain readable':item.status==='withdrawn'?'Withdrawn - cancelled and no longer required':'Draft - visible only to you', row, 'teacher-note');
            if (kind === 'assignment') {
                const mission = missions.find(m => m.id === item.missionId);
                node('p', mission?.chapterTitle || 'Chapter title unavailable (' + item.chapterId + ')', row, 'teacher-note');
                if (missionGoal(mission)) node('p', 'Learning goal: ' + missionGoal(mission), row);
                if (!mission) node('p', 'This mission is no longer in the available catalog. Choose an available mission when editing.', row, 'teacher-note');
                const assignmentMeta = node('div', null, row, 'teacher-assignment-meta');
                if (!classroomHome) node('span', detail.classroom.name || 'Selected class', assignmentMeta, 'teacher-assignment-class');
                node('p', item.dueAt?.toMillis?.() ? 'Due ' + date(item.dueAt) + ' (Philippine time)' + (item.status==='published'&&item.dueAt.toMillis() < Date.now() ? ' · Due date passed' : '') : 'No due date', assignmentMeta, 'teacher-deadline');
            }
            if(kind==='announcement'||item.instructions)node('p',kind==='announcement'?item.body:item.instructions,row);
            if (kind==='assignment'&&item.publishedAt) node('p', date(item.publishedAt) + ' (Philippine time)', row, 'teacher-note');
        }
        if (detail.classroom.status === 'active') {
            const actions = node('div', null, postContent || row, 'teacher-actions');
            const manage = publishedOptions ? node('details', null, publishedOptions, 'classroom-activity-manage') : null;
            publishedOptions?.before(actions);
            const lifecycleActions = manage ? node('div', null, manage, 'teacher-actions') : actions;
            if (manage) manage.prepend(node('summary', 'Publication options', null));
            if (kind === 'assignment' && ['published','closed','withdrawn'].includes(item.status)) {
                const progressHost = node('section', null, row, 'teacher-assignment-progress');progressHost.hidden=true;
                publishedOptions?.before(progressHost);
                if (publishedCard) progressHost.classList.add('published-progress-panel');
                progressHost.setAttribute('aria-label', 'Student progress for ' + item.title);
                let page = 0, progressRequest = 0, recipients = [];
                const classId = selected;
                const loadProgress = async (background=false) => {
                    const generation = epoch, request=++progressRequest, feed=assignmentProgressFeed;
                    const current = () => generation === epoch && selected === classId && assignmentProgressFeed === feed &&
                        request === progressRequest && progressHost.isConnected && !progressHost.hidden;
                    progressHost.hidden=false;
                    let previousFilter = publishedCard ? progressHost.dataset.progressFilter : progressHost.querySelector('.teacher-progress-filter select')?.value;
                    let previousResult=progressHost.querySelector('.teacher-assignment-result:not([hidden])')?.dataset.userId;
                    const openStudents = new Set([...progressHost.querySelectorAll('.published-progress-student details[open]')].map(panel => panel.dataset.studentId));
                    if(!background){
                        feed.stop?.();
                        clearTimeout(feed.timer);
                        progressHost.replaceChildren();
                        node('p', publishedCard ? 'Loading activity progress…' : 'Loading assignment submissions…', progressHost).setAttribute('role', 'status');
                    }
                    try {
                        if (!background) {
                            const latest = await loadTeacherActivityProgressContext(classId, item);
                            if (!current()) return;
                            if (!latest) {
                                progressHost.replaceChildren();
                                node('p', 'This activity changed. Reload Learning Activities to view its current results.', progressHost).setAttribute('role', 'status');
                                button('Reload activities', progressHost, () => task(() => refresh(classId)));
                                return;
                            }
                            recipients = latest;
                            page = Math.min(page, Math.max(0, Math.ceil(recipients.length / 20) - 1));
                        }
                        const members = recipients.slice(page * 20, (page + 1) * 20);
                        const [results, roster] = await Promise.all([
                            loadTeacherAssignmentProgress(classId, item, members.map(m => m.userId)),
                            loadTeacherRosterNames(classId, members.map(m => m.userId))
                        ]);
                        if (!current()) return;
                        const activeControl=document.activeElement;
                        const focused=background&&progressHost.contains(activeControl);
                        const focusLabel=focused?activeControl.getAttribute('aria-label'):null;
                        if(background){
                            previousFilter = publishedCard ? progressHost.dataset.progressFilter : progressHost.querySelector('.teacher-progress-filter select')?.value;
                            previousResult=progressHost.querySelector('.teacher-assignment-result:not([hidden])')?.dataset.userId;
                        }
                        progressHost.replaceChildren();
                        const heading = publishedCard ? node('header', null, progressHost, 'published-progress-heading') : progressHost;
                        if (publishedCard) addAccountIcon(node('span', null, heading, 'classroom-catalog-icon'), 'M4 19h16 M7 16v-4m5 4V8m5 8V5');
                        const headingCopy = publishedCard ? node('div', null, heading) : heading;
                        node('h4', publishedCard ? 'Activity progress' : 'Assignment submissions', headingCopy);
                        if (publishedCard) {
                            if (members.length) node('p', recipients.length > members.length
                                ? `Students ${page * 20 + 1}–${page * 20 + members.length} of ${recipients.length} · Counts for this group`
                                : `${recipients.length} assigned ${recipients.length === 1 ? 'student' : 'students'}`, headingCopy, 'teacher-note');
                        } else {
                            node('p',item.assignmentType==='targeted-review'?'This review needs a new passing quiz result saved after publication. Historical mission completion does not finish it.':'Class goal: a fresh passing quiz opened from this class assignment is required. Personal completion stays separate. Students may need earlier lessons or chapter checks before they can start.',progressHost,'teacher-note');
                            node('p','Report scope: current active members in the loaded classroom roster. '+members.length+' shown of '+recipients.length+' eligible recipient(s). Former members are excluded; shared goals also include students who joined after publication. Unavailable results are not zero scores. Refresh the classroom to update membership.',progressHost,'teacher-note');
                        }
                        if (!members.length) {
                            if (publishedCard) {
                                const empty = node('div', null, progressHost, 'published-progress-empty');
                                node('strong', item.assignmentType === 'targeted-review' ? 'Student no longer in this class' : 'No students have joined yet', empty);
                                node('p', item.assignmentType === 'targeted-review'
                                    ? 'The review stays in your activity history.'
                                    : 'Quiz results will appear here once students join and submit an attempt.', empty);
                            } else node('p', item.assignmentType==='targeted-review'?'The intended student is not a current active member. This review is preserved, but there is no eligible recipient in this report.':'No active members are in the loaded classroom roster. Invite students from My Classes.', progressHost);
                            button('Refresh results', progressHost, () => loadPage());
                            return;
                        }
                        const filterLabel = publishedCard ? null : node('label', 'Show students', progressHost, 'teacher-progress-filter');
                        const filter = filterLabel ? node('select', null, filterLabel) : null;
                        if (filter) {
                            filter.setAttribute('aria-label','Filter students by submission status');
                            for (const [value,label] of [['all','All students in this group'],['submitted','Submitted'],['not-submitted',item.status==='published'?'Needs to submit':'No saved submission'],['completed',item.assignmentType==='targeted-review'?'Practice passed':'Passing goal reached'],['incomplete','Passing goal pending'],['unavailable','Unavailable results']]) node('option',label,filter).value=value;
                        }
                        const statusFilters = publishedCard ? node('div', null, progressHost, 'published-progress-status-filters') : null;
                        statusFilters?.setAttribute('role', 'group');
                        statusFilters?.setAttribute('aria-label', 'Filter students by quiz progress');
                        const listHeading = publishedCard ? node('div', null, progressHost, 'published-progress-list-heading') : null;
                        const resultCount = listHeading ? node('h5', '', listHeading, 'published-progress-result-count') : null;
                        resultCount?.setAttribute('role', 'status');
                        const filtered = node('div',null,progressHost);
                        const resultPanel=node('section',null,progressHost,'teacher-assignment-result');resultPanel.hidden=true;
                        const progressRows = results.map(result => {
                            const record = result.progress;
                            const state = assignmentProgressState(record,item,result.unavailable);
                            const name = roster.find(r => r.userId === result.userId)?.name || 'Name unavailable · Account ' + result.userId.slice(-8);
                            const evidence=record?.reviewEvidence,stages=record?.reviewStages||reviewLearningStages(evidence,null,{requested:!!item.reflectionQuestion,reflectionAvailable:false});
                            const submission=state.status==='unavailable'?'unavailable':record?.attempted||state.status==='completed'?'submitted':'not-submitted';
                            const {teacher:label,category}=assignmentLifecycle(item,state.status==='unavailable'?null:(record??{}),record?.readiness);
                            return {state,submission,category,record,userId:result.userId,name,values:[name,label,Number.isFinite(record?.bestScore)?record.bestScore+'%':'No result',state.timing,...(item.assignmentType!=='targeted-review'?[record?.priorSoloCompleted?'Completed personally':'No personal completion']:[]),...(item.assignmentType==='targeted-review'?[stages.explanationLabel,stages.guidanceLabel,evidence?.baseline!=null?evidence.baseline+'%':'No baseline',evidence?.change!=null?(evidence.change>0?'+':'')+evidence.change+' percentage points':'Not enough evidence']:[])]};
                        });
                        const feedbackMission=missions.some(mission=>mission.id===item.missionId&&mission.chapterId===item.chapterId);
                        if (!publishedCard) {
                            const counts=node('ul',null,null,'teacher-submission-counts');
                            filterLabel.before(counts);
                            for(const [kind,label] of [['submitted','Submitted'],['not-submitted',item.status==='published'?'Needs to submit':'No saved submission'],['unavailable','Unavailable']]){
                                const item=node('li',null,counts);item.dataset.state=kind;
                                node('strong',String(progressRows.filter(row=>row.submission===kind).length),item);node('span',label,item);
                            }
                        }
                        const studentPanels = new Map();
                        const isReview = item.assignmentType === 'targeted-review';
                        const headings = isReview
                            ? ['Student', 'Submission', 'Latest review score', 'Deadline status', 'Student explanation', 'Teacher guidance', 'Before review', 'Score change']
                            : ['Student', 'Submission', 'Best score', 'Deadline status', 'Personal journey'];
                        let selectedStatus = previousFilter || 'all';
                        const statusButtons = new Map();
                        const allStudents = listHeading ? button('Show all', listHeading, () => {
                            selectStatus('all');
                            resultCount.focus({preventScroll:true});
                        }) : null;
                        if (allStudents) allStudents.setAttribute('aria-label', 'Show all students');
                        function selectStatus(status) {
                            selectedStatus = status;
                            progressHost.dataset.progressFilter = status;
                            show();
                        }
                        if (statusFilters) {
                            resultCount.tabIndex = -1;
                            for (const [status, label] of Object.entries(publishedProgressLabels)) {
                                const count = progressRows.filter(row => row.category === status).length;
                                if (!count && (status==='locked'||status==='ended') && selectedStatus!==status) continue;
                                const control = button('', statusFilters, () => selectStatus(selectedStatus === status ? 'all' : status));
                                control.dataset.state = status;
                                control.setAttribute('aria-label', 'Show students with status ' + label);
                                control.setAttribute('aria-description', `${count} ${count === 1 ? 'student' : 'students'}`);
                                node('strong', String(count), control);
                                node('span', label, control);
                                statusButtons.set(status, control);
                            }
                        }
                        const show = () => {
                            for (const [id, panel] of studentPanels) {
                                if (panel.open) openStudents.add(id);
                                else openStudents.delete(id);
                            }
                            filtered.replaceChildren();
                            filtered.after(resultPanel);
                            resultPanel.hidden=true;resultPanel.replaceChildren();
                            studentPanels.clear();
                            const visible = progressRows.filter(row => publishedCard
                                ? selectedStatus === 'all' || row.category === selectedStatus
                                : filter.value === 'all' || row.state.status === filter.value || row.submission === filter.value);
                            if (publishedCard) {
                                for (const [status, control] of statusButtons) control.setAttribute('aria-pressed', String(selectedStatus === status));
                                allStudents.hidden = selectedStatus === 'all';
                                resultCount.textContent = selectedStatus === 'all'
                                    ? `Students (${visible.length})`
                                    : `${publishedProgressLabels[selectedStatus]} (${visible.length})`;
                                if (!visible.length) {
                                    node('p', 'No students have this status.', filtered, 'published-progress-empty');
                                    return;
                                }
                                const list = node('ul', null, filtered, 'published-progress-list');
                                for (const student of visible) {
                                    const panel = renderPublishedProgressStudent(list, student, item, headings);
                                    panel.open = openStudents.has(student.userId);
                                    studentPanels.set(student.userId, panel);
                                    const actions = node('div', null, panel, 'published-student-actions');
                                    addStudentActions(actions, student);
                                }
                                return;
                            }
                            node('p',`${visible.length} matching students in this loaded group. Filters apply to this group of ${members.length}, not the whole class.`,filtered,'teacher-note');
                            if (visible.length) {
                                const progressTable = table(filtered, `Students ${page * 20 + 1}–${page * 20 + members.length} of ${recipients.length}`, headings, visible.map(row => row.values));
                                progressTable.tabIndex = 0;
                                progressTable.setAttribute('role', 'region');
                                progressTable.setAttribute('aria-label', 'Student progress table');
                                const hint = node('p', 'Scroll across the table to see all columns.', null, 'teacher-note teacher-progress-scroll-hint');
                                progressTable.before(hint);
                            } else node('p','No students match this filter in the loaded group.',filtered);
                            if (visible.length && hasAssignmentBoard && detail?.classroom.status === 'active') {
                                node('th', 'Follow-up', filtered.querySelector('thead tr')).scope = 'col';
                                filtered.querySelectorAll('tbody tr').forEach((row, index) => {
                                    const student = visible[index];
                                    const submissionCell=row.cells[1];
                                    const submissionText=submissionCell.textContent;
                                    submissionCell.replaceChildren();
                                    const submissionLabel=node('span',submissionText,submissionCell,'teacher-submission-label');submissionLabel.dataset.state=student.submission;
                                    addStudentActions(node('td', null, row), student);
                                });
                            }
                        };
                        function addStudentActions(cell, student) {
                            if(student.submission==='submitted'){
                                const result=button('View result',cell,()=>{
                                    if (publishedCard) cell.after(resultPanel);
                                    showAssignmentResult(resultPanel,student,item);
                                });
                                result.setAttribute('aria-label','View saved result for '+student.name);
                            }
                            if((student.submission==='submitted'||item.status==='published')&&feedbackMission){
                                const feedback=button('Send feedback',cell,()=>openAssignmentFeedback(item,student,feedback));
                                feedback.setAttribute('aria-haspopup','dialog');
                                feedback.setAttribute('aria-label','Send feedback to '+student.name);
                            }
                            if(item.status!=='published'||item.assignmentType==='targeted-review')return;
                            const review = detail.assignments.filter(assignment =>
                                assignment.assignmentType === 'targeted-review' &&
                                assignment.status === 'published' && assignment.userId === student.userId &&
                                assignment.missionId === item.missionId && assignment.chapterId === item.chapterId)
                                .sort((a, b) => (b.assignedAt?.toMillis?.() || 0) - (a.assignedAt?.toMillis?.() || 0))[0];
                            if (review) {
                                const status = node('p', 'Review assigned', cell, 'teacher-note teacher-review-status');
                                status.setAttribute('role', 'status');
                                const check = button('Check review progress', cell, async () => {
                                    check.disabled = true;
                                    status.textContent = 'Checking saved review results…';
                                    try {
                                        const [result] = await loadTeacherAssignmentProgress(classId, review, [student.userId]);
                                        if (generation !== epoch || selected !== classId || !cell.isConnected) return;
                                        const evidence = result?.progress?.reviewEvidence;
                                        status.textContent = !evidence || result.unavailable ? 'Review progress unavailable'
                                            : evidence.completed ? 'Passed after review'
                                            : evidence.attempted ? 'New review attempt saved'
                                            : 'Review assigned · awaiting a quiz attempt';
                                    } catch {
                                        if (cell.isConnected && generation === epoch) status.textContent = 'Could not check review progress. Try again.';
                                    } finally {
                                        if (cell.isConnected && generation === epoch) check.disabled = false;
                                    }
                                });
                                check.classList.add('teacher-plan-review');
                                check.setAttribute('aria-label', 'Check review progress for ' + student.name);
                                return;
                            }
                            const action = button('Plan a review', cell, async () => {
                                try {
                                    await prepareEvidenceReview(classId, student.userId, item.missionId);
                                } catch (error) {
                                    if (generation === epoch && selected === classId) message(operationError(error), true);
                                }
                            });
                            action.setAttribute('aria-label', 'Plan a review for ' + student.name);
                            action.classList.add('teacher-plan-review');
                        }
                        if (filter) {
                            filter.value = previousFilter || 'all';
                            filter.addEventListener('change', show);
                        }
                        show();
                        const previousStudent=progressRows.find(row=>row.userId===previousResult&&row.submission==='submitted');
                        if(previousStudent && (!publishedCard || studentPanels.has(previousStudent.userId))){
                            if (publishedCard) studentPanels.get(previousStudent.userId).append(resultPanel);
                            showAssignmentResult(resultPanel,previousStudent,item,false);
                        }
                        const navigation = node('div', null, progressHost, publishedCard ? 'teacher-actions published-progress-navigation' : 'teacher-actions');
                        const refreshResults = button(publishedCard ? 'Refresh results' : 'Refresh Progress',navigation,()=>loadPage());
                        if (publishedCard) refreshResults.setAttribute('aria-label', 'Refresh activity results');
                        if (page > 0) button('Previous Students', navigation, () => { page--; loadPage(); });
                        if ((page + 1) * 20 < recipients.length) button('Next Students', navigation, () => { page++; loadPage(); });
                        const syncMessage=item.status==='published'
                            ? 'New quiz submissions appear here automatically. Refresh results to check who has unlocked the lesson.'
                            : 'These results cover submissions saved before the activity ended.';
                        const sync=node('p',syncMessage,progressHost,'teacher-note teacher-progress-sync');
                        sync.setAttribute('role','status');
                        if(!background){
                            feed.stop?.();
                            clearTimeout(feed.timer);
                            const current=()=>assignmentProgressFeed===feed&&generation===epoch&&selected===classId&&progressHost.isConnected&&!progressHost.hidden;
                            const schedule=()=>{
                                if(!current())return;
                                clearTimeout(feed.timer);
                                feed.timer=setTimeout(async function update(){
                                    if(!current())return;
                                    if(busy||feed.loading||document.querySelector('dialog[open]')){
                                        feed.timer=setTimeout(update,350);return;
                                    }
                                    feed.loading=true;
                                    try{await loadProgress(true);}finally{feed.loading=false;}
                                },300);
                            };
                            feed.stop=watchTeacherAssignmentProgress(item,results,schedule,()=>{
                                const status=progressHost.querySelector('.teacher-progress-sync');
                                if(current()&&status)status.textContent=publishedCard ? 'Live updates are unavailable. Use Refresh results to check again.' : 'Live progress is unavailable. Use Refresh Progress to check saved submissions.';
                            });
                        }
                        if(focused&&background){
                            const control=[...progressHost.querySelectorAll('[aria-label]')].find(el=>focusLabel&&el.getAttribute('aria-label')===focusLabel);
                            (control || filter || resultCount)?.focus({preventScroll:true});
                        }
                    } catch (error) {
                        if (!current()) return;
                        if(background){
                            const sync=progressHost.querySelector('.teacher-progress-sync');
                            if(sync)sync.textContent=publishedCard ? 'Showing the last saved results. Use Refresh results to try again.' : 'The last loaded results are shown. Use Refresh Progress to try again.';
                            return;
                        }
                        if (generation === epoch && selected === classId) {
                            progressHost.replaceChildren();
                            node('p', publishedCard ? 'Progress could not be loaded.' : 'Progress could not be loaded. Refresh the class and try again.', progressHost).setAttribute('role', 'status');
                            button('Try again', progressHost, () => loadPage());
                        }
                        throw error;
                    }
                };
                const loadPage=()=>task(()=>loadProgress());
                const progressButton = button(publishedCard ? 'View progress' : classroomHome ? 'View activity progress' : 'View Student Progress', actions, () => {
                    if(busy)return;
                    const wasOpen = assignmentProgressFeed?.host === progressHost;
                    closeAssignmentProgress();
                    if (publishedCard && wasOpen) {
                        if (activityCatalogRenderPending) {
                            renderPublications('assignment');
                            [...root.querySelectorAll('[data-publication-id]')].find(card => card.dataset.publicationId === item.id)
                                ?.querySelector('[data-assignment-progress]')?.focus({preventScroll:true});
                        }
                        return;
                    }
                    assignmentProgressFeed={host:progressHost, trigger:publishedCard ? progressButton : null};
                    if (publishedCard) {
                        progressButton.textContent = 'Hide progress';
                        progressButton.setAttribute('aria-expanded', 'true');
                    }
                    const keepFocus = publishedCard && document.activeElement === progressButton;
                    void loadPage().finally(() => {
                        if (keepFocus && progressButton.isConnected && document.activeElement === document.body) {
                            progressButton.focus({preventScroll:true});
                        }
                    });
                }, false);
                progressButton.dataset.assignmentProgress = 'true';
                if (publishedCard) {
                    progressHost.id = 'publishedActivityProgress-' + index;
                    progressButton.setAttribute('aria-controls', progressHost.id);
                    progressButton.setAttribute('aria-expanded', 'false');
                }
            }
            if(kind!=='assignment'||!['closed','withdrawn'].includes(item.status)){
            button(publishedCard ? 'Edit activity' : classroomPost && item.status === 'draft' ? 'Edit draft' : 'Edit', actions, async event => {
                if (kind === 'assignment' && classroomHome && !classroomCatalogReady) return;
                const origin=event.currentTarget, source=detail, generation=epoch;
                if(!(await allowDiscard())||generation!==epoch||detail!==source||!origin.isConnected||busy)return;
                const form = $(kind + 'Form'); form.dataset.recordId = item.id;form.dataset.expectedPublicationVersion=publicationVersion(item);form.dataset.assignmentType=item.assignmentType||'class-goal';
                for (const field of ['title', 'body', 'instructions', 'missionId', 'status']) {
                    const input = form.elements.namedItem(field);
                    if (input) input.value = item[field] || '';
                }
                if (kind === 'assignment') {form.elements.namedItem('dueDate').value = assignmentDueInput(item.dueAt);syncDeadlineCalendar?.();assignmentPurpose.value=item.assignmentType||'class-goal';assignmentPurpose.disabled=true;reviewTargets.clear();if(item.userId)reviewTargets.add(item.userId);syncReviewTargets();$('assignmentMission').disabled=item.assignmentType==='targeted-review';renderReviewTargets();renderReviewFocus();reviewTopic.value=item.reviewTopic||'';reflectionQuestion.value=item.reflectionQuestion||'';}
                $(kind + 'Cancel').hidden = false;
                if(kind==='announcement'){renderAnnouncementRecipients();announcementRecipient.value=selected;announcementRecipient.disabled=true;}
                rememberEdits([kind + 'Form']);
                if (kind === 'assignment') {renderAssignmentRecipients();assignmentRecipient.value=selected;assignmentRecipient.disabled=true;renderAssignmentPreview();}
                else {renderAnnouncementPreview();openAnnouncementComposer(origin);}
                if(kind==='assignment')openAssignmentComposer(origin);
                if (kind === 'announcement' ? !hasAnnouncementBoard : !hasAssignmentBoard) form.scrollIntoView({block:'center', behavior:'smooth'});
                if (!publishedCard && !classroomPost) form.querySelector('input, select, textarea').focus();
                message('Editing this classroom item. Save your changes or cancel.');
            });
            const visibilityLabel = item.status==='published'?(kind==='announcement'?'Unpublish':'Move to draft'):(kind==='announcement'?'Publish to class':classroomHome?'Publish activity':'Publish');
            const visibilityAction=button(visibilityLabel, lifecycleActions, async () => {
                const classroom=detail.classroom, generation=epoch;
                const status=item.status==='published'?'draft':'published';
                if(!(await allowDiscard())||generation!==epoch||selected!==classroom.id)return;
                if(kind==='announcement'&&!(await confirmAnnouncementVisibility(classroom,status,item.title)))return;
                if(kind==='assignment'&&classroomHome&&!(await confirmActivityVisibility(classroom,status,item.title,item.assignmentType==='targeted-review'?1:0)))return;
                if(generation!==epoch||selected!==classroom.id||detail?.classroom.status!=='active')return;
                const success=kind==='assignment'?'Classroom item updated.':status==='draft'
                    ?`Moved to drafts for ${classroom.name}. Students can no longer see it.`
                    :`Published to ${classroom.name}. Students can see it in My Class → Announcements.`;
                runClassroomChange(async ()=>{
                    await saveTeacherPublication(classroom.id,kind,{...item,expectedVersion:publicationVersion(item),status},item.id,null,confirmAdditionalReview);
                    if (kind === 'announcement' && generation === epoch) {
                        announcementFilter.value = status;
                        announcementPage = 0;
                        if (noticeboardSearch) noticeboardSearch.value = '';
                    }
                },success);
            });
            if(kind==='announcement')visibilityAction.dataset.visibilityAction=item.status==='published'?'unpublish':'publish';
            }
            if(kind==='assignment'&&item.status==='published')for(const [nextStatus,label,explanation]of [['closed','Close activity','Finish this activity? Students can read its history and existing replies, but cannot send new requests or explanations. Earlier results and personal learning are kept.'],['withdrawn','Withdraw activity','Cancel this activity? It will no longer be required. Students can read its history and replies. Personal learning and rewards are unchanged.']])button(label,lifecycleActions,async ()=>{const record=detail;if(!(await allowDiscard())||!(await appConfirm(explanation,{title:label+'?',confirmLabel:label}))||detail!==record)return;runClassroomChange(()=>saveTeacherPublication(record.classroom.id,'assignment',{...item,status:nextStatus,expectedVersion:publicationVersion(item)},item.id),label==='Close activity'?'Activity closed. Earlier results and messages are preserved.':'Activity withdrawn. It is no longer required.');});
            if(kind==='assignment'&&['closed','withdrawn'].includes(item.status))node('p',(item.endedAt?'Ended '+date(item.endedAt)+'. ':'')+'This activity is read-only. Create a new activity to assign the lesson again.',row,'teacher-note');
        }
    });
    if (classroomHome && kind === 'assignment' && detail.classroom.status === 'active') {
        const labels = [...root.querySelectorAll('[data-review-recipient]')];
        const members = new Set(detail.members.map(member => member.userId));
        const ids = [...new Set(labels.map(label => label.dataset.reviewRecipient))].filter(id => members.has(id) && !names.has(id));
        if (ids.length) void loadRosterIdentities(selected, ids).then(current => {
            if (!current) return;
            for (const label of labels) if (label.isConnected && names.has(label.dataset.reviewRecipient)) label.textContent = (label.matches('dd') ? '' : 'For ') + names.get(label.dataset.reviewRecipient);
        }).catch(() => {});
    }
    if(kind==='assignment'&&sortedPublications.length>6){const paging=node('nav',null,root,'assignment-paging');paging.setAttribute('aria-label','Saved activity pages');node('span','Page '+(assignmentPage+1)+' of '+Math.ceil(sortedPublications.length/6),paging);if(assignmentPage)button('Previous activities',paging,()=>{assignmentPage--;renderPublications('assignment');});if((assignmentPage+1)*6<sortedPublications.length)button('Next activities',paging,()=>{assignmentPage++;renderPublications('assignment');});}
    if (announcementPages > 1) {
        const paging = node('nav', null, root, 'announcement-paging');
        paging.setAttribute('aria-label', 'Saved announcement pages');
        node('span', `Page ${announcementPage + 1} of ${announcementPages}`, paging);
        const turnPage = delta => {
            const next = announcementPage + delta;
            if (busy || next < 0 || next >= announcementPages) return;
            announcementPage = next;
            renderPublications('announcement');
            if (noticeboardResultCount) noticeboardResultCount.focus();
        };
        for (const [delta, label, atBoundary] of [[-1, 'Previous posts', announcementPage === 0], [1, 'Next posts', announcementPage + 1 === announcementPages]]) {
            if (!classroomHome && atBoundary) continue;
            const control = button(label, paging, () => turnPage(delta));
            control.disabled = busy || atBoundary;
            control.toggleAttribute('data-announcement-page-boundary', atBoundary);
        }
    }
}
document.querySelectorAll('[data-teacher-tab]').forEach(el => el.addEventListener('click', async event => {
    if (event.defaultPrevented||el===accountToggle) return;
    event.preventDefault();
    if (!workspaceReady || busy || !(await allowDiscard())) { event.preventDefault(); return; }
    rememberEdits();
    if(el.href){const destination=document.createElement('a');destination.href=el.href;destination.hidden=true;document.body.append(destination);destination.click();destination.remove();}
}));
refreshButton?.addEventListener('click', async () => {
    if (busy || !(await allowDiscard())) return;
    if (!lessonLibraryPage) {
        task(() => refresh(), 'Classes refreshed.');
        return;
    }
    const generation = epoch;
    task(async () => {
        const lessons = await loadTeacherMissions({includePreview:true});
        if (generation !== epoch) return;
        setTeacherMissions(lessons);
        populateCatalogEras(catalogEra.value);
        renderCatalogChapters();
        await refresh();
    }, 'Lesson library refreshed.');
});
$('createClassForm').addEventListener('submit', event => {
    event.preventDefault();
    if (busy) return;
    const section = newSectionInput.value.trim();
    const error = $('createClassError');
    let name;
    try {
        name = gradeFiveClassName(section);
    } catch (failure) {
        if (error) error.textContent = failure.message;
        else message(failure.message, true);
        newSectionInput.focus();
        return;
    }
    if (error) error.textContent = '';
    const generation = epoch;
    const classId = classroomCreationAttempts.get(name) || newTeacherClassId();
    classroomCreationAttempts.set(name, classId);
    task(async () => {
        try {
            await createTeacherClass(section, '', classId);
            if (generation !== epoch) return;
            classroomCreationAttempts.delete(name);
            $('createClassForm').reset();
            rememberEdits(['createClassForm']);
            goToClassroom(classId);
        } catch (failure) {
            if (generation !== epoch) return;
            if (error) error.textContent = operationError(failure);
            throw failure;
        }
    }, 'Class created. Opening your classroom...');
});
$('editClassForm').addEventListener('submit', event => {
    event.preventDefault();
    const classroom = detail?.classroom;
    if (!classroom || classroom.status !== 'active' || busy || pendingClassroomChange) return;
    const input = $('editClassName');
    const name = input.value.trim(), description = $('editClassDescription').value;
    if (classroomHome) {
        try {
            if (gradeFiveSectionFromName(classroom.name) !== null) gradeFiveClassName(name);
            else if (!name) throw Error('Enter a class name.');
        } catch (error) {
            input.setCustomValidity(error.message);
            input.reportValidity();
            return;
        }
    }
    runClassroomChange(() => editTeacherClass(classroom.id, name, description, classroom), 'Class details saved.', true);
});
$('archiveClass').addEventListener('click', async () => {
    const record = detail;
    if (!record || busy || pendingClassroomChange) return;
    const {id, name, status} = record.classroom;
    const restoring = status === 'archived';
    const confirmed = await appConfirm(restoring
        ? `Restore ${name} to your active classes? You can publish activities again and generate a new invitation code.`
        : `Archive ${name}? Students will stop joining and classroom publishing will pause. Students keep their learning progress and rewards.`,
    {title: restoring ? 'Restore classroom?' : 'Archive classroom?', confirmLabel: restoring ? 'Restore class' : 'Archive class'});
    if (!confirmed || detail !== record || !(await allowDiscard()) || detail !== record) return;
    await runClassroomChange(() => setTeacherClassStatus(id, restoring ? 'active' : 'archived'),
        restoring ? 'Classroom restored.' : 'Classroom archived. Student progress is preserved.');
    if (selected === id && !pendingClassroomChange) classSafety.querySelector('summary').focus({preventScroll:true});
});
async function changeInvitation(revoke = false) {
    const record = detail;
    if (!record || record.classroom.status !== 'active' || busy || pendingClassroomChange) return;
    const {id, name, currentJoinCode} = record.classroom;
    const code = shareableClassCode(record);
    if (revoke && !code) {
        updateClassroomInvitation();
        return;
    }
    if (code) {
        const action = revoke ? 'Revoke' : 'Replace';
        const confirmed = await appConfirm(`${action} the invitation code for ${name}? The current code will stop accepting new requests. Students who already joined will stay in the class.`,
            {title: `${action} invitation code?`, confirmLabel: `${action} code`});
        if (!confirmed) return;
    }
    if (detail !== record || !(await allowDiscard()) || detail !== record) return;
    await runClassroomChange(() => rotateTeacherCode(id, revoke, currentJoinCode || ''),
        revoke ? 'Invitation revoked.' : 'New invitation code ready to share.');
    if (selected !== id || pendingClassroomChange || !detail) return;
    if (shareableClassCode(detail)) {
        $('activeClassTools').querySelector('.invite-access-settings')?.removeAttribute('open');
        $('copyTeacherCode').focus();
    } else $('rotateTeacherCode').focus();
}
$('rotateTeacherCode').addEventListener('click', () => changeInvitation());
$('revokeTeacherCode').addEventListener('click', () => changeInvitation(true));
$('copyTeacherCode').addEventListener('click', async () => {
    if (!classroomHome) {
        return task(async () => {
            const code = detail && shareableClassCode(detail);
            if (!code) throw Error('Generate an active invitation first.');
            await navigator.clipboard.writeText(code);
        }, 'Invitation code copied.');
    }
    const record = detail;
    if (!record || busy) return;
    const feedback = $('classroomInvitationFeedback');
    const code = shareableClassCode(record);
    if (!code) {
        updateClassroomInvitation();
        feedback.textContent = 'This code has expired. Generate a new code to share.';
        $('rotateTeacherCode').focus({preventScroll:true});
        return;
    }
    try {
        await navigator.clipboard.writeText(code);
        if (detail === record) feedback.textContent = 'Code copied. It’s ready to share.';
    } catch {
        if (detail !== record) return;
        const range = document.createRange();
        range.selectNodeContents($('teacherJoinCode'));
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
        feedback.textContent = 'Clipboard access was unavailable. Select and copy the code manually.';
    }
});
function confirmAnnouncementVisibility(classroom,status,title){
    if(status==='draft')return appConfirm(`Unpublish “${title}” for ${classroom.name}? Students will stop seeing it. You can find it in Private drafts.`,{title:'Unpublish announcement',confirmLabel:'Unpublish'});
    return appConfirm(`Publish “${title}” to ${classroom.name}? Students will see it in My Class → Announcements.`,{title:'Publish announcement',confirmLabel:'Publish to class'});
}
function confirmActivityVisibility(classroom, status, title, recipientCount) {
    if (status === 'draft') return appConfirm(`Move “${title}” to private drafts? Students in ${classroom.name} will stop seeing it in My Class.`,
        {title:'Move activity to drafts?',confirmLabel:'Move to drafts'});
    const audience = recipientCount ? `${recipientCount} selected ${recipientCount === 1 ? 'student' : 'students'} in ${classroom.name}` : `all active students in ${classroom.name}`;
    return appConfirm(`Publish “${title}” to ${audience}? It will appear in My Class → Activities.`,
        {title:recipientCount?'Publish personal review?':'Publish class goal?',confirmLabel:'Publish activity'});
}
for (const kind of ['announcement', 'assignment']) $(kind + 'Form').addEventListener('submit', async event => {
    event.preventDefault(); const form = event.currentTarget, values = Object.fromEntries(new FormData(form)), recordId = form.dataset.recordId || null;
    const owner=auth.currentUser, submissionEpoch=epoch;
    if(!owner||!workspaceReady||busy||pendingClassroomChange||publicationRefreshNeeded.has(kind))return;
    if(publicationWrites.get(kind)?.uncertain){checkPublicationSave(kind);return;}
    if(recordId)values.expectedVersion=form.dataset.expectedPublicationVersion||'';
    const recipientControl=kind==='announcement'?announcementRecipient:assignmentRecipient;
    const targetClass=recordId?selected:recipientControl.value;
    const classroom=classes.find(c=>c.id===targetClass&&c.status==='active');
    if(!classroom){
        const error='Choose an active receiving class before saving or publishing. Your '+(kind==='announcement'?'message':'assignment instructions')+' is still here.';
        if(kind==='announcement'){form.dataset.operationError=error;syncPublicationIndicators(kind);}
        message(error,true);recipientControl.focus();return;
    }
    let updatedPublishedPost=false;
    if(kind==='announcement'){
        const previousStatus=form.elements.namedItem('status').value;
        if(hasAnnouncementBoard)values.status=event.submitter?.value||previousStatus;
        for(const [field,label] of [['title','Enter a title.'],['body','Enter a message.']]){
            const input=form.elements.namedItem(field);
            if(input.value.trim())continue;
            input.setCustomValidity(label);
            input.reportValidity();
            input.setCustomValidity('');
            return;
        }
        const original=recordId?detail?.announcements.find(item=>item.id===recordId):null;
        updatedPublishedPost=original?.status==='published'&&values.status==='published';
        if(values.status!==original?.status&&(values.status==='published'||original?.status==='published')){
            const generation=epoch, signature=formSignature(form);
            if(!(await confirmAnnouncementVisibility(classroom,values.status,values.title.trim())))return;
            if(generation!==epoch||busy||pendingClassroomChange||!classes.some(c=>c.id===targetClass&&c.status==='active')||
                (recordId||null)!==(form.dataset.recordId||null)||(recordId&&selected!==targetClass)||formSignature(form)!==signature)return;
        }
    }
    if (kind === 'assignment') {
        const original = recordId ? detail?.assignments.find(item => item.id === recordId) : null;
        if (classroomHome) values.status = event.submitter?.classList.contains('publication-save-draft') && original?.status !== 'published' ? 'draft' : 'published';
        values.missionId=$('assignmentMission').value;
        const mission = missions.find(m => m.id === values.missionId);
        if (!mission) { message('Choose a mission.', true); return; }
        values.chapterId = mission.chapterId;
        values.title = mission.title || mission.name || mission.id;
        values.assignmentType=assignmentPurpose.value;values.userId=[...reviewTargets][0];
        if(values.assignmentType==='targeted-review'){values.reviewTopic=reviewTopic.value;values.reviewSceneId=mission.reviewTopics?.find(t=>t.key===values.reviewTopic)?.sceneId||'';values.reflectionQuestion=reflectionQuestion.value.trim()||defaultReflectionQuestion;const original=recordId?detail?.assignments.find(a=>a.id===recordId):null;if(original?.assignedAt){values.reviewTopic=original.reviewTopic||'';values.reviewSceneId=original.reviewSceneId||'';values.reflectionQuestion=original.reflectionQuestion||'';}}
        if (values.assignmentType === 'targeted-review' && !reviewTargets.size) {
            if (classroomHome) {
                reviewSelection.textContent = 'Choose at least one student for this review.';
                reviewSelection.dataset.state = 'error';
                reviewPicker.open = true;
                reviewPickerSummary.focus();
            } else message('Choose at least one student for the review. Your instructions are preserved.', true);
            return;
        }
        let deadline;
        try {
            publishedDetails(kind, values);
            deadline = assignmentDueMillis(values.dueDate);
        } catch (error) {
            form.dataset.operationError = error.message;
            syncPublicationIndicators(kind);
            message(error.message, true);
            return;
        }
        if (classroomHome && values.status === 'published' && original?.status === 'published' && values.assignmentType !== 'targeted-review') {
            const record = detail, signature = formSignature(form);
            const changesGoal = original.missionId !== values.missionId || original.chapterId !== values.chapterId ||
                (original.instructions || '') !== String(values.instructions || '').trim() ||
                (original.dueAt?.toMillis?.() ?? null) !== deadline;
            if (!changesGoal) {
                $('assignmentCancel').click();
                message('No changes to save.');
                return;
            }
            if (!(await appConfirm('Saving these changes publishes a new version of this class goal. Students will need a new passing classroom attempt for the updated goal. Their personal progress stays saved.',
                {title:'Publish an updated class goal?',confirmLabel:'Publish updated goal'}))) return;
            if (record !== detail || busy || pendingClassroomChange || formSignature(form) !== signature) return;
        } else if (classroomHome && values.status === 'published' && original?.status !== 'published') {
            const record = detail, signature = formSignature(form);
            if (!(await confirmActivityVisibility(classroom, values.status, values.title, values.assignmentType === 'targeted-review' ? reviewTargets.size : 0))) return;
            if (record !== detail || busy || pendingClassroomChange || formSignature(form) !== signature) return;
        }
    }
    if(owner!==auth.currentUser||submissionEpoch!==epoch||busy||pendingClassroomChange||
        (form.dataset.recordId||null)!==recordId||(recordId?selected:recipientControl.value)!==targetClass)return;
    const targets=kind==='assignment'&&values.assignmentType==='targeted-review'&&!recordId?[...reviewTargets]:null;
    let attempt=publicationWrites.get(kind);const scope=JSON.stringify([targetClass,recordId,targets?.slice().sort()||null]);
    if(!attempt||attempt.scope!==scope){const ids=recordId?[recordId]:targets?targets.map(()=>newTeacherPublicationId()):[newTeacherPublicationId()];attempt={classId:targetClass,recordId,ids,scope,values:{...values},targets};publicationWrites.set(kind,attempt);}else attempt.values={...values};
    attempt.owner=owner;
    attempt.generation=submissionEpoch;
    attempt.updatedPublishedPost=updatedPublishedPost;
    let refreshFailed=false;
    task(async()=>{try{if(targets)await createTeacherReviews(targetClass,values,targets,Object.fromEntries(targets.map(uid=>[uid,attempt.ids[attempt.targets.indexOf(uid)]])),confirmAdditionalReview);else await saveTeacherPublication(targetClass,kind,values,recordId,recordId?null:attempt.ids[0],confirmAdditionalReview);}catch(error){attempt.uncertain=!['permission-denied','invalid-argument','failed-precondition','unauthenticated'].includes(String(error.code||'').replace(/^firestore\//,''));throw error;}refreshFailed=!!(await finishPublicationSave(kind,attempt));},()=>refreshFailed?'Saved successfully. Refresh the list to view your record.':values.status==='draft'?'Draft saved. Students cannot see it.':updatedPublishedPost?'Published announcement updated.':'Published to the receiving class.');
});
for (const kind of ['announcement','assignment']) $(kind + 'Cancel').addEventListener('click', () => {
    if(publicationWrites.get(kind)?.uncertain){message('Check save status before cancelling this save.',true);return;}
    $(kind + 'Form').reset(); delete $(kind + 'Form').dataset.recordId;
    rememberEdits([kind + 'Form']);
    $(kind + 'Cancel').hidden = true; if (kind === 'assignment') {renderAssignmentRecipients();renderAssignmentPreview();} else {renderAnnouncementRecipients();renderAnnouncementPreview();} rememberEdits([kind+'Form']);if(kind==='announcement')closeAnnouncementComposer(false);if(kind==='assignment')closeAssignmentComposer();message('Editing cancelled.');
});
async function clearWorkspace() {
    stopRosterNames?.();
    closeAssignmentProgress();
    $('assignmentFeedbackForm')?.closest('dialog')?.close();
    clearTimeout(classroomInvitationExpiryTimer);
    classroomCreationAttempts.clear();
    pendingClassroomChange=null;classroomRecovery.hidden=true;
    teacherAccountData=null;
    accountDetailsLoading=avatarSaving=false;
    accountNameBaseline=accountAvatarBaseline='';
    resetNameCorrectionForm();
    nameCorrection.open=false;
    setCorrectionSubmitting(false);
    renderTeacherNameRequest(undefined,false);
    accountFeedback(avatarStatus,'Loading avatar choices...','pending');
    accountHeroName.textContent='Your teaching account';
    accountHeroBadge.textContent='Teacher account';
    delete accountHeroBadge.dataset.state;
    accountSummaryEmail.textContent='';
    accountEmailStatus.hidden=true;
    accountFullName.textContent='';
    accountMemberSince.textContent='';
    syncPersonalDetails();
    accountVerificationNote.hidden=true;
    avatarGrid.replaceChildren();
    avatarSelect.replaceChildren();
    accountAvatar.textContent='T';
    retryAvatars.hidden=true;
    verificationDetails.replaceChildren();
    verificationStatus.textContent='Checking your application...';
    delete verificationStatus.dataset.state;
    for(const key of ['name','email','role','verified'])$('teacherAccount'+key).textContent='Loading...';
    clearTimeout(teacherResetTimer);
    resetPassword.disabled=true;
    showPasswordResetStatus();
    emailChange.hidden=true;
    emailChange.open=false;
    emailChangeForm.reset();
    newSignInEmail.readOnly=currentSignInPassword.readOnly=sendEmailChange.disabled=toggleSignInPassword.disabled=false;
    setSignInPasswordVisible(false);
    sendEmailChangeLabel.textContent='Send verification link';
    showEmailChangeError(newSignInEmail,emailChangeAddressError);
    showEmailChangeError(currentSignInPassword,emailChangePasswordError);
    showEmailChangeStatus();
    setProfileEditing(false);
    publicationWrites.clear();publicationRefreshNeeded.clear();if(announcementDialog?.open)announcementDialog.close();if(assignmentDialog?.open)assignmentDialog.close();for(const kind of ['announcement','assignment']){const notice=$(kind+'SaveNotice');if(notice)notice.hidden=true;}
    message('Checking classroom access...',false,'loading');
    catalogInitialized=false;catalogResults.replaceChildren();catalogSearch.value='';catalogChapter.replaceChildren();
    ++allRosterRequest;allClassRoster.replaceChildren();studentClassFilter.replaceChildren();
    classOverview.replaceChildren();
    document.querySelectorAll('.teacher-print-frame').forEach(frame=>frame.remove());
    assignmentFilter.value = 'all';
    classListLoaded = false;
    sectionAnimation?.cancel(); sectionAnimation = null;
    document.body.classList.add('workspace-loading');
    $('teacherStatus').dataset.busy = 'false';
    $('teacherContentLoading').hidden = true;
    workspaceReady = false; activeTab = routeName;
    stopTeacherPlanWatch?.();stopTeacherPlanWatch=null;clearTimeout(planNoticeTimer);planRequestInProgress=false;
    dashboardPlanNotice.hidden=true;dashboardPlanNotice.replaceChildren();
    teacherPlan=null;updateSidebarPlan();planLink.hidden=true;planDetails.replaceChildren();
    ++epoch; busy = false; selected = null; detail = null; classes = []; missions = []; names.clear(); rosterAvatarIds.clear(); rosterProgress.clear(); rosterQuery = ''; rosterPage = 0;
    resetJoinCounts();
    if (classroomHome) {
        classroomCatalogReady = false;
        classroomCatalogLoad = null;
        classroomSupportState = null;
        classroomSupportHost.replaceChildren();
    }
    joinInbox?.replaceChildren();
    $('teacher-main').setAttribute('aria-busy', 'false');
    $('rosterSearchForm').reset(); $('rosterSearchStatus').textContent = '';
    $('teacherClasses').replaceChildren(); $('teacherClassDetail').hidden = true; clearStudentReport();clearClassReport();
    $('teacherWelcome').hidden = false; $('teacherClassSummary').replaceChildren(); $('teacherNextActions').replaceChildren(); $('teacherNextTitle').textContent = ''; $('teacherNextDescription').textContent = '';
    $('announcementList').replaceChildren(); $('assignmentList').replaceChildren(); $('assignmentMission').replaceChildren();
    for (const id of ['createClassForm', 'editClassForm', 'announcementForm', 'assignmentForm']) $(id).reset();
    $('assignmentSummary').textContent = ''; renderAssignmentPreview();
    $('announcementSummary').textContent = ''; renderAnnouncementPreview();
    dashboardFeed.replaceChildren();
    $('teacherClassPickerLabel').textContent = 'Choose or create a class'; classPicker.open = true;
    rememberEdits();
    (await tab(routeName)); applyArchiveState();
}
window.addEventListener('pagehide', clearWorkspace);
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
async function initializeTeacherPlan(user,generation,options) {
        const planClient = await import('./teacher-plan-client.js').catch(()=>null);
        const plan = await planClient?.loadTeacherPlan(options).catch(()=>null);
        if (generation !== epoch || auth.currentUser !== user) return;
        if(options?.checkoutTimeout&&!plan)return;
        teacherPlan = plan;
        // Keep the recovery page reachable when the initial read fails.
        planLink.hidden = plan?.enabled === false;
        stopTeacherPlanWatch?.();
        stopTeacherPlanWatch=null;
        renderDashboardPlanNotice();schedulePlanNotice();
        if(plan?.enabled){
            stopTeacherPlanWatch=planClient.watchTeacherPlan(next=>{
                if(generation!==epoch||auth.currentUser!==user||planRequestInProgress||JSON.stringify(next)===JSON.stringify(teacherPlan))return;
                teacherPlan=next;
                planLink.hidden=!next?.enabled;
                syncPlanControls();schedulePlanNotice();
            },{hostedTest:plan.hostedTest,checkoutCheckFailed:plan.checkoutCheckFailed});
        }
        return plan;
}
onAuthStateChanged(auth, async user => {
    if(auth.currentUser!==user)return;
    (await clearWorkspace());
    if (!user || auth.currentUser!==user) return;
    const sessionEpoch=epoch;
    task(async () => {
        const generation = epoch;
        await initializeTeacherPlan(user,generation);
        if(generation!==epoch||auth.currentUser!==user)return;
        if (routeName === 'settings') {
            workspaceReady = true;
            renderTeacherAccount();
            void loadTeacherClasses().then(accountClasses => {
                if (generation !== epoch || auth.currentUser !== user) return;
                resetJoinCounts(accountClasses.filter(classroom => classroom.status === 'active'));
                loadJoinBadgeCounts();
            }).catch(() => {});
            await tab('settings');
            return;
        }
        // Classroom management has no mission picker; avoid reading the full
        // lesson/story catalog just to show the directory or class details.
        const needsCatalog=routeName!=='classes'&&routeName!=='announcements'&&(routeName!=='overview'||!!routeParameters.get('class'));
        const next = needsCatalog?await loadTeacherMissions({includeReviewTopics:routeName!=='students'&&!lessonLibraryPage,includePreview:routeName==='assignments'}):[];
        if (generation !== epoch) return;
        setTeacherMissions(next);
        workspaceReady = true;
        if(!lessonLibraryPage)renderLessonCatalog(true);
        await refresh();
    }, ()=>detail||lessonLibraryPage||['overview','classes','students','settings'].includes(routeName)?'':'Choose a class or create your first one.').then(async () => {
        if(sessionEpoch!==epoch||auth.currentUser!==user)return;
        if(routeName==='classes'&&!classroomDetailPage&&classListLoaded&&routeParameters.get('action')==='create'){
            $('directoryCreateClassroom')?.click();
        }
        if (!detail || !auth.currentUser) return;
        if(routeName==='students'&&followupKind){
            location.replace(classroomSupportURL(detail.classroom.id,followupKind,routeParameters.get('request')));
            return;
        }
        if (classroomHome && location.hash === '#classroomRosterTitle' && $('classroomRosterTitle')) {
            openProgressSection($('classroomRosterTitle').parentElement);
        }
        if (classroomHome && classroomToolView() === 'overview' && location.hash === '#classroomSettingsTitle') {
            openProgressSection(classroomSettingsPanel);
        }
        if (classroomHome && classroomToolView() === 'overview' && location.hash === '#classroomManagementHeading') {
            openProgressSection(classroomManagementGroup);
        }
        if (classroomHome && classroomToolView() === 'overview' && location.hash === '#classroomGoalCompletionTitle' && $('classroomGoalCompletionTitle')) {
            openProgressSection($('classroomGoalCompletionTitle').parentElement);
        }
        if (routeName === 'students' && location.hash === '#classLearningSnapshot' && !classReportPanel.hidden) openProgressSection(classReportPanel);
        if (routeName === 'overview' && detail.classroom.status === 'active' && detail.members.length) $('teacherCheckins')?.querySelector('button')?.click();
        const assignmentId = routeParameters.get('assignment'), studentId = routeParameters.get('student');
        if (routeName === 'assignments' && assignmentId) {
            const row = [...$('assignmentList').children].find(item => item.dataset.publicationId === assignmentId);
            row?.querySelector('[data-assignment-progress]')?.click();
            row?.scrollIntoView({block:'start', behavior:'smooth'});
        }
        if (classroomHome) await openLibraryLessonPlan();
        if(routeName==='assignments'&&routeParameters.get('planReview')==='1'){try{await prepareEvidenceReview(selected,studentId,routeParameters.get('mission'),routeParameters.get('reviewTopic')||'');}catch(error){message(error.message,true);}}
        else if(routeName==='assignments'&&routeParameters.get('mission')&&missions.some(m=>m.id===routeParameters.get('mission'))){$('assignmentMission').value=routeParameters.get('mission');renderAssignmentPreview();rememberEdits(['assignmentForm']);openAssignmentComposer();}
        const reportParams=new URL(location.href).searchParams;
        const reportStudent=reportParams.get('student');
        if(routeName==='students'&&reportStudent){
            if(detail.classroom.status==='active'&&detail.members.some(member=>member.userId===reportStudent)){
                await task(async()=>{
                    const generation=epoch,classId=selected,currentClass=detail;
                    const report=await loadIndividualLearningReport(classId,reportStudent);
                    if(generation!==epoch||detail!==currentClass)return;
                    const studentName=[report.profile?.firstName,report.profile?.middleName,report.profile?.lastName,report.profile?.nameSuffix].filter(Boolean).join(' ')||names.get(reportStudent)||'Student';
                    await renderReport(studentName,report,reportReturnDestination(classId,reportStudent,reportParams));
                });
            }else{
                const url=new URL(location.href);
                for(const key of ['student','fromClassRoster','fromRequest','fromKind'])url.searchParams.delete(key);
                history.replaceState(history.state,'',url.href);
                message('This student report is unavailable in the selected classroom.',true);
            }
        }
    });
});

// One-time viewport motion never controls data loading or disclosure state.
function initializeTeacherPageMotion(){
    if(!['overview','classes','students','announcements','assignments','settings'].includes(routeName)||!('IntersectionObserver' in window))return;
    const settingsPage=routeName==='settings';
    const revealedPlanSections=new Set();
    const profileMotionTargets='.account-profile-summary,.account-personal-details,.account-summary-details > div';
    const pendingViewportMotion=new Set();
    const preference=matchMedia('(prefers-reduced-motion: reduce)'),seen=new WeakSet(),running=new Set();
    const disabled=()=>preference.matches||document.body.classList.contains('lakbay-reduce-motion');
    const profileReady=()=>document.body.classList.contains('authenticated')&&!document.body.classList.contains('workspace-loading');
    const selector=settingsPage
        ?'.teacher-plan-hero,.teacher-plan-identity,.teacher-plan-capacity,.teacher-plan-options,.teacher-plan-sandbox,.teacher-plan-sandbox-history,.teacher-plan-help,'+profileMotionTargets
        :routeName==='students'?'.student-progress-hero,.progress-class-choice,.progress-class-overview,.progress-class-metrics>div,.student-list-panel-heading,.teacher-roster-table tbody tr,.teacher-student-followups,.learning-profile,.learning-profile-avatar,.teacher-report-snapshot>div,.teacher-report-next-step,.student-encounter,.student-report-section,.learning-mission-card,.learning-coverage-ring,.learning-score-track>span':routeName==='assignments'?'.teacher-intro,.teacher-library-card,#assignmentList .teacher-item':routeName==='announcements'?'.teacher-intro,.announcement-context,.teacher-editor-card,.teacher-library-card,#announcementList .teacher-item':'.overview-hero,.overview-metric,.overview-panel:not(.overview-classrooms),.attention-card,.pulse-event,.overview-class-card,.teacher-class-card,.teacher-class-overview,.teacher-invitation,.teacher-class-creation';
    const stop=()=>{if(disabled())for(const animation of running)animation.cancel();};
    const play=(element,delay=0)=>{
        if(disabled()||!element.isConnected||typeof element.animate!=='function'||element.closest('.classroom-expanded-content'))return;
        let frames=[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],duration=480;
        if(element.matches(profileMotionTargets)){
            if(element.contains(document.activeElement))return;
            const banner=element===accountProfileSummary;
            duration=banner?510:400;
            frames=[{opacity:.55,transform:'translateY(15px)'},{opacity:1,transform:'translateY(0)'}];
            if(banner)element.dataset.profileMotion='arrived';
        }else if(settingsPage){
            const section=element.classList[0];
            if(revealedPlanSections.has(section))return;
            revealedPlanSections.add(section);
            if(element.contains(document.activeElement))return;
            duration=element===planHero?420:340;
            frames=[{opacity:.78,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}];
        }else if(element===progressClassOverview){
            frames=[{opacity:.7,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}];duration=430;
        }else if(element===rosterScenery){
            frames=[{opacity:.05,transform:'scale(1.14)'},{opacity:.78,transform:'scale(1)'}];duration=850;
        }else if(element===rosterClassMark){
            frames=[{opacity:.35,transform:'scale(.88)'},{opacity:1,transform:'scale(1)'}];duration=370;
        }else if(element===rosterHeading||element.parentElement===rosterMetrics){
            frames=[{opacity:.35,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}];duration=340;
        }else if(element.matches('.learning-coverage-ring')){
            frames=[{'--coverage':'0%'},{'--coverage':element.style.getPropertyValue('--coverage')}];duration=700;
        }else if(element.matches('.learning-score-track>span')){frames=[{transform:'scaleX(0)'},{transform:'scaleX(1)'}];duration=700;}
        else if(element.matches('.learning-profile-avatar')){frames=[{opacity:.3,transform:'scale(.85) rotate(-8deg)'},{opacity:1,transform:'scale(1) rotate(0deg)'}];duration=650;}
        else if(element.matches('tr'))frames=[{opacity:.35},{opacity:1}];
        const maxDelay=settingsPage?85:element.parentElement===rosterMetrics?220:routeName==='students'?140:260;
        const animation=element.animate(frames,{duration,delay:Math.min(delay,maxDelay),easing:'cubic-bezier(.2,.75,.25,1)',fill:'backwards'});
        running.add(animation);animation.finished.catch(()=>{}).finally(()=>running.delete(animation));
    };
    const observer=new IntersectionObserver(entries=>{
        let stagger=0;
        for(const {target,isIntersecting} of entries){
            if(!isIntersecting)continue;
            if((target===progressClassOverview||target.matches(profileMotionTargets))&&!profileReady()){
                pendingViewportMotion.add(target);
                continue;
            }
            observer.unobserve(target);
            if(target===progressClassOverview){
                play(target);
                play(rosterScenery);
                play(rosterClassMark,35);
                play(rosterHeading,65);
                [...rosterMetrics.children].forEach((metric,index)=>play(metric,100+index*55));
                continue;
            }
            play(target,stagger++*(settingsPage?42:65));
        }
    },{threshold:.06});
    const register=root=>{if(!(root instanceof Element))return;for(const element of [root,...root.querySelectorAll(selector)]){if(!element.matches(selector)||seen.has(element))continue;seen.add(element);element.dataset.teacherMotion='ready';if(!disabled()&&element.parentElement!==rosterMetrics)observer.observe(element);}};
    const mutations=new MutationObserver(records=>{
        for(const record of records){
            if(record.type==='attributes'){
                for(const animation of running)if(progressClassOverview.contains(animation.effect?.target))animation.cancel();
                observer.unobserve(progressClassOverview);
                pendingViewportMotion.delete(progressClassOverview);
                if(progressClassOverview.dataset.classroomId&&!disabled())observer.observe(progressClassOverview);
                continue;
            }
            for(const removed of record.removedNodes)if(removed instanceof Element)for(const element of [removed,...removed.querySelectorAll(selector)])observer.unobserve(element);
            for(const added of record.addedNodes)register(added);
        }
    });
    mutations.observe($('teacher-main'),{childList:true,subtree:true});register($('teacher-main'));
    if(routeName==='students')mutations.observe(progressClassOverview,{attributeFilter:['data-classroom-id']});
    if(settingsPage){
        const focus=event=>{
            for(const animation of running)if(animation.effect?.target?.contains(event.target))animation.finish();
        };
        accountSettings.addEventListener('focusin',focus);
        window.addEventListener('pagehide',()=>accountSettings.removeEventListener('focusin',focus),{once:true});
    }
    const disclose=event=>{
        const panel=event.target;if(!['students','announcements','assignments'].includes(routeName)||!(panel instanceof HTMLDetailsElement)||!panel.open||disabled())return;
        if(panel.matches('.assignment-preview-toggle')){play(assignmentPreview);return;}
        if(panel.matches('.activity-readiness-toggle')){play(classroomReadiness);return;}
        if(panel.matches('.announcement-preview-toggle')){play($('announcementPreview'));return;}
        if(panel.matches('.learning-attempts')){let delay=0;for(const bar of panel.querySelectorAll('.learning-score-track>span')){observer.unobserve(bar);for(const active of bar.getAnimations())active.cancel();play(bar,delay);delay+=70;}}
        else if(panel.matches('.student-report-disclosure,.report-record-panel,.learning-checkin,.teacher-report-tool,.teacher-support-panel,.teacher-report-records,.teacher-help-inbox'))for(const content of [...panel.children].filter(child=>child.tagName!=='SUMMARY').slice(0,3))play(content);
    };
    $('teacher-main').addEventListener('toggle',disclose,true);
    const editing=event=>{if(['announcements','assignments'].includes(routeName)&&!disabled())play(event.target);};$('teacher-main').addEventListener('announcement-edit-start',editing);$('teacher-main').addEventListener('assignment-compose-open',editing);
    preference.addEventListener('change',stop);
    const settings=new MutationObserver(()=>{
        stop();
        if(!profileReady())return;
        for(const element of pendingViewportMotion){
            observer.unobserve(element);
            if(element.isConnected&&!disabled())observer.observe(element);
        }
        pendingViewportMotion.clear();
    });
    settings.observe(document.body,{attributes:true,attributeFilter:['class']});
    window.addEventListener('pagehide',()=>{observer.disconnect();mutations.disconnect();settings.disconnect();$('teacher-main').removeEventListener('toggle',disclose,true);$('teacher-main').removeEventListener('announcement-edit-start',editing);$('teacher-main').removeEventListener('assignment-compose-open',editing);for(const animation of running)animation.cancel();},{once:true});
}
initializeTeacherPageMotion();
