import {app,auth,db} from './firebase-config.js';
import {executeAdminDecision} from './admin-decision-recovery.js';
import {doc,collection,getDocFromServer,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {reviewFields,teacherEvidenceExpired} from './teacher-application-policy.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-functions.js';
import {verifyAppCheck} from './app-verification.js';
import {studentAccessConfiguration,studentAccessEndpoint} from './student-access-configuration.js';

async function notifyApproval(uid, reviewId) {
 try {
  const config=await studentAccessConfiguration();
  if (!config?.siteKey) return 'unavailable';
  await verifyAppCheck(config.siteKey);
  const result=await httpsCallable(getFunctions(app,studentAccessEndpoint),'sendTeacherApprovalNotification',{timeout:15000})({uid,reviewId});
  return result.data.status;
 } catch {
  return 'unconfirmed';
 }
}

export async function reviewTeacherApplication(uid,expectedRevision,expectedProfileVersion,values){
 const user=auth.currentUser;if(!user)throw Error('Sign in as an administrator.');
 const current=()=>{if(auth.currentUser!==user)throw Error('Your session changed.');};
 const ref=doc(db,'teacherApplications',uid),profile=doc(db,'users',uid),event=doc(collection(db,'accountModeration')),review=doc(db,'teacherApplicationReviews',event.id);
 let expectedReason;
 try { await executeAdminDecision(()=>runTransaction(db,async tx=>{
  const [actor,application,account]=await Promise.all([tx.get(doc(db,'users',user.uid)),tx.get(ref),tx.get(profile)]);current();
  if(actor.data()?.role!=='admin'||actor.data()?.status!=='active')throw Error('An active administrator account is required.');
  const a=application.data(),p=account.data();
  if(!a||a.status!=='submitted'||a.revision!==expectedRevision||p?.role!=='teacher'||(p.updatedAt?.toMillis?.()||p.createdAt?.toMillis?.()||0)!==expectedProfileVersion)throw Object.assign(Error('This application or account changed. Reload before deciding.'),{code:'admin/stale-review'});
  const result=reviewFields(a,values);
  expectedReason=result.reason;
  if(result.decision==='approved'&&a.applicantType==='general_teacher'&&!a.evidenceRevision)throw Error('Supporting evidence is missing. Request an updated submission.');
  if(result.decision==='approved'&&a.applicantType==='licensed_teacher'&&a.prcExpiresAt?.toMillis()<=Date.now())throw Error('The declared PRC expiry has passed. Request updated credentials.');
  if(result.decision==='approved'&&a.evidenceRevision){
   const snapshot=await tx.get(doc(db,'teacherEvidence',uid)).catch(error=>{
    if(String(error.code||'').split('/').pop()!=='permission-denied')throw error;
    return null;
   });current();
   const evidence=snapshot?.data();
   if(evidence?.revision!==a.evidenceRevision||teacherEvidenceExpired(evidence.uploadedAt))throw Error('Supporting evidence is missing or expired. Request an updated submission.');
  }
  const status=p.status==='inactive'?'inactive':result.decision==='approved'?'active':'pending';
  tx.update(ref,{status:result.decision,decisionReason:result.reason,reviewId:event.id,reviewedAt:serverTimestamp(),reviewedBy:user.uid,updatedAt:serverTimestamp(),evidenceRevision:0});
  tx.update(profile,{status,teacherVerifiedRevision:result.decision==='approved'?a.revision:0,teacherAccessType:result.decision==='approved'?a.applicantType:'',teacherVerificationReviewId:event.id,moderationEventId:event.id,moderatedBy:user.uid,moderatedAt:serverTimestamp(),updatedAt:serverTimestamp()});
  tx.set(event,{userId:uid,actorId:user.uid,previousStatus:p.status,status,reason:result.reason,identityVerified:result.checks.identity,createdAt:serverTimestamp()});
  tx.set(review,{...result,userId:uid,actorId:user.uid,revision:a.revision,applicantType:a.applicantType,createdAt:serverTimestamp()});
  if(a.evidenceRevision)tx.delete(doc(db,'teacherEvidence',uid));
 }),async()=>{current();const actor=await getDocFromServer(doc(db,'users',user.uid));current();if(actor.data()?.role!=='admin'||actor.data()?.status!=='active')throw Error('An active administrator account is required.');const saved=await getDocFromServer(review);current();if(saved.exists()&&saved.data().reason!==expectedReason)throw Error('Saved decision reason differs.');return saved;},{userId:uid,actorId:user.uid,revision:expectedRevision,decision:values.decision});
 } catch (error) {
  if (error.code==='admin/decision-unknown'&&values.decision==='approved') error.notifyApproval=()=>notifyApproval(uid,event.id);
  throw error;
 }
 current();
 return values.decision==='approved'?notifyApproval(uid,event.id):null;
}
