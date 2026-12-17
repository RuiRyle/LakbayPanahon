import {appConfirm} from './app-dialog.js';
import {auth} from './firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js';
import {loadTeacherApplication,refreshTeacherEmail,sendTeacherVerification,saveTeacherApplication,readTeacherEvidence,watchTeacherApplication} from './teacher-application-client.js?v=20261217-proof-review';
import {showTeacherEvidence,closeTeacherEvidence} from './teacher-evidence-viewer.js';
import {applicationFields,approvedTeacherName,safeEvidence,teacherEvidenceExpired,hasTeacherProof,TEACHER_EVIDENCE_REQUIRED,isTeacherFullName,registeredTeacherName} from './teacher-application-policy.js?v=20261217-proof-review';
const $=id=>document.getElementById(id),form=$('teacherApplicationForm'),accountFields=$('teacherSetupAccount');
const submitButton=form.querySelector('button[type=submit]');
const viewingApplicationRecord=new URLSearchParams(location.search).get('view')==='record';
let accountStatus=null,verifiedRevision=0,application=null,epoch=0,busy=false,editing=true,lastVerificationSent=0;
let registering=true,setupReady=false,lastEmailCheck=0;
let stopApplicationWatch,applicationRefresh;
let applicationConflict=false, confirmedSaveNeedsRefresh=false;
const checkLatestDecision=document.createElement('button');
checkLatestDecision.type='button';checkLatestDecision.className='secondary';checkLatestDecision.hidden=true;
checkLatestDecision.textContent='Check Latest Application';
$('applicationFormFeedback').append(checkLatestDecision);
const reviewState=row=>JSON.stringify([row?.status,row?.revision,row?.emailVerified,row?.decisionReason,row?.nameCorrection?.name]);
function lockApplication(){
 closeTeacherEvidence();
 clear();
 message('Teacher application access is unavailable. Check that you are signed in with the right teacher account or contact an administrator.',true);
}
function followReview(){
 if(stopApplicationWatch||registering||!auth.currentUser)return;
 const current=epoch;
 const rerender=()=>{
  if(current!==epoch||editing||registering)return;
  clearTimeout(applicationRefresh);
  applicationRefresh=setTimeout(function update(){
   if(current!==epoch||editing||registering)return;
   if(busy){applicationRefresh=setTimeout(update,300);return;}
   void task(load,'Application and access status updated.','Checking the latest decision...');
  },150);
 };
 stopApplicationWatch=watchTeacherApplication(
  value=>{if(reviewState(value)!==reviewState(application))rerender();},
  profile=>{
   if(current!==epoch)return;
   if(profile?.role!=='teacher'||!['pending','active'].includes(profile.status)){lockApplication();return;}
   if(profile.status!==accountStatus||(profile.teacherVerifiedRevision||0)!==verifiedRevision)rerender();
  },
  error=>{
   if(current!==epoch||!stopApplicationWatch)return;
   if(['permission-denied','unauthenticated'].includes(error?.code)){lockApplication();return;}
   stopApplicationWatch();
   stopApplicationWatch=null;
   clearTimeout(applicationRefresh);
   $('applicationLiveStatus').hidden=editing||dashboardReady();
  }
 );
}
function message(text,error=false){
 const feedback=$('applicationMessage');
 feedback.textContent=text;
 feedback.dataset.error=String(error);
 $('retryTeacherSetup').hidden=!error||!auth.currentUser||!$('applicationWorkspace').hidden;
 if(error&&feedback.parentElement===$('applicationFormFeedback'))feedback.focus();
}
function dashboardReady(){return application?.status==='approved'&&application.emailVerified===true&&accountStatus==='active'&&auth.currentUser?.emailVerified===true&&application.email===auth.currentUser.email&&Number.isInteger(application.revision)&&application.revision>0&&application.revision===verifiedRevision;}
function verificationPending(){
 if(registering||!auth.currentUser||!setupReady)return false;
 return auth.currentUser.emailVerified!==true||(!editing&&['submitted','approved'].includes(application?.status)&&application.emailVerified!==true);
}
function renderApplicationJourney(){
 renderSubmittedApplication();
 const state=application?.status;
 const submitted=state==='submitted';
 const phase=registering?'account':verificationPending()?'email':editing?'details':'review';
 const verified=auth.currentUser?.emailVerified===true&&(!submitted||application.emailVerified===true);
 document.body.dataset.setupPhase=phase;
 const ready=dashboardReady();
 const underReview=phase==='review'&&submitted;
 $('teacherApprovalEmailNotice').hidden=!underReview;
 $('teacherApprovalEmailAddress').textContent=underReview?(application.email||'the email address you used to apply'):'';
 $('teacherReviewStepLabel').textContent=phase==='review'
  ? ready?'Application Approved':submitted?'Awaiting Review':state==='approved'?'Awaiting Activation':'Application Review'
  : 'Submit Application';
 for(const step of document.querySelectorAll('[data-application-step]')){
  const key=step.dataset.applicationStep;
  const complete=(key==='apply'&&!registering&&setupReady)||(key==='email'&&verified)
   ||(key==='review'&&phase==='review'&&ready);
  const current=key===(phase==='account'?'apply':phase==='details'?'review':phase)&&!ready&&!complete;
  step.dataset.state=current?'current':complete?'complete':'pending';
  step.querySelector('.application-step-complete').hidden=current||!complete;
  if(current)step.setAttribute('aria-current','step');else step.removeAttribute('aria-current');
 }
 document.querySelector('.application-status-card').dataset.status=application?.status||'none';document.body.dataset.applicationState=application?.status||'none';
 document.body.dataset.setupEditing=String(editing);
 let title='Submit Your Application', description='', nextStep='';
 if(phase==='account'){
  title='Create Your Teacher Account';
  description='We will send a confirmation link to your email address.';
 }else if(phase==='email'){
  title='Confirm Your Email';
 }else if(phase==='details'){
  if(state==='needs_changes'||state==='declined'){
   title=state==='needs_changes'?'Update Your Application':'Review Your Application';
   description='Read the feedback below, then submit an updated application when you’re ready.';
  }else if(['approved','submitted'].includes(state)){
   title='Revise Your Application';
  }else if(verified){
   description='Your email is verified. To complete Step 3, attach your proof of teaching and submit your application.';
  }
 }else if(state==='submitted'){
  title='Application Submitted';
  description='An administrator will review your application. You don’t need to do anything while the review is underway.';
 }else if(state==='approved'){
  title=ready&&!viewingApplicationRecord?'Your Account Is Ready':'Application Approved';
  description=ready?(viewingApplicationRecord
   ? 'Review the details of your approved teacher application below.'
   : 'Your application has been approved. Your teacher dashboard is ready to use.') : '';
  nextStep=ready?''
   :accountStatus==='active'?'Classroom access needs an administrator’s review. Check your status again or contact your administrator.'
   :'Your dashboard will be available after an administrator activates classroom access.';
 }
 $('teacherSetupTitle').textContent=title;
 $('teacherSetupDescription').textContent=description;
 $('teacherNextStepDescription').textContent=nextStep;
}
function renderSubmittedApplication(){
 const panel=$('submittedTeacherApplication'), details=$('submittedTeacherDetails');
 details.replaceChildren();
 const state=application?.status;
 panel.hidden=registering||!['submitted','approved','needs_changes','declined'].includes(state);
 form.hidden=!registering&&!editing&&!panel.hidden;
 $('teacherSetupDetails').hidden=form.hidden;
 $('teacherEvidenceStatus').hidden=!panel.hidden;
 if(panel.hidden)return;
 const formatDate=timestamp=>timestamp?.toDate ? new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'}).format(timestamp.toDate()) : '';
 for(const [label,value] of [
  ...(state==='approved'&&application.nameCorrection?[['Approved name',approvedTeacherName(application)],['Name on submitted application',application.legalName]]:[['Full name',application.legalName]]),
  ['Email address',application.email],
  ['Institution',application.institution],['Location',application.locality],['Teaching role',application.roleTitle],
  ['Institution website',application.officialWebsite],['Work email',application.workEmail],['PRC number',application.prcNumber],
  ['PRC expiry',formatDate(application.prcExpiresAt)],['Supervisor or organization',application.sponsorName],
  ['Supervisor contact',application.sponsorContact],['Note for the reviewer',application.statement],
  ['Acknowledgement',application.acknowledged?'Confirmed':null]
 ]){
  if(!value)continue;
  const item=document.createElement('div'),term=document.createElement('dt'),definition=document.createElement('dd');
  term.textContent=label;definition.textContent=value;item.append(term,definition);details.append(item);
 }
 const available=application.evidenceRevision>0&&!teacherEvidenceExpired(application.evidenceUploadedAt);
 const fileName=$('submittedTeacherFileName');
 fileName.textContent=application.evidenceName||'';
 fileName.hidden=!application.evidenceName;
 const uploaded=formatDate(application.evidenceUploadedAt);
 const status=available?'Available to you and authorized reviewers.':application.evidenceRevision?
  'This file expired and can no longer be opened.':state!=='submitted'&&application.evidenceName?
  'The file was removed after review.':'No supporting file is available for this submission.';
 $('submittedTeacherFileStatus').textContent=(uploaded?'Uploaded '+uploaded+'. ':'')+status;
 $('viewTeacherEvidence').hidden=!available;
}

