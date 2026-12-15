import {auth,db} from './firebase-config.js';
import {doc,getDocFromServer,getDocsFromServer,collection,query,where,onSnapshot,runTransaction,serverTimestamp,writeBatch,deleteDoc} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
export function normalizeClassCode(value){const code=String(value||'').replace(/[\s-]/g,'').toUpperCase();if(!/^[A-Z0-9]{12}$/.test(code))throw Error('Enter the 12-character code your teacher provided.');return code;}
export async function loadStudentClassroomTeacherName(reference) {
    const user=auth.currentUser;
    if(!user)return 'Teacher';
    let timer;
    try {
        const lookup=import('./student-access-client.js').then(({studentAccessRequest})=>
            studentAccessRequest({action:'classroom-teacher-name',...reference}));
        const result=await Promise.race([lookup,new Promise(resolve=>{timer=setTimeout(resolve,4000);})]);
        return auth.currentUser===user&&typeof result?.teacherName==='string'&&result.teacherName ? result.teacherName : 'Teacher';
    } catch {
        return 'Teacher';
    } finally {
        clearTimeout(timer);
    }
}
export async function findStudentClass(user) {
    const memberships = await getDocsFromServer(query(collection(db, 'classMembers'), where('userId', '==', user.uid)));
    let endedClass = null;
    for (const membership of memberships.docs) {
        const { classId, status, joinedAt } = membership.data();
        if (status !== 'active' || !classId) continue;
        const classroom = await getDocFromServer(doc(db, 'classes', classId));
        const active = classroom.data()?.status === 'active';
        if (active) return { classId, active, joinedAt };
        endedClass = { classId, active };
    }
    return endedClass;
}
function deliveryUncertain(error){
    return ['unavailable','deadline-exceeded','unknown','internal'].includes(String(error?.code||'').replace(/^firestore\//,''));
}
async function confirmMembership(user,classId,joined,error){
    if(!deliveryUncertain(error)||auth.currentUser!==user)throw error;
    let memberships;
    try{memberships=await getDocsFromServer(query(collection(db,'classMembers'),where('userId','==',user.uid)));}
    catch{throw Object.assign(Error('The change could not be confirmed. Use Refresh Classes to check your membership.'),{code:'class/membership-unconfirmed'});}
    if(auth.currentUser!==user)throw Error('Your session changed. Please sign in again.');
    const member=memberships.docs.find(snapshot=>snapshot.data().userId===user.uid&&snapshot.data().classId===classId);
    if(joined?member?.data().status==='active':!member)return;
    throw Object.assign(Error('The change could not be confirmed. Use Refresh Classes to check your membership.'),{code:'class/membership-unconfirmed'});
}
export async function joinStudentClass(value, confirmClass) {
    const user=auth.currentUser;
    if(!user)throw Error('Sign in to join a class.');
    const current=()=>{
        if(auth.currentUser!==user||auth.currentUser?.uid!==user.uid)throw Error('Your session changed. Please sign in again.');
    };
    const unavailable=()=>Error('That class code is unavailable. Check the code with your teacher.');
    const code=normalizeClassCode(value),invite=await getDocFromServer(doc(db,'classJoinCodes',code));
    current();
    if(!invite.exists())throw unavailable();
    const memberships=await getDocsFromServer(query(collection(db,'classMembers'),where('userId','==',user.uid)));
    current();
    const data=invite.data();
    if(memberships.docs.some(snapshot=>{const member=snapshot.data();return member.userId===user.uid&&member.status==='active'&&member.classId!==data.classId;})) {
        throw Error('You can join only one class. Leave your current class before joining another. Your learning progress will stay saved.');
    }
    if(data.status!=='active'||typeof data.classId!=='string'||!data.classId||data.classId.includes('/'))throw unavailable();
    if(data.expiresAt!=null) {
        let expires;
        try { expires=data.expiresAt.toMillis(); } catch { throw unavailable(); }
        if(!Number.isFinite(expires)||expires<=Date.now())throw unavailable();
    }
    if(confirmClass){
        const teacherName=await loadStudentClassroomTeacherName({code});
        current();
        if(!await confirmClass({classId:data.classId,className:data.className||'',teacherName:teacherName==='Teacher'?'':teacherName,code}))return {cancelled:true};
    }
    current();
    const existing=memberships.docs.find(snapshot=>snapshot.data().status==='active'&&snapshot.data().classId===data.classId);
    if(existing)return {classId:data.classId,alreadyJoined:true};
    const request=doc(db,'classJoinRequests',user.uid);
    const result=await runTransaction(db,async tx=>{
        const previous=(await tx.get(request)).data();
        const profile=(await tx.get(doc(db,'users',user.uid))).data();
        const slot=(await tx.get(doc(db,'studentClassSlots',user.uid))).data();
        const member=slot?.classId ? (await tx.get(doc(db,'classMembers',user.uid+'_'+slot.classId))).data() : null;
        current();
        if(member?.status==='active'){
            if(member.classId===data.classId)return {classId:data.classId,alreadyJoined:true};
            throw Error('You can join only one class. Leave your current class before requesting another.');
        }
        if(previous?.status==='pending'){
            if(previous.classId!==data.classId)throw Error('Cancel your pending class request before requesting another.');
            return {classId:data.classId,pending:true};
        }
        const displayName=[profile?.firstName,profile?.lastName,profile?.nameSuffix].filter(Boolean).join(' ').trim() ||
            profile?.displayName || profile?.name || 'Student account ' + user.uid.slice(-8);
        tx.set(request,{ userId:user.uid,classId:data.classId,joinCode:code,
            displayName:displayName.slice(0,120),status:'pending',requestedAt:serverTimestamp() });
        return {classId:data.classId,pending:true};
    });
    current();
    return result;
}
export function watchStudentClassRequest(user, next, failure){
    return onSnapshot(doc(db,'classJoinRequests',user.uid),{includeMetadataChanges:true},snapshot=>{
        if(!snapshot.metadata.fromCache&&!snapshot.metadata.hasPendingWrites)next(snapshot.data());
    },failure);
}
export async function cancelStudentClassRequest(){
    const user=auth.currentUser;
    if(!user)throw Error('Sign in again.');
    await deleteDoc(doc(db,'classJoinRequests',user.uid));
}
export async function leaveStudentClass(classId){
    const user=auth.currentUser;
    if(!user)throw Error('Sign in to leave a class.');
    if(typeof classId!=='string'||!classId||classId.includes('/'))throw Error('Invalid class.');
    const batch=writeBatch(db);
    batch.delete(doc(db,'classes',classId,'classmates',user.uid));
    batch.delete(doc(db,'classMembers',user.uid+'_'+classId));
    try{await batch.commit();}catch(error){await confirmMembership(user,classId,false,error);}
}
