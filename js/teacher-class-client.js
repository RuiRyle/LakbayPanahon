import {auth, db} from './firebase-config.js';
import {doc, collection, query, where, orderBy, documentId, startAfter, limit, getDocsFromServer, getDocFromServer, onSnapshot, runTransaction, serverTimestamp, Timestamp, setDoc, updateDoc,writeBatch} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {recognitionBadges,classDetails, gradeFiveClassName, gradeFiveSectionFromName, invitationCode, publishedDetails, assignmentDueMillis,reviewEvidence,publicationVersion,assignmentProgressState,reviewLearningStages,activeReviewDuplicates,reviewInterventionSummary} from './teacher-class-policy.js';
import {classroomAssignmentEvidence,summarizeClassActivities,membershipStamp} from './classroom-submission-policy.js?v=20261214-class-report-activities';
import {buildJourneyPath,assignmentReadiness} from './journey-path.js';
import {approvedTeacherName,teacherNameCorrectionDetails} from './teacher-application-policy.js?v=20261214-teacher-suffix';

function session() {
    const user = auth.currentUser;
    if (!user) throw Error('Sign in to manage your classes.');
    return {user, check() { if (auth.currentUser !== user) throw Error('Your session changed. Sign in again.'); }};
}
async function approved(s,{includeApplication=false}={}) {
    const [snapshot,application] = await Promise.all([getDocFromServer(doc(db,'users',s.user.uid)),getDocFromServer(doc(db,'teacherApplications',s.user.uid))]);
    s.check();
    if (!snapshot.exists() || snapshot.data().role !== 'teacher' || snapshot.data().status !== 'active') throw Error('An approved teacher account is required.');
    const approval=application.data(),revision=snapshot.data().teacherVerifiedRevision;
    if(s.user.emailVerified!==true || !Number.isSafeInteger(revision) || revision<1 ||
        !application.exists() || approval?.status!=='approved' || approval.emailVerified!==true ||
        approval.revision!==revision || approval.email!==s.user.email){
        throw Object.assign(Error('Complete your verified-email teacher application before opening classroom tools.'),{code:'failed-precondition'});
    }
    return includeApplication?{profile:snapshot.data(),application:application.data()}:snapshot.data();
}
function refFor(name, id) {
    if (typeof id !== 'string' || !id || id.includes('/')) throw Error('Invalid record.');
    return doc(db, name, id);
}
async function owned(s, classId, active = true) {
    await approved(s);
    const snapshot = await getDocFromServer(refFor('classes', classId));
    s.check();
    if (!snapshot.exists() || snapshot.data().teacherId !== s.user.uid) throw Error('This class is unavailable.');
    if (active && snapshot.data().status !== 'active') throw Error('Restore this class before making changes.');
    return {id: snapshot.id, ...snapshot.data()};
}
async function list(s, name, filters) {
    const rows = [];
    let cursor;
    do {
        const batch = await getDocsFromServer(query(collection(db, name), ...filters, orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), limit(100)));
        s.check();
        rows.push(...batch.docs.map(d => ({...d.data(), id: d.id})));
        if (rows.length > 5000) throw Error('This view is too large to load safely. No partial report is shown.');
        if (batch.size < 100) return rows;
        cursor = batch.docs.at(-1);
    } while (true);
}
export async function loadTeacherClasses({includeProfile=false}={}) {
    const s=session(),identity=await approved(s,{includeApplication:includeProfile});
    const classes=await list(s, 'classes', [where('teacherId', '==', s.user.uid)]);
    return includeProfile?{...identity,classes}:classes;
}
export async function loadTeacherDashboard(classIds){
    if(!Array.isArray(classIds)||classIds.length>6||new Set(classIds).size!==classIds.length)throw Error('Load up to six classes in the dashboard.');
    const s=session();await approved(s);const results=[];
    for(let offset=0;offset<classIds.length;offset+=2){
        const group=await Promise.allSettled(classIds.slice(offset,offset+2).map(async classId=>{
            const classroom=await getDocFromServer(refFor('classes',classId));s.check();
            if(!classroom.exists()||classroom.data().teacherId!==s.user.uid||classroom.data().status!=='active')throw Error('Class unavailable.');
            const kinds=['classMembers','classAssignments','classReviewAssignments','classAnnouncements','classHelpRequests','classReviewReflections','classmates'];
            const snapshots=await Promise.allSettled(kinds.map(name=>getDocsFromServer(query(name==='classmates'?collection(db,'classes',classId,'classmates'):collection(db,name),...(name==='classmates'?[]:[where('classId','==',classId)]),...(name==='classMembers'?[where('status','==','active')]:[]),orderBy(documentId()),limit(101)))));s.check();
            return {classId,collections:Object.fromEntries(kinds.map((name,index)=>{const result=snapshots[index];return [name,result.status==='fulfilled'?{rows:result.value.docs.slice(0,100).map(d=>({...d.data(),id:d.id})),limited:result.value.size>100}:{rows:[],unavailable:true}];}))};
        }));s.check();group.forEach((result,index)=>results.push(result.status==='fulfilled'?result.value:{classId:classIds[offset+index],unavailable:true}));
    }
    return results;
}
export async function removeTeacherClassMember(classId,userId,expectedJoinedAt) {
    const s=session();
    await approved(s);
    const reference=refFor('classMembers',userId+'_'+classId);
    await runTransaction(db,async tx=>{
        const classroom = (await tx.get(refFor('classes', classId))).data();
        s.check();
        if (!classroom || classroom.teacherId !== s.user.uid) throw Object.assign(Error('This classroom is unavailable.'), {code:'permission-denied'});
        if (classroom.status !== 'active') throw Object.assign(Error('This classroom was archived. Check classroom status before managing the roster.'), {code:'class/membership-changed'});
        const member = (await tx.get(reference)).data();
        s.check();
        if (!member || member.classId !== classId || member.userId !== userId || member.status !== 'active' ||
            (expectedJoinedAt !== undefined && membershipStamp(member.joinedAt) !== membershipStamp(expectedJoinedAt))) {
            throw Object.assign(Error('This student’s membership changed. Check the current roster before removing anyone.'), {code:'class/membership-changed'});
        }
        tx.delete(reference);
        tx.delete(doc(db,'classes',classId,'classmates',userId));
    });s.check();
}
export function newTeacherClassId() {
    return doc(collection(db, 'classes')).id;
}
export async function createTeacherClass(section, description, classId = newTeacherClassId()) {
    const values = classDetails(gradeFiveClassName(section), description), s = session(), {application} = await approved(s,{includeApplication:true});
    const ref = refFor('classes', classId);
    const {loadTeacherPlan, teacherPlanRequest} = await import('./teacher-plan-client.js');
    try {
        if ((await loadTeacherPlan()).enabled) {
            s.check();
            await teacherPlanRequest({action: 'create', classId, section, description: values.description});
        } else {
            s.check();
            await setDoc(ref, {...values, teacherId: s.user.uid, teacherName:approvedTeacherName(application), status: 'active', currentJoinCode: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp()});
        }
    } catch (error) {
        // Recover a committed create whose response was interrupted, or whose retry hit the same document.
        const saved = await getDocFromServer(ref).then(snapshot => snapshot.data(), () => null);
        s.check();
        if (!saved || saved.teacherId !== s.user.uid || saved.name !== values.name || (saved.description || '') !== values.description) throw error;
    }
    s.check();
    return classId;
}
export async function editTeacherClass(classId, name, description, expected) {
    const s = session();
    await approved(s);
    const ref = refFor('classes', classId);
    await runTransaction(db, async transaction => {
        const current = (await transaction.get(ref)).data();
        s.check();
        if (!current || current.teacherId !== s.user.uid) throw Object.assign(Error('This classroom is unavailable.'), {code:'permission-denied'});
        if (current.status !== 'active' || (expected && (current.name !== expected.name || (current.description || '') !== (expected.description || '')))) {
            throw Object.assign(Error('Classroom details changed in another session. Check the current details before saving.'), {code:'class/details-changed'});
        }
        const values = classDetails(gradeFiveSectionFromName(current.name) === null ? name : gradeFiveClassName(name), description);
        if (current.name === values.name && (current.description || '') === values.description) return;
        transaction.update(ref, {...values, updatedAt: serverTimestamp()});
    });
    s.check();
}
export async function setTeacherClassStatus(classId, status) {
    if (!['active', 'archived'].includes(status)) throw Error('Invalid class status.');
    const s = session(); await owned(s, classId, false);
    const {loadTeacherPlan, teacherPlanRequest} = await import('./teacher-plan-client.js');
    if ((await loadTeacherPlan()).enabled) {
        s.check();
        await teacherPlanRequest({action: 'setStatus', classId, status});
        return;
    }
    s.check();
    const ref = refFor('classes', classId);
    await runTransaction(db, async transaction => {
        const classroom = (await transaction.get(ref)).data();
        s.check();
        if (!classroom || classroom.teacherId !== s.user.uid) throw Object.assign(Error('This classroom is unavailable.'), {code:'permission-denied'});
        if (classroom.status === status) return;
        const codeRef = classroom.currentJoinCode ? doc(db, 'classJoinCodes', classroom.currentJoinCode) : null;
        const invitation = codeRef ? (await transaction.get(codeRef)).data() : null;
        s.check();
        if (invitation?.classId === classId && invitation.teacherId === s.user.uid && invitation.status === 'active') transaction.update(codeRef, {status:'revoked'});
        transaction.update(ref, {status, currentJoinCode:'', updatedAt:serverTimestamp()});
    });
    s.check();
}
export async function rotateTeacherCode(classId, revokeOnly = false, expectedCode) {
    const s = session(); await owned(s, classId);
    const code = revokeOnly ? '' : invitationCode();
    const result = await runTransaction(db, async tx => {
        s.check();
        const ref = refFor('classes', classId), snapshot = await tx.get(ref);
        const classroom = snapshot.data();
        if (!classroom || classroom.teacherId !== s.user.uid || classroom.status !== 'active') throw Error('This class is unavailable.');
        if (expectedCode !== undefined && (classroom.currentJoinCode || '') !== expectedCode) {
            const error = new Error('The invitation changed in another session. Refresh the classroom to see the current code.');
            error.code = 'failed-precondition';
            throw error;
        }
        if (code) {
            const collision = await tx.get(doc(db, 'classJoinCodes', code));
            if (collision.exists()) throw Error('Unable to reserve a code. Please try again.');
        }
        tx.update(ref, {currentJoinCode: code, updatedAt: serverTimestamp()});
        if (classroom.currentJoinCode) tx.update(doc(db, 'classJoinCodes', classroom.currentJoinCode), {status: 'revoked'});
        if (code) tx.set(doc(db, 'classJoinCodes', code), {classId, teacherId: s.user.uid, className:classroom.name,status: 'active', expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86400000), createdAt: serverTimestamp()});
        return code;
    });
    s.check(); return result;
}
export async function loadTeacherClass(classId) {
    const s = session(), ref=refFor('classes',classId);
    // Rules protect the class read independently; verify account and class
    // together instead of waiting through three sequential round trips.
    const [,snapshot]=await Promise.all([approved(s),getDocFromServer(ref)]);s.check();
    if(!snapshot.exists()||snapshot.data().teacherId!==s.user.uid)throw Error('This class is unavailable.');
    const classroom={id:snapshot.id,...snapshot.data()};
    const [members, announcements, goals, reviews] = await Promise.all([
        list(s, 'classMembers', [where('classId', '==', classId), where('status', '==', 'active')]),
        list(s, 'classAnnouncements', [where('classId', '==', classId)]),
        list(s, 'classAssignments', [where('classId', '==', classId)]),
        list(s, 'classReviewAssignments', [where('classId', '==', classId)])
    ]);
    let invitation = null;
    if (classroom.currentJoinCode) {
        const snapshot = await getDocFromServer(doc(db, 'classJoinCodes', classroom.currentJoinCode)); s.check();
        if (snapshot.exists()) invitation = snapshot.data();
    }
    return {classroom, members, announcements, assignments:[...goals,...reviews.map(a=>({...a,assignmentType:'targeted-review'}))], invitation};
}
export async function loadTeacherClassRoster(classId,{includeActivities=false}={}){
    const s=session(),classroom=await owned(s,classId);
    const [members,activities]=await Promise.all([
        list(s,'classMembers',[where('classId','==',classId),where('status','==','active')]),
        includeActivities?list(s,'classAssignments',[where('classId','==',classId),where('status','==','published')]):null
    ]);
    s.check();
    return includeActivities?{classroom,members,activities:activities.filter(activity=>activity.assignmentType!=='targeted-review')}:{classroom,members};
}
export async function loadTeacherActivityProgressContext(classId, activity) {
    const s = session();
    await owned(s, classId);
    const name = activity.assignmentType === 'targeted-review' ? 'classReviewAssignments' : 'classAssignments';
    const [snapshot, members] = await Promise.all([
        getDocFromServer(refFor(name, activity.id)),
        list(s, 'classMembers', [where('classId', '==', classId), where('status', '==', 'active')])
    ]);
    s.check();
    const saved = snapshot.data();
    const current = saved && name === 'classReviewAssignments' ? {...saved, assignmentType:'targeted-review'} : saved;
    if (!current || current.classId !== classId || publicationVersion(current) !== publicationVersion(activity)) return null;
    return name === 'classReviewAssignments' ? members.filter(member => member.userId === current.userId) : members;
}
export async function loadTeacherStudent(classId,userId,{includeStory=false,includeClassActivities=false}={}){
    const s=session();await owned(s,classId);
    const classActivities=includeClassActivities
        ? await list(s,'classAssignments',[where('classId','==',classId),where('status','==','published')]).catch(()=>null)
        : undefined;
    const report=await readTeacherStudent(s,classId,userId,{includeStory,classActivities});
    if(classActivities===null)report.classActivities=null;
    return report;
}
export async function loadTeacherStudentBatch(classId,userIds,{classActivities,reportTime}={}){
    if(!Array.isArray(userIds)||userIds.length>20||new Set(userIds).size!==userIds.length)throw Error('Load up to 20 distinct students at a time.');
    const s=session();await owned(s,classId);const results=[];
    for(let offset=0;offset<userIds.length;offset+=3){results.push(...await Promise.allSettled(userIds.slice(offset,offset+3).map(userId=>readTeacherStudent(s,classId,userId,{classActivities,reportTime}))));s.check();}
    return results;
}
async function prepareTeacherStudentRead(s,classId,userId){
    const member = await getDocFromServer(refFor('classMembers', userId + '_' + classId)); s.check();
    if (!member.exists() || member.data().userId !== userId || member.data().classId !== classId || member.data().status !== 'active') throw Error('This student is no longer an active member.');
    // Rules recheck ownership and membership on EVERY subsequent report read.
    await setDoc(doc(db, 'teacherStudentLinks', s.user.uid + '_' + userId), {teacherId: s.user.uid, userId, classId}); s.check();
    return member.data();
}
export async function loadStudentCheckIns(classId,userIds){
    if(!Array.isArray(userIds)||userIds.length>4)throw Error('Check up to four students at a time.');
    const s=session();
    await owned(s,classId);
    const results=await Promise.allSettled(userIds.map(async userId=>{
        await prepareTeacherStudentRead(s,classId,userId);
        const [attempts,feedback]=await Promise.allSettled([
            list(s,'studentQuizAttempts',[where('userId','==',userId)]),
            list(s,'classFeedback',[where('classId','==',classId),where('teacherId','==',s.user.uid),
                where('userId','==',userId),where('understanding','==','needs-help')])
        ]);
        return {attempts:attempts.value,feedback:feedback.value};
    }));
    s.check();
    return results;
}
export async function loadTeacherMissionProgressBatch(classId,userIds){
    if(!Array.isArray(userIds)||userIds.length>20||new Set(userIds).size!==userIds.length)throw Error('Load up to 20 distinct students at a time.');
    const s=session();
    await owned(s,classId);
    const results=[];
    for(let offset=0;offset<userIds.length;offset+=4){
        const group=userIds.slice(offset,offset+4);
        results.push(...await Promise.allSettled(group.map(async userId=>{
            await prepareTeacherStudentRead(s,classId,userId);
            return list(s,'studentProgress',[where('userId','==',userId),where('completed','==',true)]);
        })));
        s.check();
    }
    return results;
}
async function readTeacherStudent(s,classId,userId,{includeStory=false,classActivities,reportTime}={}){
    const member=await prepareTeacherStudentRead(s,classId,userId);
    const [profile, progress, attempts, storyCheckpoints] = await Promise.all([
        getDocFromServer(refFor('users', userId)),
        list(s, 'studentProgress', [where('userId', '==', userId)]),
        list(s, 'studentQuizAttempts', [where('userId', '==', userId)]),
        includeStory && member.joinedAt ? getDocsFromServer(query(
            collection(db, 'classes', classId, 'storyCheckpoints', userId, 'missions'),
            where('updatedAt', '>=', member.joinedAt)
        )).then(result => result.docs.map(record => ({...record.data(), missionId: record.id}))).catch(() => null) : null
    ]);
    s.check();
    const report={userId,profile:profile.exists()?profile.data():null,progress,attempts,storyCheckpoints};
    if(classActivities)report.classActivities=summarizeClassActivities(classActivities,attempts,member,userId,reportTime);
    return report;
}
export async function loadTeacherRosterNames(classId,userIds,{includeAvatar=false}={}) {
    if (!Array.isArray(userIds) || userIds.length > 20) throw Error('Load up to 20 students at a time.');
    const s = session(); await owned(s, classId);
    const result = [];
    for (let offset = 0; offset < userIds.length; offset += 5) {
        const batch = await Promise.allSettled(userIds.slice(offset, offset + 5).map(async userId => {
            await setDoc(refFor('teacherStudentLinks', s.user.uid + '_' + userId), {teacherId:s.user.uid, userId, classId}); s.check();
            const profile = await getDocFromServer(refFor('users', userId)); s.check();
            if (!profile.exists()) throw Error('Profile unavailable.');
            const record=profile.data();
            const identity={userId,name:[record.firstName,record.middleName,record.lastName,record.nameSuffix].filter(Boolean).join(' ')};
            if(includeAvatar)identity.avatarId=typeof record.avatarId==='string'&&record.avatarId?record.avatarId:null;
            return identity;
        }));
        s.check();
        batch.forEach((item, i) => result.push(item.status === 'fulfilled' ? item.value : {userId:userIds[offset+i],unavailable:true}));
    }
    return result;
}
export async function loadTeacherSharedAppearances(classId, userIds) {
    const s = session();
    const classroom = refFor('classes', classId);
    const ids = [...new Set(userIds)];
    if (!ids.length) return new Map();
    if (ids.length > 20) throw Error('Load up to 20 student portraits at a time.');
    // This projection is already readable by the class owner. Private cosmetics stay owner-only.
    const snapshot = await getDocsFromServer(query(collection(classroom, 'classmates'), where(documentId(), 'in', ids)));
    s.check();
    const appearances = new Map();
    for (const item of snapshot.docs) {
        const {avatarId,frameId} = item.data();
        if (typeof avatarId === 'string') appearances.set(item.id, {avatarId,frameId});
    }
    return appearances;
}
export async function loadTeacherMissions({includeReviewTopics=true, includePreview=false}={}) {
    const s = session(); await approved(s);
    const [missions, chapters, scenes, eras] = await Promise.all([
        list(s, 'missions', [where('status', '==', 'active')]),
        list(s, 'chapters', [where('status', '==', 'active')]),
        includeReviewTopics || includePreview ? list(s, 'storyScenes', [where('status', '==', 'active')]) : [],
        includePreview ? list(s, 'eras', [where('status', '==', 'active')]) : []
    ]);
    s.check();
    return missions.map(mission => {
        const chapter = chapters.find(item => item.id === mission.chapterId);
        const missionScenes = scenes.filter(scene => scene.missionId === mission.id);
        // Display metadata only; assignment writes still use the existing fields.
        const topics=new Map();for(const scene of missionScenes)for(const topic of (Array.isArray(scene.reviewTopics)?scene.reviewTopics:[]))if(typeof topic==='string'&&topic.trim()&&!topics.has(topic))topics.set(topic,{key:topic,sceneId:scene.id,label:topic.replace(/[-_]+/g,' ')});
        const era = includePreview ? eras.find(item => item.id === chapter?.eraId) : null;
        return {...mission, chapterTitle: chapter?.title || '', chapterOrder: chapter?.order ?? null,reviewTopics:[...topics.values()],
            ...(includePreview ? {eraTitle: era?.title || '', previewScenes: missionScenes.sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0))} : {})};
    });
}
export async function loadTeacherAssignmentProgress(classId, missionId, userIds) {
    const assignment=typeof missionId==='object'?missionId:null;missionId=assignment?.missionId||missionId;
    if (!Array.isArray(userIds) || userIds.length > 20 || new Set(userIds).size !== userIds.length) throw Error('Load up to 20 students at a time.');
    const s = session(); await owned(s, classId);
    const results = [];
    // Share a single curriculum lookup across this report page. Readiness is
    // supplemental: a failed lookup must never discard a verified result.
    let catalog;
    async function readinessFor(userId, evidence, progress) {
        if (assignment.status !== 'published' || evidence.unavailable || evidence.completed || evidence.attempted) return;
        try {
            catalog ??= Promise.all(['eras','chapters','missions'].map(name=>list(s,name,[where('status','==','active')])));
            const [[eras,chapters,missions],missionProgress,chapterProgress] = await Promise.all([
                catalog, progress ?? list(s,'studentProgress',[where('userId','==',userId)]),
                list(s,'studentChapterProgress',[where('userId','==',userId)])
            ]);
            s.check();
            const path=buildJourneyPath({userId,eras,chapters,missions,challenges:[],missionProgress,chapterProgress})
                .flatMap(era=>era.chapters.flatMap(chapter=>chapter.missions));
            return assignmentReadiness(path,assignment).state;
        } catch { s.check(); return 'unknown'; }
    }
    for (let offset = 0; offset < userIds.length; offset += 5) {
        const ids = userIds.slice(offset, offset + 5);
        const batch = await Promise.allSettled(ids.map(async userId => {
            const member = await getDocFromServer(refFor('classMembers', userId + '_' + classId)); s.check();
            if (!member.exists() || member.data().userId !== userId || member.data().classId !== classId || member.data().status !== 'active') throw Error('Membership changed.');
            await setDoc(refFor('teacherStudentLinks', s.user.uid + '_' + userId), {teacherId:s.user.uid, userId, classId}); s.check();
            if(assignment?.assignmentType==='targeted-review'){
                if(assignment.userId!==userId)throw Error('This review belongs to another student.');
                const requested=!!assignment.reflectionQuestion;
                const reflectionRead=requested&&assignment.id?getDocsFromServer(query(collection(db,'classReviewReflections'),where('classId','==',classId),where(documentId(),'==',assignment.id),limit(1))).then(snapshot=>{const row=snapshot.docs[0]?.data()||null;return {row,available:!row||(row.userId===userId&&row.reviewId===assignment.id)};},()=>({row:null,available:false})):Promise.resolve({row:null,available:!requested});
                const [attempts,reflection]=await Promise.all([list(s,'studentQuizAttempts',[where('userId','==',userId)]),reflectionRead]);s.check();
                const evidence=reviewEvidence(assignment,attempts,userId),stages=reviewLearningStages(evidence,reflection.row,{requested,reflectionAvailable:reflection.available});
                const responseTime=reflection.row?.respondedAt?.toMillis?.(),assignedTime=assignment.assignedAt?.toMillis?.();
                const followup=stages.guidance==='sent'&&Number.isFinite(responseTime)&&responseTime>=assignedTime&&responseTime<=Date.now()?reviewEvidence({...assignment,assignedAt:reflection.row.respondedAt},attempts,userId):null;
                const intervention=reviewInterventionSummary(evidence,stages,followup);
                const readiness=await readinessFor(userId,evidence);
                return {userId,progress:{...evidence,readiness,chapterId:assignment.chapterId,missionId,reviewEvidence:evidence,reviewStages:stages,reviewIntervention:intervention},unavailable:evidence.unavailable};
            }
            // An empty owner-filtered query is authorized; getting a missing
            // completion cannot establish resource.data.userId in teacher rules.
            const progress = await list(s, 'studentProgress', [where('userId', '==', userId)]); s.check();
            const data = progress.find(record => record.missionId === missionId) || null;
            if (data && (data.userId !== userId || data.missionId !== missionId)) throw Error('Progress context changed.');
            if(assignment){
                const attempts=await list(s,'studentQuizAttempts',[where('userId','==',userId)]);s.check();
                const evidence=classroomAssignmentEvidence(assignment,attempts,member.data(),userId);
                const readiness=await readinessFor(userId,evidence,progress);
                return {userId,progress:{...evidence,readiness,chapterId:assignment.chapterId,missionId,priorSoloCompleted:!!data?.completed&&(!data.chapterId||data.chapterId===assignment.chapterId)},unavailable:evidence.unavailable};
            }
            return {userId, progress:data};
        }));
        s.check();
        batch.forEach((item, index) => results.push(item.status === 'fulfilled' ? item.value : {userId:ids[index], unavailable:true}));
    }
    return results;
}
export function watchTeacherAssignmentProgress(assignment,loaded,onChange,onError){
    const {user}=session();
    let active=true;
    const stops=loaded.map(({userId,progress,unavailable})=>{
        if(unavailable)return null;
        const restrictions=[where('userId','==',userId),where('missionId','==',assignment.missionId)];
        if(assignment.assignmentType!=='targeted-review')restrictions.push(where('classroom.assignmentId','==',assignment.id));
        let seen;
        return onSnapshot(query(collection(db,'studentQuizAttempts'),...restrictions),{includeMetadataChanges:true},snapshot=>{
            if(!active||auth.currentUser!==user||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
            const key=snapshot.docs.map(row=>row.id).join('|');
            if(seen===key)return;
            const first=seen===undefined;
            seen=key;
            if(!first||snapshot.docs.some(row=>(row.data().completedAt?.toMillis?.()||0)>(progress?.latestAt?.toMillis?.()||0)))onChange();
        },()=>{if(active&&auth.currentUser===user)onError();});
    });
    return ()=>{active=false;stops.forEach(stop=>stop?.());};
}
export function newTeacherPublicationId(){return doc(collection(db,'classAssignments')).id;}
function reviewPublishError(message){return Object.assign(Error(message),{code:'failed-precondition'});}
async function prepareReviewPublication(s,classId,fields,userIds,excludedIds,confirmNewRound){
    const ref=refFor('classReviewPublicationState',classId);
    let state,existing;
    try{state=await getDocFromServer(ref);existing=fields.status==='published'?await list(s,'classReviewAssignments',[where('classId','==',classId)]):[];}catch(error){throw reviewPublishError('Could not check existing reviews. Nothing was submitted. Check the connection and try again.');}
    s.check();
    const duplicates=fields.status==='published'?activeReviewDuplicates(existing,classId,fields.missionId,userIds,excludedIds):[];
    if(duplicates.length&&!(typeof confirmNewRound==='function'&&await confirmNewRound(duplicates)))throw reviewPublishError('No new reviews were submitted. Open the existing review, or confirm a new round. Your instructions are preserved.');
    s.check();
    return {ref,version:state.exists()?state.data().revision:0};
}
async function checkReviewPublication(tx,prepared){
    const current=await tx.get(prepared.ref),revision=current.exists()?current.data().revision:0;
    if(revision!==prepared.version)throw reviewPublishError('Reviews changed in another tab or device. Nothing was submitted. Check the latest reviews and submit again to confirm your choice.');
}
function advanceReviewPublication(tx,prepared,classId){tx.set(prepared.ref,{classId,revision:prepared.version+1,updatedAt:serverTimestamp()});}
export async function saveTeacherPublication(classId, kind, values, id = null, creationId = null, confirmNewRound = null) {
    if (!['announcement', 'assignment'].includes(kind)) throw Error('Invalid classroom item.');
    const fields = publishedDetails(kind, values), s = session(); await owned(s, classId);
    if (kind === 'assignment') {
        if (Object.hasOwn(values,'dueDate')) {
            const deadline = assignmentDueMillis(values.dueDate);
            if (deadline !== null) fields.dueAt = Timestamp.fromMillis(deadline);
        } else if (values.dueAt?.toMillis) fields.dueAt = values.dueAt;
    }
    const review=kind==='assignment'&&values.assignmentType==='targeted-review';
    if(review){fields.assignmentType='targeted-review';fields.userId=values.userId;refFor('users',values.userId);Object.assign(fields,reviewTeachingFields(values));}
    const name = kind === 'announcement' ? 'classAnnouncements' : review?'classReviewAssignments':'classAssignments';
    const ref = id ? refFor(name, id) : creationId?refFor(name,creationId):doc(collection(db, name));
    let prepared=null;
    if(review){
        const old=id?await getDocFromServer(ref):null;s.check();
        // Published edits do not start a new round, but still advance the class revision.
        const checking=old?.exists()&&old.data().status==='published'?{...fields,status:'draft'}:fields;
        prepared=await prepareReviewPublication(s,classId,checking,[values.userId],[ref.id],confirmNewRound);
    }
    await runTransaction(db, async tx => {
        if(prepared)await checkReviewPublication(tx,prepared);
        let previous=null;
        if (id) {
            const old = await tx.get(ref); s.check();
            if (!old.exists() || old.data().classId !== classId) throw Error('This classroom item is unavailable.');
            previous=old.data();
            if(typeof values.expectedVersion!=='string'||publicationVersion(previous)!==values.expectedVersion)throw Object.assign(Error('This item changed after you opened it. Your edits are kept. Copy any text you need, cancel editing, refresh the saved list, and reopen the latest item before saving.'),{code:'failed-precondition'});
        } else {
            const existing = await tx.get(ref); s.check();
            if (existing.exists()) throw reviewPublishError('This item was already saved. Refresh the classroom and open the saved item before making changes. Nothing was overwritten.');
        }
        const ending=kind==='assignment'&&['closed','withdrawn'].includes(fields.status);
        if(kind==='assignment'&&(previous&&['closed','withdrawn'].includes(previous.status)||ending&&(!previous||previous.status!=='published')))throw Object.assign(Error('Only a published activity can be ended. Ended activities stay read-only; create a new activity to assign it again.'),{code:'failed-precondition'});
        if (kind === 'assignment' && !review && previous?.status === 'published' && fields.status === 'published' &&
            ['title','instructions','missionId','chapterId'].every(key => (previous[key] || '') === (fields[key] || '')) &&
            (previous.dueAt?.toMillis?.() ?? null) === (fields.dueAt?.toMillis?.() ?? null)) return;
        if(ending)fields.endedAt=serverTimestamp();
        if(review){if(previous&&(previous.userId!==values.userId||previous.missionId!==fields.missionId||previous.chapterId!==fields.chapterId))throw Error('Create a new review to change its student or mission.');fields.assignedAt=previous?.assignedAt||(fields.status==='published'?serverTimestamp():null);}
        if(prepared)advanceReviewPublication(tx,prepared,classId);
        tx.set(ref, {...fields, classId,...(kind==='assignment'&&!review?{submissionVersion:ending?(previous?.submissionVersion??1):(previous?.submissionVersion??0)+1}:{}), publishedAt: serverTimestamp(), updatedAt: serverTimestamp()});
    });
    s.check(); return ref.id;
}
export async function createTeacherReviews(classId,values,userIds,recordIds=null,confirmNewRound=null){
    if(!['draft','published'].includes(values.status))throw reviewPublishError('New reviews must be saved as drafts or published.');
    if(!Array.isArray(userIds)||!userIds.length||userIds.length>10||new Set(userIds).size!==userIds.length)throw Error('Choose 1 to 10 students for this review.');
    if(recordIds&&(userIds.some(userId=>typeof recordIds[userId]!=='string'||!recordIds[userId]||recordIds[userId].includes('/'))||new Set(userIds.map(userId=>recordIds[userId])).size!==userIds.length))throw Error('Invalid review request IDs.');
    const s=session();await owned(s,classId);const fields={...publishedDetails('assignment',values),...reviewTeachingFields(values)},deadline=assignmentDueMillis(values.dueDate);
    if(deadline!==null)fields.dueAt=Timestamp.fromMillis(deadline);
    const ids=recordIds||Object.fromEntries(userIds.map(userId=>[userId,doc(collection(db,'classReviewAssignments')).id]));
    const prepared=await prepareReviewPublication(s,classId,fields,userIds,Object.values(ids),confirmNewRound);
    await runTransaction(db,async tx=>{
        await checkReviewPublication(tx,prepared);
        const members=await Promise.all(userIds.map(userId=>tx.get(refFor('classMembers',userId+'_'+classId))));s.check();
        members.forEach((member,index)=>{if(!member.exists()||member.data().status!=='active'||member.data().userId!==userIds[index]||member.data().classId!==classId)throw reviewPublishError('A selected student is no longer in this class. Reload the student list.');});
        const existing=await Promise.all(userIds.map(userId=>tx.get(refFor('classReviewAssignments',ids[userId]))));s.check();
        if(existing.some(record=>record.exists()))throw reviewPublishError('Some reviews were already saved. Refresh the classroom before making changes. Nothing was overwritten.');
        advanceReviewPublication(tx,prepared,classId);
        for(const userId of userIds)tx.set(refFor('classReviewAssignments',ids[userId]),{...fields,classId,userId,assignmentType:'targeted-review',assignedAt:fields.status==='published'?serverTimestamp():null,publishedAt:serverTimestamp(),updatedAt:serverTimestamp()});
    });s.check();
}
function reviewTeachingFields(values){
    const reviewTopic=String(values.reviewTopic||'').trim(),reviewSceneId=String(values.reviewSceneId||'').trim(),reflectionQuestion=String(values.reflectionQuestion||'').trim();
    if(reviewTopic.length>150||reviewSceneId.length>150||reflectionQuestion.length>500||reviewSceneId.includes('/'))throw Error('Check your topic and understanding prompt.');
    if(!!reviewTopic!==!!reviewSceneId)throw Error('Choose an available mapped review topic.');
    return {reviewTopic,reviewSceneId,reflectionQuestion};
}
export async function loadTeacherReadiness(classId,missionId,userIds){
    const s=session();await owned(s,classId);
    if(!Array.isArray(userIds)||userIds.length>20)throw Error('Check up to 20 students at a time.');
    const [eras,chapters,missions]=await Promise.all(['eras','chapters','missions'].map(name=>list(s,name,[where('status','==','active')])));s.check();
    const mission=missions.find(m=>m.id===missionId);if(!mission)throw Error('Mission unavailable.');const results=[];
    for(let offset=0;offset<userIds.length;offset+=5){const group=await Promise.allSettled(userIds.slice(offset,offset+5).map(async userId=>{const member=await getDocFromServer(refFor('classMembers',userId+'_'+classId));s.check();if(!member.exists()||member.data().userId!==userId||member.data().status!=='active')throw Error('Membership changed.');await setDoc(refFor('teacherStudentLinks',s.user.uid+'_'+userId),{teacherId:s.user.uid,userId,classId});s.check();const [profile,progress,chapterProgress,attempts]=await Promise.all([getDocFromServer(refFor('users',userId)),list(s,'studentProgress',[where('userId','==',userId)]),list(s,'studentChapterProgress',[where('userId','==',userId)]),list(s,'studentQuizAttempts',[where('userId','==',userId)])]);s.check();const report={profile:profile.exists()?profile.data():null,progress,attempts};const path=buildJourneyPath({userId,eras,chapters,missions,challenges:[],chapterProgress,missionProgress:report.progress}).flatMap(e=>e.chapters.flatMap(c=>c.missions));return {userId,name:[report.profile?.firstName,report.profile?.middleName,report.profile?.lastName,report.profile?.nameSuffix].filter(Boolean).join(' ')||'Student',...assignmentReadiness(path,{missionId,chapterId:mission.chapterId}),latestScore:[...report.attempts].filter(a=>a.missionId===missionId&&a.chapterId===mission.chapterId).sort((a,b)=>(b.completedAt?.toMillis?.()||0)-(a.completedAt?.toMillis?.()||0))[0]?.score};}));group.forEach((r,i)=>results.push(r.status==='fulfilled'?r.value:{userId:userIds[offset+i],state:'unknown'}));s.check();}
    return results;
}
export async function teacherRecognition(classId,userId,award=null){
    const s=session();
    await owned(s,classId);
    refFor('users',userId);
    const member=await getDocFromServer(refFor('classMembers',userId+'_'+classId));
    s.check();
    if(!member.exists()||member.data().status!=='active'||member.data().classId!==classId||member.data().userId!==userId)
        throw Error('This student is no longer in the class.');
    const teacherId=s.user.uid;
    if(!award)return list(s,'classRecognition',[where('classId','==',classId),where('userId','==',userId),where('teacherId','==',teacherId)]);
    const {badge,note}=award;
    if(!recognitionBadges.some(item=>item.id===badge)||typeof note!=='string'||note.length>180)throw Error('Check your badge and note.');
    // The create-only rule and stable ID prevent concurrent awards or retries from replacing a badge.
    await setDoc(refFor('classRecognition',classId+'_'+userId+'_'+badge),{
        teacherId,classId,userId,badge,note:note.trim(),awardedAt:serverTimestamp(),seenAt:null
    });
    s.check();
}
export async function loadTeacherFeedback(classId, userId, missionId = null) {
    const s = session(); await owned(s, classId);
    const membership = await getDocFromServer(refFor('classMembers', userId + '_' + classId)); s.check();
    if (!membership.exists() || membership.data().status !== 'active' || membership.data().userId !== userId) throw Error('This student is no longer an active member.');
    const filters=[where('classId','==',classId),where('userId','==',userId),where('teacherId','==',s.user.uid)];
    if(missionId)filters.push(where('missionId','==',missionId));
    return list(s,'classFeedback',filters);
}
export async function loadFeedbackRequests(classId) {
    const {members}=await loadTeacherClassRoster(classId);
    const s=session(), rows=[];
    await owned(s,classId);
    let incomplete=false;
    // Each query is scoped to a member so Firestore can verify active membership.
    for(let i=0;i<members.length;i+=5){
        const batch=await Promise.allSettled(members.slice(i,i+5).map(({userId})=>list(s,'classFeedback',[
            where('classId','==',classId),where('teacherId','==',s.user.uid),
            where('userId','==',userId),where('understanding','==','needs-help')
        ])));
        s.check();
        for(const result of batch){
            if(result.status==='rejected')incomplete=true;
            else rows.push(...result.value.filter(row=>row.responseRevision===row.revision));
        }
    }
    return {rows,incomplete};
}
export async function sendTeacherFeedback(classId, userId, missionId, body, expectedRevision = null, expectedResponse) {
    const message = String(body ?? '').trim();
    if (!message || message.length > 1500) throw Error('Write feedback using 1 to 1500 characters.');
    const s = session(); await owned(s, classId);
    refFor('users',userId); refFor('missions',missionId);
    const target = refFor('classFeedback',classId + '_' + userId + '_' + missionId);
    await runTransaction(db, async tx => {
        const [member, mission, previous] = await Promise.all([tx.get(refFor('classMembers',userId + '_' + classId)),tx.get(refFor('missions',missionId)),tx.get(target)]); s.check();
        if (!member.exists() || member.data().userId !== userId || member.data().status !== 'active') throw Error('This student is no longer an active member.');
        if (!mission.exists() || mission.data().status !== 'active') throw Error('Choose an available mission.');
        const old = previous.exists() ? previous.data() : null;
        if (old && (old.classId !== classId || old.userId !== userId || old.missionId !== missionId || old.teacherId !== s.user.uid)) throw Error('Feedback context changed. Refresh and try again.');
        if(expectedRevision!==null&&expectedRevision!==(old?.revision||0)){
            if(old?.body===message)return;
            throw Error('Feedback changed since you opened it. Copy your draft, then reopen this feedback to review the latest message.');
        }
        if(expectedResponse!==undefined&&(old?.understanding??null)!==expectedResponse)
            throw Error('The student changed their answer. Check the latest response before sending your draft.');
        if(old?.body===message)throw Error('Change your guidance before sending a new message.');
        tx.set(target,{classId,userId,teacherId:s.user.uid,missionId,chapterId:mission.data().chapterId,body:message,revision:(old?.revision || 0)+1,createdAt:old?.createdAt || serverTimestamp(),updatedAt:serverTimestamp(),readAt:null});
    }); s.check();
}
export async function loadTeacherSupportNotes(classId,userId) {
    const s=session();await owned(s,classId);
    const member=await getDocFromServer(refFor('classMembers',userId+'_'+classId));s.check();
    if(!member.exists()||member.data().userId!==userId||member.data().status!=='active')throw Error('This student is no longer an active member.');
    return list(s,'teacherSupportNotes',[where('classId','==',classId),where('userId','==',userId),where('teacherId','==',s.user.uid)]);
}
export async function saveTeacherSupportNote(classId,userId,missionId,status,note,expectedRevision) {
    const body=String(note??'').trim();
    if(!['planned','discussed'].includes(status)||!body||body.length>1500)throw Error('Choose a follow-up status and write a note using 1 to 1500 characters.');
    if(!Number.isInteger(expectedRevision)||expectedRevision<0)throw Error('Reload follow-up notes before saving.');
    const s=session();await owned(s,classId);refFor('users',userId);refFor('missions',missionId);
    const target=refFor('teacherSupportNotes',classId+'_'+userId+'_'+missionId);
    await runTransaction(db,async tx=>{
        const [member,mission,previous]=await Promise.all([tx.get(refFor('classMembers',userId+'_'+classId)),tx.get(refFor('missions',missionId)),tx.get(target)]);s.check();
        if(!member.exists()||member.data().userId!==userId||member.data().status!=='active')throw Error('This student is no longer an active member.');
        if(!mission.exists()||mission.data().status!=='active')throw Error('Choose an available mission.');
        const old=previous.exists()?previous.data():null;
        if(old&&(old.classId!==classId||old.userId!==userId||old.missionId!==missionId||old.teacherId!==s.user.uid))throw Error('Follow-up context changed.');
        if((old?.revision||0)!==expectedRevision)throw Error('This follow-up changed in another session. Reload notes before saving your changes.');
        tx.set(target,{classId,userId,teacherId:s.user.uid,missionId,chapterId:mission.data().chapterId,status,note:body,revision:expectedRevision+1,createdAt:old?.createdAt||serverTimestamp(),updatedAt:serverTimestamp(),statusAt:old?.status===status?old.statusAt:serverTimestamp()});
    });s.check();
}

export async function loadTeacherAccountSettings(){
    const s=session(),identity=await approved(s,{includeApplication:true});
    const [nameRequest,avatarResult]=await Promise.all([
        getDocFromServer(refFor('teacherNameRequests',s.user.uid)).then(snapshot=>snapshot.data()||null,()=>undefined),
        list(s,'avatars',[where('status','==','active')]).then(avatars=>({avatars}),()=>({avatars:[],avatarUnavailable:true}))
    ]);s.check();
    return {...identity,nameRequest,avatarUnavailable:!!avatarResult.avatarUnavailable,avatars:avatarResult.avatars.filter(a=>a.kind==='initials'||a.kind==='emoji'&&typeof a.icon==='string'&&a.icon.length<30)};
}
export async function saveTeacherAccountAvatar(avatarId){
    const s=session();await approved(s);const avatar=await getDocFromServer(refFor('avatars',avatarId));s.check();if(!avatar.exists()||avatar.data().status!=='active'||!['initials','emoji'].includes(avatar.data().kind))throw Error('Choose an available avatar.');
    const ref=refFor('users',s.user.uid);
    try{await updateDoc(ref,{avatarId,updatedAt:serverTimestamp()});}
    catch(error){
        if(!profileWriteUncertain(error))throw error;
        const current=await getDocFromServer(ref).catch(()=>null);
        if(current?.data()?.avatarId!==avatarId)throw error;
    }
    s.check();
}

function profileWriteUncertain(error){
    return ['unavailable','deadline-exceeded','unknown','internal','cancelled'].includes(String(error?.code||'').split('/').pop());
}

export async function requestTeacherNameCorrection(name,reason,lastSeen){
    const s=session();
    const values=teacherNameCorrectionDetails(name,reason);
    const {application}=await approved(s,{includeApplication:true});
    if(values.name===approvedTeacherName(application))throw Error('Enter the corrected name you would like reviewed.');
    const ref=refFor('teacherNameRequests',s.user.uid);
    const request={...values,status:'pending'};
    let result;
    try{
        result=await runTransaction(db,async transaction=>{
            const previous=(await transaction.get(ref)).data();s.check();
            if(previous?.status==='pending')return previous;
            if(previous&&(previous.status!==lastSeen?.status||
                previous.requestedAt?.toMillis?.()!==lastSeen?.requestedAt?.toMillis?.()))return previous;
            transaction.set(ref,{...request,requestedAt:serverTimestamp()});
            return request;
        });
    }catch(error){
        if(!profileWriteUncertain(error))throw error;
        result=(await getDocFromServer(ref).catch(()=>null))?.data();
        if(result?.status!=='pending')throw error;
    }
    s.check();
    return result;
}

export function watchTeacherJoinRequests(classId,onChange) {
    const s=session();
    let closed=false,unsubscribe;
    const current=()=>!closed&&auth.currentUser===s.user;
    const failed=()=>{if(current())onChange(null);};
    void owned(s,classId).then(()=>{
        if(!current())return;
        const pending=query(collection(db,'classJoinRequests'),where('classId','==',classId),
            where('status','==','pending'),limit(5001));
        unsubscribe=onSnapshot(pending,{includeMetadataChanges:true},snapshot=>{
            if(!current()||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
            onChange(snapshot.size>5000?null:snapshot.docs.map(d=>({...d.data(),id:d.id})));
        },failed);
    }).catch(failed);
    return ()=>{closed=true;unsubscribe?.();};
}

export async function loadTeacherJoinRequests(classId,{reviewed=false}={}) {
    const s = session();
    await owned(s, classId,!reviewed);
    const status=reviewed?where('status','in',['approved','declined']):where('status','==','pending');
    return list(s, 'classJoinRequests', [where('classId', '==', classId), status]);
}

export async function reviewTeacherJoinRequest(classId, request, decision) {
    const s = session();
    if (request.classId !== classId || request.id !== request.userId ||
        !['approved','declined'].includes(decision)) throw Error('Invalid join request.');
    await approved(s);
    if (decision === 'approved') {
        const {loadTeacherPlan, teacherPlanRequest} = await import('./teacher-plan-client.js');
        if ((await loadTeacherPlan()).enabled) {
            s.check();
            const requestedAt = request.requestedAt;
            await teacherPlanRequest({action: 'approve', classId, studentId: request.userId,
                requestedAt:requestedAt ? {seconds:requestedAt.seconds, nanoseconds:requestedAt.nanoseconds} : null});
            return;
        }
        s.check();
    }
    const requestRef = refFor('classJoinRequests', request.id);
    await runTransaction(db, async tx => {
        const [classSnapshot, requestSnapshot] = await Promise.all([tx.get(refFor('classes', classId)), tx.get(requestRef)]);
        const classroom = classSnapshot.data();
        const current = requestSnapshot.data();
        s.check();
        if (classroom?.teacherId !== s.user.uid || classroom.status !== 'active') {
            throw Object.assign(Error('Restore this classroom before reviewing join requests.'), {code:'failed-precondition'});
        }
        if (current?.status !== 'pending' || current.classId !== classId || current.userId !== request.userId ||
            !current.requestedAt?.isEqual(request.requestedAt)) throw Error('This request changed. Check requests again.');
        tx.update(requestRef, {status:decision, reviewedAt:serverTimestamp()});
        if(decision === 'approved') {
            tx.set(refFor('classMembers', request.userId + '_' + classId), {
                userId:request.userId, classId, joinCode:current.joinCode, status:'active', joinedAt:serverTimestamp()
            });
            tx.set(refFor('studentClassSlots', request.userId), {classId});
        }
    });
}