function updateSignupProgress(){
 const tracker=$('teacherSignupProgress');
 tracker.hidden=!registering;
 if(!registering)return;
 const password=$('teacherPassword').value;
 const confirmation=$('teacherConfirmPassword');
 const mismatch=confirmation.value!==''&&confirmation.value!==password;
 confirmation.setCustomValidity(mismatch?'The passwords do not match.':'');
 if(mismatch)confirmation.setAttribute('aria-invalid','true');
 else confirmation.removeAttribute('aria-invalid');
 $('teacherConfirmPasswordHelp').textContent=mismatch?'The passwords do not match.':'Enter the same password again.';
 const ready=Number(['teacherFirstName','teacherLastName'].every(id=>$(id).value.trim()))
  +Number($('teacherEmail').value.trim()&&$('teacherEmail').validity.valid
    &&(!!auth.currentUser||Array.from(password).length>=8&&confirmation.value===password)||false);
 $('teacherSignupBar').value=ready;
 $('teacherSignupBar').setAttribute('aria-valuetext',ready+' of 2 sections ready');
 $('teacherSignupCount').value=ready+' of 2 ready';
}
accountFields.addEventListener('input',updateSignupProgress);
accountFields.addEventListener('change',updateSignupProgress);

function controls(){
 renderApplicationJourney();form.setAttribute('aria-busy',String(busy));
 $('teacherSetupLogout').hidden=!auth.currentUser;
 $('teacherSetupLogin').hidden=!!auth.currentUser;
 $('teacherResumeLink').hidden=!registering||!!auth.currentUser;
 const email=auth.currentUser?.email||'';
 $('teacherSignedInAccount').hidden=registering||!email;
 $('teacherSignedInEmail').textContent=registering?'':email;
 $('teacherSubmitNote').hidden=registering;
 $('teacherSubmitNote').textContent='After you submit, an administrator will review your application.';
 form.querySelectorAll('input,select,textarea,button').forEach(el=>el.disabled=busy||!editing);
 accountFields.hidden=!registering;accountFields.disabled=!registering||busy;
 for(const id of ['teacherTeachingDetails','teacherSupportingDetails','teacherAcknowledgementRow']) $(id).hidden=registering;
 $('teacherTeachingDetails').disabled=registering||busy||!editing;
 $('teacherQualificationAcknowledged').disabled=registering||busy||!editing;
 $('teacherApplicationFormTitle').textContent=registering?'Teacher Registration':'Teacher Application';
 updateSignupProgress();
 const legalName=form.elements.legalName.value.trim();
 $('teacherApplicationName').hidden=registering||(legalName.length<=100&&isTeacherFullName(legalName));
 form.elements.legalName.disabled=busy||!editing||registering;
 form.elements.legalName.required=!registering;
 $('teacherEmail').readOnly=registering&&!!auth.currentUser;
 $('teacherPasswordField').hidden=registering&&!!auth.currentUser;
 $('teacherPassword').disabled=$('teacherConfirmPassword').disabled=busy||!registering||!!auth.currentUser;
 $('cancelTeacherEdit').hidden=!editing||(!applicationConflict&&!['submitted','approved'].includes(application?.status));
 checkLatestDecision.hidden=!applicationConflict||!editing;
 checkLatestDecision.textContent=confirmedSaveNeedsRefresh?'Reload Saved Application':'Check Latest Application';
 const canOpenDashboard=!editing&&dashboardReady();
 $('openApprovedWorkspace').hidden=!canOpenDashboard||viewingApplicationRecord;
 $('backToTeacherVerification').hidden=!canOpenDashboard||!viewingApplicationRecord;
 $('teacherApprovedLoginInstruction').hidden=viewingApplicationRecord;
 $('teacherVerifiedConfirmation').hidden=!canOpenDashboard;
 $('reloadApplication').hidden=editing||canOpenDashboard;
 const feedback=$('applicationMessage');
 const feedbackHost=editing&&setupReady&&!verificationPending()&&!$('applicationWorkspace').hidden?$('applicationFormFeedback'):$('applicationPageFeedback');
 if(feedback.parentElement!==feedbackHost){
  feedbackHost.append(feedback);
  if(feedbackHost===$('applicationFormFeedback'))feedback.after(checkLatestDecision);
 }
 submitButton.disabled=busy||!editing||!setupReady||verificationPending()||applicationConflict||form.dataset.authReady!=='true'||form.dataset.creating==='true';
 if(!busy&&form.dataset.creating!=='true')submitButton.textContent=registering?'Create Teacher Account':'Submit Application';
 $('sendTeacherVerification').disabled=busy||auth.currentUser?.emailVerified===true||Date.now()-lastVerificationSent<60000;
 $('sendTeacherVerification').textContent=lastVerificationSent?'Resend Confirmation Link':'Send Confirmation Link';
 $('teacherEmailDelivery').hidden=!lastVerificationSent;
 $('teacherEmailInstruction').textContent=lastVerificationSent
  ? 'Open the confirmation link from LakbayPanahon, then return here and select Check Email Confirmation.'
  : 'Open the confirmation link from LakbayPanahon. You can request a new link below.';
 $('refreshTeacherEmail').disabled=busy;$('reloadApplication').disabled=busy;
}
function setupErrorMessage(error){
 switch(error.code){
  case 'teacher/stale-application':return 'Your saved application changed while you were editing. Your unsaved details are still here. Check the latest application before saving.';
  case 'teacher/save-status-unavailable':return 'Your application was saved. Use Reload Saved Application to check its status.';
  case 'permission-denied':return 'We could not confirm access to your application. Sign in again, then retry.';
  case 'unauthenticated':
  case 'auth/user-token-expired':
  case 'auth/invalid-user-token':return 'Your session expired. Sign in again to continue.';
  case 'auth/network-request-failed':
  case 'unavailable':
  case 'deadline-exceeded':return 'Unable to connect. Check your internet connection and try again.';
  case 'auth/too-many-requests':
  case 'resource-exhausted':return 'Too many requests. Wait a few minutes before trying again.';
  case undefined:return error.message||'Could not complete this action.';
  default:return 'Could not complete this action. Try again or contact an administrator if it continues.';
 }
}
async function task(work,success='',progress='Loading your teacher setup...'){
 if(busy)return;
 busy=true;const generation=epoch;controls();message(progress);
 try{await work();if(generation===epoch)message(typeof success==='function'?success():success);}
 catch(error){
  if(generation!==epoch)return;
  if(error.code==='teacher/access-denied'){lockApplication();return;}
  if(error.code==='teacher/stale-application')applicationConflict=true;
  if(error.code==='teacher/email-required'){
   message(error.message,true);
   return;
  }
  message(setupErrorMessage(error),true);
 }
 finally{if(generation===epoch){busy=false;controls();}}
}
async function load({keepEdits=false,result=null}={}){const generation=epoch;result??=await loadTeacherApplication();if(generation!==epoch)return;application=result.application;accountStatus=result.profile.status;verifiedRevision=result.profile.teacherVerifiedRevision||0;applicationConflict=false;confirmedSaveNeedsRefresh=false;
 $('applicationWorkspace').hidden=false;$('teacherEmailStatus').textContent=auth.currentUser.email+(auth.currentUser.emailVerified?' — verified':' — verification needed');
 $('teacherApplicationStatus').textContent=({submitted:'Awaiting Review',needs_changes:'Changes Requested',declined:'Declined',approved:'Approved'})[application?.status]||'Not Submitted';
 $('teacherDecisionReason').textContent=application?.decisionReason||'';
 $('proofRevisionHelp').hidden=application?.status!=='needs_changes';
 if(application?.status==='approved')keepEdits=false;
 editing=keepEdits||!application||['draft','needs_changes','declined'].includes(application.status);
 if(!keepEdits){
  form.reset();updateEvidenceSelection();if(application)for(const field of form.elements){if(!field.name)continue;if(field.name!=='applicantType'&&application[field.name]!=null)field.value=application[field.name];}
  if(!form.elements.legalName.value.trim()){
   form.elements.legalName.value=registeredTeacherName(result.profile);
  }
  $('teacherQualificationAcknowledged').checked=application?.acknowledged===true;
 }
 $('teacherSetupDetails').open=editing;$('teacherSetupDetails').dataset.editing=String(editing);
 $('teacherEvidenceStatus').textContent=application?.evidenceRevision?'Supporting file attached. Only you and administrators can open it during review.':'';
 $('viewTeacherEvidence').hidden=!application?.evidenceRevision;
 if(application?.evidenceRevision&&teacherEvidenceExpired(application.evidenceUploadedAt)){
  $('viewTeacherEvidence').hidden=true;
  $('teacherEvidenceStatus').textContent='Your evidence expired. Attach a new file before submitting your application.';
  try{await readTeacherEvidence(auth.currentUser.uid,application);}catch{/* Expired evidence stays hidden if cleanup is unavailable. */}
  if(generation!==epoch)return;
 }
 controls();
 if(!stopApplicationWatch)$('applicationLiveStatus').hidden=true;
 followReview();
}
function readSubmission(){
 const values=Object.fromEntries(new FormData(form));
 values.acknowledged=$('teacherQualificationAcknowledged').checked;
 for(const field of ['workEmail','officialWebsite','locality']) values[field]=application?.[field]||'';
 const options={submit:true,file:$('teacherEvidenceFile').files[0]||null,expectedRevision:application?.revision||0,expectedStatus:application?.status||null,expectedReviewId:application?.reviewId||null};
 return {values,options};
}
function validateSubmission({values,options}){
 try{
  applicationFields(values,true);
  if(options.file)checkSelectedProof(options.file);
  if(!hasTeacherProof(application,options)){
   $('applicationFileName').dataset.error='true';
   $('applicationFileName').textContent=TEACHER_EVIDENCE_REQUIRED;
   message(TEACHER_EVIDENCE_REQUIRED,true);
   $('teacherEvidenceFile').focus();
   return false;
  }
  return true;
 }catch(error){
  message(error.message,true);
  return false;
 }
}
function checkSelectedProof(file){
 const extension=file.name.split('.').pop().toLowerCase();
 const mime={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}[extension];
 if(!file.name.includes('.')||!mime||mime!==file.type){
  throw Error('Choose a PDF, DOCX, JPG or PNG file.');
 }
 if(!file.size)throw Error('This file is empty. Choose a different file.');
 const limit=file.type.startsWith('image/')?250:500;
 if(file.size>limit*1024)throw Error('This file is too large. Choose a file of '+limit+' KB or less.');
 safeEvidence(file);
}
function updateEvidenceSelection(){
 const input=$('teacherEvidenceFile'),file=input.files[0];
 let error='';
 if(file)try{checkSelectedProof(file);}catch(problem){error=problem.message;}
 input.setCustomValidity(error);
 if(error)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
 const status=$('applicationFileName');
 status.dataset.error=String(!!error);
 status.textContent=error||(file?'✓ '+file.name+' · '+Math.ceil(file.size/1024)+' KB':'');
 const retained=hasTeacherProof(application);
 $('teacherUploadTitle').textContent=error?'Check your file':file?'File selected':retained?'Saved document':'Attach your file';
 $('teacherProofTip').hidden=!retained;
 $('teacherProofTip').textContent=retained?'Your saved file will be kept unless you upload a replacement.':'';
 $('proofPickerText').textContent=file?'Choose another file':retained?'Replace file':'Choose file';
 $('teacherProofUpload').dataset.selection=error?'error':file?'ready':'empty';
 $('clearTeacherEvidenceFile').hidden=!file;
}
async function sendVerificationLink(){
 const generation=epoch;
 await sendTeacherVerification();
 if(generation!==epoch)return;
 lastVerificationSent=Date.now();setTimeout(controls,60000);
}
function submitApplication({values,options}){
 const generation=epoch;
 let emailFailed=false;
 return task(async()=>{
  const result=await saveTeacherApplication(values,options);
  if(generation!==epoch)return;
  stopApplicationWatch?.();
  stopApplicationWatch=null;
  clearTimeout(applicationRefresh);
  try{
   await load({result});
  }catch{
   if(generation!==epoch)return;
   applicationConflict=true;
   confirmedSaveNeedsRefresh=true;
   throw Object.assign(Error('Your application was saved. Check the latest application to reload its status.'),{code:'teacher/save-status-unavailable'});
  }
  if(generation===epoch&&verificationPending()&&auth.currentUser.emailVerified!==true&&!lastVerificationSent){
   try{await sendVerificationLink();}catch{emailFailed=true;}
  }
  if(generation===epoch){
   $('teacherSetupTitle').focus({preventScroll:true});
   $('applicationStatusHeading').scrollIntoView({block:'start'});
  }
 },()=>emailFailed?'Application submitted. Select Send Confirmation Link to try sending the email again.':'','Submitting your application...');
}
form.addEventListener('submit',event=>{
 event.preventDefault();
 if(busy||!editing||applicationConflict||!setupReady||verificationPending()||form.dataset.authReady!=='true'||form.dataset.creating==='true'){
  event.stopImmediatePropagation();return;
 }
 if(registering)return;
 const submission=readSubmission();
 if(!validateSubmission(submission)){event.stopImmediatePropagation();return;}
 void submitApplication(submission);
},true);
checkLatestDecision.addEventListener('click',()=>{
 if(confirmedSaveNeedsRefresh){
  void task(async()=>{
   const generation=epoch;
   await load();
   if(generation===epoch&&verificationPending()&&auth.currentUser.emailVerified!==true&&!lastVerificationSent){
    try{await sendVerificationLink();}catch{/* The verification card offers an explicit resend. */}
   }
  },()=>verificationPending()&&!lastVerificationSent?'Your application is saved. Use Send verification link to request the email.':'Saved application reloaded.','Checking your saved application...');
  return;
 }
 const generation=epoch;
 let keepEdits=false,approved=false;
 void task(async()=>{
  const result=await loadTeacherApplication();
  if(generation!==epoch)return;
  const latest=result.application;
  if(latest?.status==='approved'){
   approved=true;
   await load({result});
   return;
  }
  const description={declined:'Your application was declined.',needs_changes:'An administrator requested changes.',submitted:'A different submission is on file.'}[latest?.status]||'Your saved application changed.';
  const reason=latest?.decisionReason?' Reviewer feedback: '+latest.decisionReason:'';
  keepEdits=await appConfirm(description+reason+' Keep the details you typed and continue editing?');
  if(generation===epoch&&keepEdits)await load({keepEdits:true,result});
 },()=>approved?'Your application was approved. No further submission is needed.':keepEdits?'Your edits are ready to submit.':'Your unsaved details are still here. Select Cancel Edits to view the saved version.','Checking your latest application...');
});
$('cancelTeacherEdit').addEventListener('click',()=>task(async()=>{
 const generation=epoch;
 await load();
 if(generation===epoch)$('teacherSetupTitle').focus();
},'Edits discarded. Your saved application is shown.','Loading your saved application...'));
$('teacherEvidenceFile').addEventListener('change',()=>{
 if($('applicationMessage').textContent===TEACHER_EVIDENCE_REQUIRED)message('');
 updateEvidenceSelection();
});
$('clearTeacherEvidenceFile').addEventListener('click',()=>{
 const input=$('teacherEvidenceFile');
 input.value='';
 updateEvidenceSelection();
 input.focus();
});
$('reloadApplication').addEventListener('click',()=>task(async()=>{
 const generation=epoch;
 if(verificationPending())await refreshTeacherEmail();
 if(generation===epoch)await load();
},'Application refreshed.','Checking review and access status...'));
$('viewTeacherEvidence').addEventListener('click',()=>task(()=>showTeacherEvidence(auth.currentUser.uid,application),'','Opening your private evidence...'));
$('refreshTeacherEmail').addEventListener('click',()=>task(async()=>{
 const verified=await refreshTeacherEmail();
 if(verified){await load();$('teacherSetupTitle').focus();return;}
 $('teacherEmailStatus').textContent=auth.currentUser.email+(verified?' — verified':' — verification needed');
},()=>auth.currentUser?.emailVerified
 ? verificationPending()?'This application uses a different email address. Update your application or contact an administrator.':''
 : 'Email is not verified yet. Open the link in your inbox and check again.','Checking your email verification...'));
