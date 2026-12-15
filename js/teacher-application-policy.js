export const EVIDENCE_MAX_BYTES=250*1024;
const EVIDENCE_DOCUMENT_MAX_BYTES=500*1024;
const EVIDENCE_TYPES=new Map([
 ['image/jpeg',{extension:'jpg',maxBytes:EVIDENCE_MAX_BYTES}],
 ['image/png',{extension:'png',maxBytes:EVIDENCE_MAX_BYTES}],
 ['application/pdf',{extension:'pdf',maxBytes:EVIDENCE_DOCUMENT_MAX_BYTES}],
 ['application/vnd.openxmlformats-officedocument.wordprocessingml.document',{extension:'docx',maxBytes:EVIDENCE_DOCUMENT_MAX_BYTES}]
]);
export const teacherEvidenceType=mime=>EVIDENCE_TYPES.get(mime);
export const EVIDENCE_DAYS=30;
export function teacherEvidenceExpired(uploadedAt){
 const time=typeof uploadedAt?.toMillis==='function'?uploadedAt.toMillis():NaN;
 return !Number.isFinite(time)||time+EVIDENCE_DAYS*86400000<=Date.now();
}
export const TEACHER_EVIDENCE_REQUIRED='Attach proof of teaching before submitting your application.';
export function hasTeacherProof(application,{file=null,removeEvidence=false}={}){
 return Boolean(file || (!removeEvidence&&application?.evidenceRevision>0&&!teacherEvidenceExpired(application.evidenceUploadedAt)));
}
export const APPLICANT_LABELS={general_teacher:'Teacher',school_teacher:'School-affiliated teacher',licensed_teacher:'Licensed teacher',student_teacher:'Student teacher',facilitator:'Learning facilitator'};
export const TEACHER_NAME_HINT='Use letters, spaces, hyphens, and apostrophes.';
export const TEACHER_NAME_PART_LIMIT=100;
const TEACHER_SUFFIXES=new Set(['Jr.','Sr.','II','III','IV','V','VI','VII','VIII','IX','X']);
const TEACHER_NAME_PATTERN=/^\p{L}[\p{L}\p{M}]*(?:(?: +|['’‐‑-])\p{L}[\p{L}\p{M}]*)*$/u;

export function hasOnlyTeacherNameCharacters(value){
 return typeof value==='string'&&!/[^\p{L}\p{M} '’‐‑-]/u.test(value);
}

export function isTeacherName(value){
 return typeof value==='string'&&TEACHER_NAME_PATTERN.test(value.trim());
}

export function isTeacherNameSuffix(value){
 return value===''||TEACHER_SUFFIXES.has(value);
}

export function isTeacherFullName(value){
 if(typeof value!=='string')return false;
 const name=value.trim();
 if(/ {2,}/.test(name))return false;
 const split=name.lastIndexOf(' ');
 return isTeacherName(name)||(split>0&&TEACHER_SUFFIXES.has(name.slice(split+1))&&isTeacherName(name.slice(0,split)));
}

export function teacherNameParts(profile){
 const clean=part=>typeof part==='string'?part.trim().replace(/ +/g,' '):'';
 const nameSuffix=clean(profile?.nameSuffix);
 return {firstName:clean(profile?.firstName),middleName:clean(profile?.middleName),lastName:clean(profile?.lastName),nameSuffix:isTeacherNameSuffix(nameSuffix)?nameSuffix:''};
}

export function registeredTeacherName(profile){
 return Object.values(teacherNameParts(profile)).filter(Boolean).join(' ');
}

export function approvedTeacherName(application,profile){
 if(application?.status!=='approved')return 'Teacher';
 return application.nameCorrection?.name || application.legalName ||
    [profile?.firstName,profile?.middleName,profile?.lastName,profile?.nameSuffix]
        .filter(part=>typeof part==='string'&&part.trim()).map(part=>part.trim()).join(' ') || 'Teacher';
}

export function teacherNameCorrectionDetails(name,reason){
 const proposed=typeof name==='string'?name.trim():'';
 const explanation=typeof reason==='string'?reason.trim():'';
 if(!isTeacherFullName(proposed)||proposed.length>100)throw Object.assign(Error('Enter a full name of up to 100 characters. Use letters, single spaces, hyphens, or apostrophes. You can end the name with a suffix such as Jr. or III.'),{field:'name'});
 if(explanation.length<5||explanation.length>500)throw Object.assign(Error('Explain the correction in 5 to 500 characters.'),{field:'reason'});
 return {name:proposed,reason:explanation};
}

export function applicationFields(values,submit=false){
 const result={};
 for(const [key,max]of Object.entries({legalName:100,institution:150,locality:100,roleTitle:100,officialWebsite:250,workEmail:150,prcNumber:12,sponsorName:100,sponsorContact:150,statement:1500})){
  result[key]=String(values[key]||'').trim();if(result[key].length>max)throw Error(`${key} is too long.`);
 }
 if(result.legalName&&!isTeacherFullName(result.legalName))throw Error('Full name: '+TEACHER_NAME_HINT+' You can include a suffix such as Jr. or III.');
 result.applicantType=values.applicantType;
 if(!APPLICANT_LABELS[result.applicantType])throw Error('Choose your application route.');
 result.prcExpiry=String(values.prcExpiry||'');
 if(result.officialWebsite&&!/^https:\/\/[^\s]+$/.test(result.officialWebsite))throw Error('Use an HTTPS institution website address.');
 if(submit){
  if(!result.legalName)throw Error('Enter your full name.');
  if(result.applicantType!=='general_teacher'&&(!result.institution||!result.roleTitle))throw Error('Complete your institution and teaching role.');
  if(!values.acknowledged)throw Error('Read and acknowledge the qualification-data notice.');
  if(result.applicantType==='licensed_teacher'){
   if(!/^\d{4,12}$/.test(result.prcNumber)||!/^\d{4}-\d{2}-\d{2}$/.test(result.prcExpiry))throw Error('Enter your PRC registration number and expiry date.');
   if(new Date(result.prcExpiry+'T23:59:59+08:00').getTime()<Date.now())throw Error('The declared PRC expiry date has passed. Update your credentials before submitting.');
  }else if(['student_teacher','facilitator'].includes(result.applicantType)&&(!result.sponsorName||!result.sponsorContact))throw Error('Provide the endorsing supervisor and their work contact.');
 }
 if(result.applicantType==='school_teacher'){result.prcNumber='';result.prcExpiry='';result.sponsorName='';result.sponsorContact='';}
 result.acknowledged=values.acknowledged===true;return result;
}
export function reviewFields(application,values){
 const decision=values.decision;if(!['approved','needs_changes','declined'].includes(decision))throw Error('Choose a review decision.');
 const simpleApproval=decision==='approved'&&application.applicantType==='general_teacher';
 const reason=simpleApproval?'Teaching proof reviewed and application approved.':String(values.reason||'').trim();if(reason.length<5||reason.length>500)throw Error('Enter a reason between 5 and 500 characters.');
 const checks={identity:values.identity===true,affiliation:values.affiliation===true,prc:values.prc===true,endorsement:values.endorsement===true};
 const affiliationReference=simpleApproval&&checks.identity&&checks.affiliation?'Teaching document checked for name and role.':String(values.affiliationReference||'').trim(),credentialReference=String(values.credentialReference||'').trim();
 if(affiliationReference.length>500||credentialReference.length>500)throw Error('Verification references must be 500 characters or fewer.');
 if(decision==='approved'){
  if(application.emailVerified!==true)throw Error('The applicant must verify their email before you can approve this application.');
  if(!checks.identity||!checks.affiliation||affiliationReference.length<5)throw Error(application.applicantType==='general_teacher'
   ?'Confirm the applicant’s identity and teaching role, and record what you checked.'
   :'Record identity and independent institution verification.');
  if(!['school_teacher','general_teacher'].includes(application.applicantType)){
   if(application.applicantType==='licensed_teacher'?!checks.prc:!checks.endorsement)throw Error('Complete the PRC or endorsement check for this route.');
   if(credentialReference.length<5)throw Error('Record the PRC result or supervisor endorsement reference.');
  }
 }
 return{decision,reason,checks,affiliationReference,credentialReference};
}
export function safeEvidence(file){
 const type=teacherEvidenceType(file?.type);
 if(!type||file.size<1||file.size>type.maxBytes)throw Error('Choose one PDF or Word (.docx) file up to 500 KB, or a JPG or PNG up to 250 KB.');
 return true;
}
