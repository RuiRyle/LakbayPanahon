const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({Date});vm.runInContext(fs.readFileSync(require.resolve('../js/teacher-application-policy.js'),'utf8').replace(/export /g,''),context);
const fields={legalName:'Ana Teacher',institution:'Example School',locality:'Cebu',roleTitle:'Grade 5 teacher',statement:'I support history learners.',applicantType:'licensed_teacher',prcNumber:'1234567',prcExpiry:'2030-01-01',acknowledged:true};
test('teacher names preserve accents, apostrophes, hyphens, and optional middle names',()=>{
 for(const legalName of ['María Anne-Marie D’Angelo',"Ana D'Angelo",'Jose\u0301 de la Cruz','李 小龍']){
  assert.equal(context.applicationFields({...fields,legalName},true).legalName,legalName);
 }
 for(const legalName of ['Ana2 Cruz','🎓 Cruz','Ana@Cruz','Ana--Cruz','-Ana','Ana\nCruz']){
  assert.throws(()=>context.applicationFields({...fields,legalName},true),/Use letters/);
 }
 assert.equal(context.registeredTeacherName({firstName:' María ',middleName:'Niño',lastName:' Cruz '}),'María Niño Cruz');
 assert.equal(context.registeredTeacherName({firstName:'Ana',lastName:'Cruz'}),'Ana Cruz');
});
test('teacher applications and approved-name corrections retain supported suffixes',()=>{
 for(const nameSuffix of ['Jr.','Sr.','III','IV']){
  const legalName=context.registeredTeacherName({firstName:'Ana',middleName:'Reyes',lastName:'Cruz',nameSuffix});
  assert.equal(legalName,'Ana Reyes Cruz '+nameSuffix);
  assert.equal(context.applicationFields({...fields,legalName},true).legalName,legalName);
  assert.equal(context.teacherNameCorrectionDetails(legalName,'Update legal name').name,legalName);
  assert.equal(context.approvedTeacherName({status:'approved',legalName}),legalName);
 }
 assert.equal(context.registeredTeacherName({firstName:'Ana',lastName:'Cruz'}),'Ana Cruz');
 assert.equal(context.isTeacherName('Cruz Jr.'),false);
 assert.throws(()=>context.teacherNameCorrectionDetails('Ana Cruz Ph.D.','Update legal name'),/suffix/);
});
test('licensed teacher submits bounded PRC declarations',()=>{assert.equal(context.applicationFields(fields,true).prcNumber,'1234567');assert.throws(()=>context.applicationFields({...fields,prcExpiry:'2020-01-01'},true));assert.throws(()=>context.applicationFields({...fields,acknowledged:false},true));});
test('nonlicensed route requires an endorsement and keeps a distinct label',()=>{assert.throws(()=>context.applicationFields({...fields,applicantType:'facilitator'},true));assert.equal(context.applicationFields({...fields,applicantType:'student_teacher',sponsorName:'Supervisor',sponsorContact:'office@example.com'},true).applicantType,'student_teacher');});
test('drafts permit incomplete data but reject unsafe website schemes and oversized statements',()=>{assert.equal(context.applicationFields({applicantType:'licensed_teacher'},false).legalName,'');assert.throws(()=>context.applicationFields({...fields,officialWebsite:'javascript:alert(1)'},false));assert.throws(()=>context.applicationFields({...fields,statement:'x'.repeat(1501)},false));});
test('approval requires identity, affiliation and route-specific recorded checks',()=>{const a={applicantType:'licensed_teacher',emailVerified:true},v={decision:'approved',reason:'Qualifications checked.',identity:true,affiliation:true,prc:true,affiliationReference:'Official school contact.',credentialReference:'PRC record checked.'};assert.equal(context.reviewFields(a,v).decision,'approved');assert.throws(()=>context.reviewFields(a,{...v,prc:false}));assert.throws(()=>context.reviewFields(a,{...v,affiliationReference:''}));assert.throws(()=>context.reviewFields({...a,emailVerified:false},v));});
test('revision/decline reasons are required while additional evidence is sought',()=>{assert.equal(context.reviewFields({}, {decision:'needs_changes',reason:'Please update your institution details.'}).decision,'needs_changes');assert.throws(()=>context.reviewFields({}, {decision:'declined',reason:'No'}));});
test('standard approval generates its audit notes from the document confirmation',()=>{
 const result=context.reviewFields({applicantType:'general_teacher',emailVerified:true},{decision:'approved',identity:true,affiliation:true});
 assert.match(result.reason,/approved/);
 assert.match(result.affiliationReference,/name and role/);
});
test('evidence is bounded to safe image types',()=>{assert.equal(context.safeEvidence({type:'image/png',size:100}),true);assert.throws(()=>context.safeEvidence({type:'text/html',size:100}));assert.throws(()=>context.safeEvidence({type:'image/jpeg',size:256001}));});
test('evidence accepts PDF and DOCX within the document size limit', () => {
 for (const type of ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']) {
  assert.equal(context.safeEvidence({type,size:512000}),true);
  assert.throws(()=>context.safeEvidence({type,size:512001}));
 }
 assert.throws(()=>context.safeEvidence({type:'application/vnd.ms-word.document.macroEnabled.12',size:100}));
});
test('general teacher applications need a name and acknowledgement without a school or local credential', () => {
 const general={applicantType:'general_teacher',legalName:'Ana Teacher',acknowledged:true};
 const application=context.applicationFields(general,true);
 assert.equal(application.institution,'');
 assert.equal(application.roleTitle,'');
 assert.equal(application.prcNumber,'');
 assert.throws(()=>context.applicationFields({...general,acknowledged:false},true));
 const approval={decision:'approved',reason:'Teaching role verified.',identity:true,affiliation:true,affiliationReference:'Reviewed a teaching certificate.'};
 assert.equal(context.reviewFields({...application,emailVerified:true},approval).decision,'approved');
 assert.throws(()=>context.reviewFields({...application,emailVerified:false},approval));
 assert.throws(()=>context.reviewFields({...application,emailVerified:true},{...approval,affiliation:false}));
});

test('school affiliation needs three core details and no PRC or endorsement',()=>{
 const values={applicantType:'school_teacher',legalName:'Ana Teacher',institution:'Example School',roleTitle:'Grade 5 teacher',acknowledged:true};const result=context.applicationFields(values,true);assert.equal(result.locality,'');assert.equal(result.statement,'');assert.equal(result.prcNumber,'');assert.equal(result.sponsorName,'');assert.throws(()=>context.applicationFields({...values,institution:''},true));assert.throws(()=>context.applicationFields({...values,acknowledged:false},true));
});
test('school review requires identity and independent affiliation but no professional license claim',()=>{
 const a={applicantType:'school_teacher',emailVerified:true},v={decision:'approved',reason:'School affiliation verified.',identity:true,affiliation:true,affiliationReference:'School office confirmed current role.'};const result=context.reviewFields(a,v);assert.equal(result.checks.prc,false);assert.equal(result.checks.endorsement,false);assert.throws(()=>context.reviewFields(a,{...v,identity:false}));assert.throws(()=>context.reviewFields(a,{...v,affiliation:false}));assert.throws(()=>context.reviewFields(a,{...v,affiliationReference:''}));assert.throws(()=>context.reviewFields({...a,emailVerified:false},v));
});