$('sendTeacherVerification').addEventListener('click',()=>task(sendVerificationLink,'Verification email sent. Open the link, then return here.','Sending verification link...'));
function clear(){stopApplicationWatch?.();stopApplicationWatch=null;clearTimeout(applicationRefresh);++epoch;busy=false;application=null;applicationConflict=false;confirmedSaveNeedsRefresh=false;accountStatus=null;verifiedRevision=0;editing=false;setupReady=false;lastVerificationSent=0;lastEmailCheck=0;form.reset();updateEvidenceSelection();$('applicationWorkspace').hidden=true;$('applicationLiveStatus').hidden=true;$('teacherDecisionReason').textContent='';$('teacherEvidenceStatus').textContent='';$('teacherEmailStatus').textContent='';$('teacherApplicationStatus').textContent='';controls();}
window.addEventListener('pagehide',clear);window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
function showRegistration(user){
 registering=true;editing=true;setupReady=true;
 $('teacherEmail').value=user?.email||'';
 $('applicationWorkspace').hidden=false;
 $('teacherSetupDetails').open=true;$('teacherSetupDetails').dataset.editing='true';
 controls();
}
async function checkEmailOnReturn(){
 if(document.visibilityState==='hidden'||!verificationPending()||busy||Date.now()-lastEmailCheck<5000)return;
 const generation=epoch;
 lastEmailCheck=Date.now();busy=true;controls();
 try{
  if(await refreshTeacherEmail()&&generation===epoch){
   await load();
   if(generation===epoch&&!verificationPending()){
    message('');
    $('teacherSetupTitle').focus();
   }
  }
 }catch{
  // The explicit check remains available if the automatic refresh fails.
 }finally{if(generation===epoch){busy=false;controls();}}
}
function resumeTeacherSetup(user,sendEmail=false){
 if(user&&form.dataset.creating==='true')return;
 clear();
 if(!user){showRegistration();message('');return;}
 registering=false;editing=true;setupReady=false;
 const generation=epoch;
 task(async()=>{
  try{await load();if(generation===epoch)setupReady=true;}
  catch(error){if(error.code!=='teacher/profile-missing'||auth.currentUser!==user||generation!==epoch)throw error;showRegistration(user);}
 }).then(async()=>{
  if(generation!==epoch||auth.currentUser!==user||!setupReady)return;
  if(sendEmail&&auth.currentUser===user&&verificationPending()&&!lastVerificationSent){
   await task(sendVerificationLink,'Verification email sent. Open the link, then return here.','Sending your verification link...');
   if(auth.currentUser===user&&verificationPending())$('teacherSetupTitle').focus();
  }else await checkEmailOnReturn();
 });
}
document.addEventListener('teacher-registration-ready',controls);
document.addEventListener('teacher-account-ready',()=>resumeTeacherSetup(auth.currentUser,true));
window.addEventListener('focus',checkEmailOnReturn);
document.addEventListener('visibilitychange',checkEmailOnReturn);
$('retryTeacherSetup')?.addEventListener('click',()=>resumeTeacherSetup(auth.currentUser));
onAuthStateChanged(auth,resumeTeacherSetup);
