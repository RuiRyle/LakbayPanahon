import {appConfirm} from './app-dialog.js';
import {auth,db} from './firebase-config.js';
import {doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {reviewTeacherApplication} from './teacher-application-review.js';
import {showTeacherEvidence} from './teacher-evidence-viewer.js';
import {readTeacherEvidence} from './teacher-application-client.js';
import {teacherEvidenceExpired,APPLICANT_LABELS,approvedTeacherName,registeredTeacherName,reviewFields} from './teacher-application-policy.js?v=20261217-proof-review';
import {decideTeacherNameCorrection,loadTeacherNameCorrection} from './admin-accounts.js?v=20261214-teacher-suffix';
export function loadTeacherReviewSnapshot(uid){return getDocFromServer(doc(db,'teacherApplications',uid));}
export async function mountTeacherReview(root,profile,onReviewed,loadedSnapshot,{showNameCorrection=false}={}){
 const user=auth.currentUser,snapshot=loadedSnapshot??await loadTeacherReviewSnapshot(profile.id);
 if(auth.currentUser!==user||!root.isConnected)return;
 root.replaceChildren();
 const add=(tag,text,parent=root)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
 const focusedReview=Boolean(document.getElementById('adminApplicationStage'));
 const accountView=document.body.dataset.adminPage==='accounts'&&document.body.dataset.adminView==='accounts'&&!focusedReview;
 const heading=focusedReview||accountView?null:add('header','');
 if(heading){heading.className='qualification-review-heading';add('h3','Teacher Application',heading);add('p','Review the applicant’s information and qualifications before recording a decision.',heading);}
 const hasApplication=snapshot.exists();
 const application=hasApplication?snapshot.data():{status:'not_submitted',email:profile.email||''};
 const emailVerified=application.emailVerified===true;
 const signInEmail=profile.email||'';
 const primaryEmail=signInEmail||application.email||'';
 const matchingVerifiedEmail=Boolean(signInEmail)&&emailVerified&&application.email===signInEmail;
 if(heading&&document.body.dataset.adminView==='applications'){const cap=document.createElementNS('http://www.w3.org/2000/svg','svg');cap.setAttribute('viewBox','0 0 80 60');cap.setAttribute('aria-hidden','true');cap.classList.add('qualification-heading-cap');cap.innerHTML='<path d="M4 20 40 4 76 20 40 36Z M18 28v18q22 16 44 0V28 M73 22v29"/>';heading.append(cap);}
 root.dataset.applicationStatus=application.status;root.dataset.applicationRevision=String(application.revision||0);root.dataset.emailVerified=String(emailVerified);
 const statusNames={submitted:'Pending review',not_submitted:'Not submitted',draft:'Not submitted',needs_changes:'Revision requested',approved:'Approved',declined:'Declined'};
 const accessNames={pending:'Pending',active:'Active',inactive:'Inactive'};
 const decisionNames={approved:profile.status==='pending'?'Approve and activate':'Approve application',needs_changes:'Request changes',declined:'Decline application'};
 const identity=add('section','');identity.className='qualification-applicant-card';
 const avatar=add('span',(application.legalName||profile.firstName||'T').trim().split(/\s+/).filter(Boolean).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase(),identity);avatar.className='qualification-applicant-avatar';avatar.setAttribute('aria-hidden','true');if(!focusedReview&&document.body.dataset.adminView==='applications'){avatar.textContent='';const personIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');personIcon.setAttribute('viewBox','0 0 48 48');personIcon.setAttribute('aria-hidden','true');personIcon.innerHTML='<circle cx="24" cy="15" r="8"/><path d="M9 40v-4c0-8 7-12 15-12s15 4 15 12v4Z"/>';avatar.append(personIcon);}
 const person=add('div','',identity);person.className='qualification-applicant-identity';
 const emailLabel=matchingVerifiedEmail?'Verified sign-in email':signInEmail?'Sign-in email':application.email?'Application email':'Email';
 add('span',emailLabel,person).className='qualification-email-label';
 const emailHeading=add(focusedReview?'h1':'h4',primaryEmail||'Email unavailable',person);
 if(focusedReview){emailHeading.id='adminApplicantHeading';emailHeading.tabIndex=-1;}
 const reviewedName=application.status==='approved'?approvedTeacherName(application):application.legalName;
 const accountName=registeredTeacherName(profile);
 const nameLabel=reviewedName?(application.status==='approved'?'Approved name':'Name on application'):'Account name';
 const name=add('p',nameLabel+' · '+(reviewedName||accountName||'Name unavailable'),person);
 name.className='qualification-reviewed-name';
 if(focusedReview){
  emailHeading.textContent=reviewedName||accountName||'Name unavailable';
  name.textContent=primaryEmail||'Email unavailable';
  person.querySelector('.qualification-email-label').textContent=APPLICANT_LABELS[application.applicantType]||nameLabel;
  const badge=add('span',matchingVerifiedEmail?'Email verified':emailVerified?'Check email':'Email unverified',name);
  badge.className='review-email-state';badge.dataset.verified=String(matchingVerifiedEmail);
 }
 const type=add('p',APPLICANT_LABELS[application.applicantType]||'Applicant teacher',person);
 let submitted=hasApplication?'Submission time unavailable':'Application not submitted yet';try{if(application.updatedAt?.toDate)submitted='Application updated: '+new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'}).format(application.updatedAt.toDate())+' (PH)';}catch{}
 const updated=add('p',submitted,person);
 if(document.body.dataset.adminView==='applications'){
  const paths=['M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2','M2 8l10-5 10 5-10 5z M6 10v7q6 4 12 0v-7','M5 5h14v16H5z M8 2v6 M16 2v6 M5 10h14'];
  if(focusedReview)paths[0]='M3 5h18v14H3z M3 6l9 7 9-7';
  [name,type,updated].forEach((row,index)=>{const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.innerHTML='<path d="'+paths[index]+'"/>';row.prepend(icon);});
 }
 if(signInEmail&&application.email&&application.email!==signInEmail){
  add('p','Application email · '+application.email,person);
  add('p','The application email differs from the sign-in email.',person).className='teacher-note';
 }
 if(focusedReview){
  const meta=add('div','',person);meta.className='review-person-meta';meta.append(updated);type.remove();
  const words=(reviewedName||accountName||'T').trim().split(/\s+/);
  avatar.textContent=[words[0],words.length>1?words.at(-1):''].map(word=>Array.from(word)[0]).join('').toUpperCase();
 }
 const workflow=add('section','');workflow.className='qualification-approval-flow';workflow.setAttribute('aria-label','Approval and classroom access');
 add('h4','Review progress',workflow).className='qualification-outcome-title';
 const stages=add('dl','',workflow);stages.className='qualification-approval-stages';
 const stage=(label,value,className)=>{
  const item=add('div','',stages);
  add('dt',label,item);
  const status=add('dd',value,item);status.className=className;
  return status;
 };
 const verified=application.status==='approved'&&emailVerified&&Number.isInteger(application.revision)&&application.revision>0&&application.revision===profile.teacherVerifiedRevision;
 const qualificationStage=stage('Application',application.status==='submitted'&&!emailVerified?'Waiting for email verification':statusNames[application.status]||'Status unavailable','qualification-review-badge');
 const accessLabel=profile.status==='active'&&!verified?'Check current access':profile.status==='pending'?(verified?'Ready to activate':'Waiting for approval'):accessNames[profile.status]||'Status unavailable';
 const accessStage=stage('Classroom access',accessLabel,'qualification-access-stage');
 const showAccess=(label,state)=>{accessStage.textContent=label;workflow.dataset.accessOutcome=state;};
 showAccess(accessLabel,profile.status==='active'&&verified?'active':profile.status==='pending'&&verified?'attention':'pending');
 const next=add('div','',workflow);next.className='qualification-approval-next';
 const nextStep=add('p','',next);nextStep.className='qualification-next-step';
 if(application.status==='submitted')nextStep.textContent=emailVerified
  ? (profile.status==='pending'?'Approval gives this teacher classroom access.':'Review the details and record your decision below.')
  : 'You can review the details now. Refresh after the teacher verifies their email to unlock approval.';
 else if(application.status==='needs_changes')nextStep.textContent='Wait for the teacher to revise and resubmit before reviewing again.';
 else if(application.status==='declined')nextStep.textContent='The teacher may submit a revised application for another review.';
 else if(application.status==='approved'){
  if(!verified)nextStep.textContent='The approval or email verification needs a recheck. Review account history before changing access.';
  else if(profile.status==='active')nextStep.textContent='Qualifications approved. Classroom access is active.';
  else if(profile.status==='inactive')nextStep.textContent='Review account history before considering reactivation.';
  else if(profile.status==='pending')nextStep.textContent='The application is approved. Activate classroom access to let this teacher use the dashboard.';
  else nextStep.textContent='Check the current account status before changing access.';
 }else nextStep.textContent='Wait for the teacher to submit their qualifications.';
 if(focusedReview){
  const banner=add('div','');banner.className='review-profile';banner.append(identity,workflow);
 }
 const layout=add('div','');layout.className='qualification-information-grid';const main=add('div','',layout);main.className='qualification-information-main';const side=add('aside','',layout);side.className='qualification-information-side';side.setAttribute('aria-label','Application summary and history');
 if(verified&&showNameCorrection){
  const request=await loadTeacherNameCorrection(profile.id).catch(()=>undefined);
  if(auth.currentUser!==user||!root.isConnected)return;
  if(application.nameCorrection&&application.legalName)add('p','Name on original application · '+application.legalName,person);
  if(request?.status==='pending'){
   const panel=add('section','');panel.className='qualification-name-correction';root.before(panel);
   add('h3','Name correction request',panel);
   add('p','Current approved name · '+approvedTeacherName(application,profile),panel);
   add('p','Requested name · '+request.name,panel);
   add('p',request.reason,panel).className='teacher-note';
   const actions=add('div','',panel);actions.className='teacher-actions';
   const feedback=add('p','',panel);feedback.setAttribute('role','status');feedback.className='teacher-note';
   const refresh=add('button','Refresh name correction',actions);
   refresh.type='button';refresh.className='secondary';refresh.hidden=true;
   refresh.addEventListener('click',async()=>{
    refresh.disabled=true;
    try{await onReviewed({refreshOnly:true});}
    catch{if(root.isConnected)feedback.textContent='The review could not refresh. Please try again.';}
    finally{if(root.isConnected)refresh.disabled=false;}
   });
   const controls=['approved','declined'].map(decision=>{
    const control=add('button',decision==='approved'?'Approve name correction':'Decline request',actions);
    control.type='button';
    if(decision==='declined')control.className='secondary';
    control.addEventListener('click',async()=>{
     controls.forEach(button=>button.disabled=true);
     let saved=false,refreshNeeded=false;
     try{
      const prompt=decision==='approved'?'Use '+request.name+' as the approved name for '+primaryEmail+'?':'Decline the requested name correction for '+primaryEmail+'?';
      if(!await appConfirm(prompt,{title:'Confirm name correction decision'})||auth.currentUser!==user||!root.isConnected)return;
      feedback.textContent='Saving the name correction decision...';
      await decideTeacherNameCorrection(profile.id,request.requestedAt?.toMillis?.(),decision);
      saved=true;
      if(root.isConnected)feedback.textContent=decision==='approved'?'Name correction approved.':'Name correction declined.';
      await onReviewed({nameCorrection:true,decision});
     }catch(error){
      refreshNeeded=saved||['admin/stale-name-correction','admin/decision-unknown'].includes(error.code);
      refresh.hidden=!refreshNeeded;
      if(root.isConnected)feedback.textContent=saved?'Decision saved. Refresh the review to see the result.':error.message;
     }finally{
      if(!saved&&!refreshNeeded)controls.forEach(button=>button.disabled=false);
     }
    });
    return control;
   });
  }else if(request===undefined){
   const warning=add('p','Name correction requests could not be loaded. Reopen this account to try again.');
   warning.className='teacher-note';root.before(warning);
  }
 }
 const general=application.applicantType==='general_teacher';
 const factsPanel=add('section','',main);factsPanel.className='qualification-facts-panel';add('h4',focusedReview?'Application details':'Qualification details',factsPanel);
 const details=add('dl','',factsPanel);details.className='qualification-facts';
 for(const [label,key]of [['Institution','institution'],['Location','locality'],['Teaching role','roleTitle'],['Institution website (applicant supplied)','officialWebsite'],['Work email (applicant supplied)','workEmail'],['PRC registration number','prcNumber'],['Endorsing supervisor','sponsorName'],['Supervisor contact (applicant supplied)','sponsorContact'],[general?'Note for the reviewer':'Teaching statement','statement']])if(application[key]){const item=add('div','',details);if(focusedReview&&key==='statement')item.className='review-statement';add('dt',label,item);add('dd',application[key],item);}
 if(focusedReview){
  for(const [label,value] of [['Registered name',accountName],['Submission',application.revision===1?'First submission':application.revision?'Submission '+application.revision:'']]){
   if(!value)continue;
   const item=add('div','',details);add('dt',label,item);add('dd',value,item);details.prepend(item);
  }
 }
 if(accountView){
  // Use the account banner for identity and keep application-specific data here.
  const rows=[[nameLabel,reviewedName||accountName],['Applicant type',type.textContent],
   [emailLabel,primaryEmail],['Last updated',application.updatedAt?.toDate?updated.textContent.replace(/^Application updated: /,''):''],
   ['Submission',application.revision?'#'+application.revision:'']];
  for(const [label,value] of rows.reverse()){
   if(!value)continue;
   const row=add('div','',details);add('dt',label,row);add('dd',value,row);details.prepend(row);
  }
  factsPanel.querySelector('h4').textContent='Applicant information';
  name.remove();type.remove();updated.remove();emailHeading.remove();person.querySelector('.qualification-email-label').remove();
  while(person.firstChild)factsPanel.append(person.firstChild);
  identity.remove();
  workflow.querySelector('h4').textContent='Application status';
  side.setAttribute('aria-label','Application status and proof');
  side.prepend(workflow);
  if(application.status==='submitted'&&emailVerified)nextStep.textContent='Open the teacher application to review the submission and record a decision.';
  if(verified&&profile.status==='active')nextStep.remove();
 }
 if(!details.childElementCount&&general)add('p','No note from the applicant.',factsPanel);
 if(!details.childElementCount&&!general){for(const label of ['Institution','Location','Teaching role','Teaching statement']){const item=add('div','',details);add('dt',label,item);add('dd','Not provided',item);}}
 const summary=add('section','',side);summary.className='qualification-summary-panel';add('h4','Application summary',summary);
 for(const [label,available]of [['Applicant details',!!application.legalName],...(general?[]:[['Institution',!!application.institution]]),[general?'Optional note':'Teaching statement',!!application.statement],['Verified email',application.emailVerified===true],['Supporting evidence',!!application.evidenceRevision]]){const row=add('p','',summary);row.className='qualification-summary-item';row.dataset.available=String(available);const mark=add('span',available?'\u2713':'\u2014',row);mark.setAttribute('aria-hidden','true');add('span',label+': '+(available?'Provided':'Not recorded'),row);}
 add('p','Provided data is not proof of verification.',summary).className='teacher-note';
 if(accountView)summary.remove();
 const documents=add('section','',accountView?side:main);documents.className='qualification-documents-panel';add('h4','Proof of teaching',documents);
 const reviewed=['approved','declined','needs_changes'].includes(application.status);
 const expired=!!application.evidenceRevision && teacherEvidenceExpired(application.evidenceUploadedAt);
 const available=!!application.evidenceRevision&&!expired;
 const approvalBlocked=!emailVerified||(general&&!available);
 if(hasApplication){
  const proof=add('div','',documents);proof.className='review-proof';
  proof.dataset.state=available?'available':reviewed?'reviewed':'missing';
  add('span',available?'Private file':reviewed?'Review closed':expired?'Expired':'No file',proof);
  add('strong',available?'Submitted document':reviewed?'Document removed':'Document unavailable',proof);
 }
 if(document.body.dataset.adminView==='applications'){
  const iconHeadings=[[factsPanel,'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7'],[summary,'M8 5H5v16h14V5h-3 M8 3h8v5H8z M8 12h8 M8 16h6'],[documents,'M8 13l7-7a4 4 0 0 1 6 6L10 22a6 6 0 0 1-8-8L13 3']];
  for(const [panel,path]of iconHeadings){const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.classList.add('qualification-section-icon');icon.innerHTML='<path d="'+path+'"/>';panel.querySelector('h4').prepend(icon);}
 }
 if(application.prcExpiresAt?.toDate)add('p','Declared PRC expiry: '+application.prcExpiresAt.toDate().toLocaleDateString('en-PH',{timeZone:'Asia/Manila'}),focusedReview?factsPanel:root);
 if(application.decisionReason)add('p','Last reason sent to the applicant: '+application.decisionReason,focusedReview?workflow:root).className='qualification-previous-reason';
 const notice=add('p','',next);notice.className='qualification-notice';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
 if(application.evidenceRevision){
  if(expired){
   let removed=false;
   try{await readTeacherEvidence(profile.id,application);removed=true;}catch{}
   if(!root.isConnected||auth.currentUser!==user)return;
   if(focusedReview)add('p','Document expired. Request a recent copy if needed.',documents).className='teacher-note';
   notice.textContent=removed?'Expired evidence was removed. Request updated evidence if needed.':'This evidence has expired. Request updated evidence if needed.';
  }
  else{const documentRow=add('div','',documents);documentRow.className='qualification-document-row';const filename=add('p',application.evidenceName||'Private evidence attachment',documentRow);filename.className='qualification-document-name';if(focusedReview){
   const fileIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');
   fileIcon.setAttribute('viewBox','0 0 40 48');
   fileIcon.setAttribute('aria-hidden','true');
   fileIcon.innerHTML='<path d="M5 2h19l11 11v29a4 4 0 0 1-4 4H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z" fill="#ffdf96"/><path d="M24 2v11h11" fill="#cf9945"/><path d="M10 21h17m-17 6h17m-17 6h10" stroke="#785325" stroke-width="2.6" stroke-linecap="round"/>';
   documentRow.prepend(fileIcon);
   const upload=application.evidenceUploadedAt?.toDate?.();
   const format=application.evidenceName?.match(/\.(pdf|docx|jpe?g|png)$/i)?.[1].toUpperCase();
   add('small',[format,upload?'Uploaded '+upload.toLocaleDateString('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'}):'Private attachment'].filter(Boolean).join(' · '),documentRow);
  }
  const view=add('button',focusedReview?'View document':'View Private Evidence',documentRow);view.type='button';view.addEventListener('click',async()=>{view.disabled=true;
  const caption=view.textContent;
  view.textContent='Opening…';
  const error=documentRow.querySelector('[role=alert]')||add('p','',documentRow);
  error.setAttribute('role','alert');error.textContent='';
  try{await showTeacherEvidence(profile.id,application);}catch(e){if(root.isConnected)error.textContent=e.message;}finally{view.textContent=caption;view.disabled=false;}});}
 }
 else add('p',reviewed?'File access ended when this review closed.':'No proof is available to review.',documents).className='teacher-note';
 if(!hasApplication){if(!focusedReview)add('p','The teacher must complete and submit Teacher Application after signing in. Qualification approval is unavailable until a submission is received.').className='qualification-submission-guidance';return;}
 const evidenceHelp=focusedReview?documents:root;
 if(available&&general){
  const guide=add('div','',focusedReview?factsPanel:documents);guide.className='review-proof-guide';
  add('strong','What to check',guide);
  const list=add('ul','',guide);
  add('li',application.legalName?'Match the name on the document to '+application.legalName+'.':'Confirm the applicant’s full name.',list);
  add('li','Confirm a teaching role or qualification. Independent educators can provide an instructor profile, course listing or workshop program.',list);
 }
 if(available&&application.applicantType==='licensed_teacher'){const link=add('a','Verify a Philippine PRC ID ↗',evidenceHelp);link.href='https://verification.prc.gov.ph/Verification';link.target='_blank';link.rel='noopener noreferrer';link.className='qualification-source-link';}
 if(!general&&(!accountView||application.status==='submitted'))add('p','Use an independently obtained institutional contact. A school email, an uploaded ID or a PRC record alone does not prove the applicant owns those credentials. Do not record unnecessary sensitive information.',evidenceHelp).className='teacher-note';
 if(application.status!=='submitted')return;
 if(application.applicantType==='school_teacher')add('p','For school affiliation, verify identity and current institutional affiliation. This review does not establish professional licensure.',evidenceHelp).className='teacher-note';
 const decisionHeading=focusedReview?add('h2','Review decision'):null;
 if(decisionHeading){
  decisionHeading.className='qualification-decision-heading';
  add('span','Choose an option to review before confirming.',decisionHeading);
 }
 const form=add('form','');form.className='qualification-review-form';
 form.innerHTML='<label>Decision<select name="decision"><option value="needs_changes">Request more information</option><option value="approved">Approve & Activate</option><option value="declined">Decline application</option></select></label><label class="application-check"><input type="checkbox" name="identity">I checked that the applicant owns the claimed identity.</label><label class="application-check"><input type="checkbox" name="affiliation">I independently confirmed the current institutional affiliation.</label><label class="application-check"><input type="checkbox" name="prc">Licensed route: I checked the PRC record and current credential details.</label><label class="application-check"><input type="checkbox" name="endorsement">Student-teacher/facilitator route: I confirmed the supervisor/organization endorsement.</label><label>Institution verification reference (admin only)<textarea name="affiliationReference" maxlength="500" placeholder="Record the independent contact method and result."></textarea></label><label>PRC or endorsement reference (only for those routes)<textarea name="credentialReference" maxlength="500" placeholder="Record the checked source/result, without unnecessary personal details."></textarea></label><label>Reason / next steps shown to the applicant<textarea name="reason" required minlength="5" maxlength="500"></textarea></label><button type="submit">Review &amp; confirm decision</button>';
 form.elements.decision.querySelector('option[value="approved"]').disabled=approvalBlocked;
 if(general){
  form.elements.identity.closest('label').lastChild.textContent='The name on the proof matches the applicant’s name.';
  form.elements.affiliation.closest('label').lastChild.textContent='The proof confirms a teaching role or qualification.';
  form.elements.affiliationReference.closest('label').hidden=true;
 }
 if(general||application.applicantType==='school_teacher')for(const name of ['prc','endorsement','credentialReference'])form.elements[name].closest('label').hidden=true;
 if(application.applicantType==='licensed_teacher')form.elements.endorsement.closest('label').hidden=true;
 if(['student_teacher','facilitator'].includes(application.applicantType))form.elements.prc.closest('label').hidden=true;
 const group=(title,names)=>{const section=document.createElement('fieldset');section.className='qualification-step';add('legend',title,section);for(const name of names)section.append(form.elements[name].closest('label'));form.insertBefore(section,form.querySelector('button[type=submit]'));return section;};
 const verificationGroup=group('1. Verify the application',['identity','affiliation','prc','endorsement','affiliationReference','credentialReference']);
 const decisionGroup=group('2. Record your decision',['decision','reason']);
 if(focusedReview)form.elements.decision.closest('label').hidden=true;
 const optionalChecks=focusedReview?document.createElement('details'):null;
 if(optionalChecks){optionalChecks.className='qualification-optional-checks';add('summary','Add verification notes',optionalChecks);}
 const guidance=add('p','The teacher can read this reason.',decisionGroup);guidance.className='teacher-note';
 const decisionEffect=add('p','',decisionGroup);decisionEffect.className='qualification-decision-effect';decisionEffect.id='qualificationDecisionEffect';
 form.elements.reason.closest('label').before(decisionEffect);
 form.elements.reason.setAttribute('aria-describedby',decisionEffect.id);
 const choices=add('div','',decisionGroup);choices.className='qualification-decision-choices';
 let saving=false,saved=false,stale=false,uncertain=null,confirmedValues=null;
 const feedback=add('p','');feedback.className='qualification-form-feedback';feedback.setAttribute('role','status');feedback.tabIndex=-1;
 const reloadReview=add('button','Reload application');reloadReview.type='button';reloadReview.hidden=true;reloadReview.className='secondary';
 form.querySelector('button[type=submit]').before(feedback,reloadReview);
 const approvalEffect=profile.status==='inactive'?'Save the approval. Classroom access stays suspended.'
  :'Save the approval and give the teacher classroom access.';
 const accessEffect=profile.status==='active'?' The account will move to pending and classroom access will pause.':'';
 const effects={approved:approvalEffect,needs_changes:'Send your reason so the teacher can revise and resubmit.'+accessEffect,declined:'Send your reason and mark the application declined.'+accessEffect};
 const syncDecision=()=>{
  const value=form.elements.decision.value;
  if(focusedReview){
   const area=form.querySelector('.qualification-verification-details');
   area.hidden=!value;
   area.open=Boolean(value);
   form.dataset.choice=value;
   form.elements.reason.required=Boolean(value);
   for(const button of choices.children)button.setAttribute('aria-pressed',String(button.dataset.decision===value));
   if(!value)return;
  }
  decisionEffect.textContent=effects[value];
  if(general&&value==='needs_changes')decisionEffect.textContent+=' One clear document is enough. If a second is necessary, ask the teacher to combine both in one PDF up to 500 KB.';
  if(focusedReview){
   form.elements.reason.placeholder=value==='needs_changes'?'Explain what is missing and what the teacher should submit.':value==='declined'?'Explain why this application cannot be approved.':'Summarize what you verified.';
   form.querySelector('button[type=submit]').textContent=value==='approved'?'Review approval':value==='declined'?'Review decline':'Review change request';
  }
  for(const button of choices.children)button.setAttribute('aria-pressed',String(button.dataset.decision===value));
  const summary=form.querySelector('.qualification-verification-details > summary');
  const approving=value==='approved';
  const simpleApproval=general&&approving;
  form.elements.reason.closest('label').hidden=simpleApproval;
  form.elements.reason.required=!simpleApproval;
  guidance.hidden=simpleApproval;
  if(summary)summary.textContent=approving?'Verification checks':'Message to the applicant';
  if(optionalChecks){
   if(approving){decisionGroup.before(verificationGroup);optionalChecks.remove();}
   else{decisionGroup.after(optionalChecks);optionalChecks.append(verificationGroup);}
   verificationGroup.querySelector('legend').textContent=approving?'1. Verify the application':'Verification checks';
   decisionGroup.querySelector('legend').textContent=approving?'2. Record your decision':'Explain your decision';
  }
 };
 for(const [value,label]of Object.entries(decisionNames)){
  const choice=add('button',label,choices);choice.type='button';choice.dataset.decision=value;
  if(focusedReview){
   const hints={approved:profile.status==='inactive'?'Access stays suspended':profile.status==='pending'?'Give classroom access':'Confirm qualifications',needs_changes:'Ask for a revised submission',declined:'Give a reason for declining'};
   const hint=value==='approved'&&approvalBlocked?(!emailVerified?'Waiting for email verification':'Request a new document'):hints[value];
   choice.replaceChildren();
   const symbols={approved:'M5 12l4 4L19 6',needs_changes:'M4 20l5-1L20 8l-4-4L5 15z M13 7l4 4',declined:'M6 6l12 12M6 18L18 6'};
   const symbol=document.createElementNS('http://www.w3.org/2000/svg','svg');
   symbol.setAttribute('viewBox','0 0 24 24');symbol.setAttribute('aria-hidden','true');
   symbol.innerHTML='<path d="'+symbols[value]+'"/>';choice.append(symbol);
   add('strong',label,choice);add('span',hint,choice);
  }
  choice.disabled=value==='approved'&&approvalBlocked;
  choice.addEventListener('click',()=>{
   form.elements.decision.value=value;
   if(!stale)feedback.textContent='';
   syncDecision();
   const verification=form.querySelector('.qualification-verification-details');
   if(verification)verification.open=true;
   (value==='approved'?form.elements.identity:form.elements.reason).focus({preventScroll:document.body.dataset.adminView!=='applications'});
  });
 }
 if(document.body.dataset.adminView==='applications'){
  if(focusedReview){
   form.elements.decision.selectedIndex=-1;
   const reason=form.elements.reason;
   reason.closest('label').firstChild.textContent='Message to the teacher';
   const length=add('span','',guidance);length.className='review-length';
   const count=()=>{length.textContent=reason.value.length+' / 500';};
   reason.addEventListener('input',count);count();
   reason.setAttribute('aria-describedby','qualificationDecisionEffect reviewMessageGuide');
   guidance.id='reviewMessageGuide';
   guidance.firstChild.textContent='The teacher will see this message.';
   for(const button of choices.children)button.setAttribute('aria-controls','reviewDecisionFields');
  }
  choices.setAttribute('role','group');choices.setAttribute('aria-label','Choose a decision');
  form.prepend(choices);root.insertBefore(form,(decisionHeading||layout).nextSibling);
  const verification=document.createElement('details');verification.className='qualification-verification-details';verification.id='reviewDecisionFields';const summary=document.createElement('summary');summary.textContent='Verification checks & decision reason';verification.append(summary);
  for(const child of [...form.children])if(child!==choices)verification.append(child);form.append(verification);
  form.addEventListener('invalid',()=>{verification.open=true;},true);

 }
 syncDecision();
 form.elements.decision.addEventListener('change',syncDecision);
 form.addEventListener('input',()=>{if(!stale)feedback.textContent='';});
 const recovery=add('button','Check saved decision',next);recovery.type='button';recovery.hidden=true;recovery.className='secondary qualification-recovery-action';
 const active=()=>auth.currentUser===user&&root.isConnected;
 const lock=()=>{
  form.dataset.decisionState=saving?'saving':uncertain?'unconfirmed':saved?'saved':'editing';
  const locked=saving||saved||!!uncertain;
  form.dataset.decisionLocked=String(locked);
  form.querySelectorAll('input,select,textarea,button').forEach(e=>e.disabled=locked||(approvalBlocked&&e.dataset.decision==='approved')||(stale&&e.type==='submit'));
 };
 reloadReview.addEventListener('click',async()=>{
  if(saving||!active())return;
  saving=true;lock();
  try{await onReviewed({refreshOnly:true,userId:profile.id});}
  catch{if(active())feedback.textContent='Could not reload the application. Try again when connected.';}
  finally{saving=false;if(active())lock();}
 });
 let savedMailStatus;
 const refreshSaved=async(mailStatus=savedMailStatus)=>{
  if(!active())return;
  savedMailStatus=mailStatus;
  saved=true;uncertain=null;recovery.textContent='Refresh saved review';notice.textContent='Qualification decision saved with its audit record.';
  qualificationStage.textContent=statusNames[confirmedValues.decision];
  const activationComplete=confirmedValues.decision==='approved'&&profile.status!=='inactive';
  if(activationComplete)showAccess(accessNames.active,'active');
  else {const status=profile.status==='inactive'?'inactive':'pending';showAccess(accessNames[status],status);}
  nextStep.textContent=activationComplete
    ? 'Qualifications approved. Classroom access is active.' + (mailStatus==='sent'?' Approval email sent.':' Approval email could not be confirmed.')
    : confirmedValues.decision==='approved'?'Application approved. Classroom access stays suspended.':'Refresh the review for the latest decision and next action.';
  try{await onReviewed({decision:form.elements.decision.value,userId:profile.id,activationComplete});}catch{if(active()){notice.textContent='Qualification decision saved with its audit record, but the view could not refresh. Refresh the saved review before another decision.';recovery.hidden=false;}}
 };
 recovery.addEventListener('click',async()=>{
  if(saving||!active())return;saving=true;recovery.disabled=true;lock();
  try{
   const confirmed=saved||(uncertain&&await uncertain.checkDecision());
   if(!active())return;
   if(confirmed)await refreshSaved(await uncertain?.notifyApproval?.());
   else notice.textContent='The decision is still unconfirmed. Check again when connected; do not submit another review.';
  }
  catch(error){if(active())notice.textContent=error.message;}
  finally{saving=false;if(active()){recovery.disabled=false;lock();}}
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(saving||saved||uncertain||stale||!form.elements.decision.value)return;
  const values=Object.fromEntries(new FormData(form));for(const key of ['identity','affiliation','prc','endorsement'])values[key]=form.elements[key].checked;
  try{values.reason=reviewFields(application,values).reason;}catch(error){feedback.textContent=error.message;feedback.focus();return;}
  feedback.textContent='';
  const submitter=event.submitter;
  const identity=primaryEmail||reviewedName||profile.id;
  const nameContext=primaryEmail&&reviewedName?'\nName on application: '+reviewedName:'';
  saving=true;lock();let confirmed=false;try{confirmed=await appConfirm(`${decisionNames[values.decision]} for ${identity}?${nameContext}\n\n${effects[values.decision]}\n\nReason the teacher will see: ${String(values.reason||'').trim()}`,{title:'Confirm teacher review'});}catch(error){if(active())notice.textContent=error.message;}
  if(!confirmed||!active()){
   saving=false;
   if(active()){
    lock();
    if(form.contains(submitter))submitter.focus();
   }
   return;
  }
  confirmedValues=values;saving=true;lock();notice.textContent='Saving qualification decision...';
  try{const mailStatus=await reviewTeacherApplication(profile.id,application.revision,profile.updatedAt?.toMillis?.()||profile.createdAt?.toMillis?.()||0,values);if(active())await refreshSaved(mailStatus);}
  catch(error){if(active()){if(error.code==='admin/decision-unknown'){uncertain=error;notice.textContent=error.message;qualificationStage.textContent='Decision unconfirmed';recovery.hidden=false;recovery.focus();}else{stale=error.code==='admin/stale-review';reloadReview.hidden=!stale;feedback.textContent=error.message;feedback.focus();}}}
  finally{saving=false;if(active())lock();}
 });
}
