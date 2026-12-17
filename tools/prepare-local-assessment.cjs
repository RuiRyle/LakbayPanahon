// Stage current development code for loopback emulator testing; never rewrite the frozen candidate.
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const {validateCandidateArchive,relativeFiles,hash,base}=require('../functions/stage0-gcloud-plan.cjs');
function prepareLocalBackend(){
 const archive=validateCandidateArchive();
 const parent=path.join(root,'build');fs.mkdirSync(parent,{recursive:true});
 const folder=fs.mkdtempSync(path.join(parent,'local-assessment-dev-')),functions=path.join(folder,'functions');fs.mkdirSync(functions);
 const files=[];
 for(const file of [...relativeFiles,'chapter-adaptive.js','chapter-reading.js','student-access-callable.js','student-self-recovery.js','teacher-plan-callable.js','teacher-billing-sandbox.js','teacher-xendit-test.js','approved-teacher-name.js','teacher-email-sync.js','admin-student-overview.js','maintenance.js']){
  const source=path.join(file==='index.js'?path.join(base,'functions'):path.join(root,'functions'),file);
  const target=path.join(functions,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(source,target,fs.constants.COPYFILE_EXCL);
  if(file==='index.js'){
   const entry=fs.readFileSync(target,'utf8').replace('const { onCall, HttpsError }','const { onCall: firebaseOnCall, HttpsError }');
   if(!entry.includes('onCall: firebaseOnCall'))throw Error('Unexpected callable entry point');
   fs.writeFileSync(target,entry.replace('initializeApp();',`initializeApp();
const {duringService}=require('./maintenance');
const onCall=(options,handler)=>firebaseOnCall(options,duringService(getFirestore(),HttpsError,handler));`));
   fs.appendFileSync(target,`
if (process.env.FUNCTIONS_EMULATOR === 'true' && process.env.GCLOUD_PROJECT === 'demo-lakbay-local' &&
    process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    const { getAuth } = require('firebase-admin/auth');
    exports.adminStudentOverview = onCall({ region: 'asia-southeast1' },
        require('./admin-student-overview').studentOverviewHandler({db:getFirestore(),HttpsError}));
    const { teacherEmailSyncHandler } = require('./teacher-email-sync');
    exports.syncTeacherSignInEmail = onCall({ region: 'asia-southeast1' }, teacherEmailSyncHandler({
        db: getFirestore(), auth: getAuth(), HttpsError
    }));
    const { studentAccessHandler } = require('./student-access-callable');
    exports.studentClassroomAccess = onCall({ region: 'asia-southeast1' }, studentAccessHandler({
        db: getFirestore(), auth: getAuth(), timestamp: () => FieldValue.serverTimestamp()
    }));
    const { teacherPlanHandler } = require('./teacher-plan-callable');
    const { Timestamp } = require('firebase-admin/firestore');
    exports.teacherClassroomPlan = onCall({ region: 'asia-southeast1' }, teacherPlanHandler({
        db: getFirestore(), HttpsError, timestamp: () => FieldValue.serverTimestamp(), timestampFromMillis: Timestamp.fromMillis,
        sandboxEnabled: true, xenditTestKey: process.env.XENDIT_TEST_SECRET_KEY
    }));
}
`);
  }
  files.push({file:'functions/'+file,sha256:hash(fs.readFileSync(target))});
 }
 const rules=require('./admin-review-rules.cjs').prepare();fs.copyFileSync(rules,path.join(folder,'firestore.rules'));files.push({file:'firestore.rules',sha256:hash(fs.readFileSync(rules))});
 const cache=path.join(base,'functions/node_modules');if(!fs.existsSync(cache))throw Error('Run npm run setup:local to install local backend dependencies.');
 fs.symlinkSync(cache,path.join(functions,'node_modules'),process.platform==='win32'?'junction':'dir');
 const manifest={mode:'local-development-only',acceptedCandidate:false,productionExecutionEnabled:false,archiveValid:archive.archiveValid,sourceDrift:archive.sourceDrift,clientSha256:hash(fs.readFileSync(path.join(root,'js/student-assessment-client.js'))),files};
 fs.writeFileSync(path.join(folder,'development-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 return {folder,functions,rules:path.join(folder,'firestore.rules'),manifest};
}
module.exports={prepareLocalBackend};
if(require.main===module)console.log(JSON.stringify(prepareLocalBackend(),null,2));
