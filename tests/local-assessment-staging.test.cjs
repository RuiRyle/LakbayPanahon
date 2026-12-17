const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const {validateCandidate,validateCandidateArchive,hash,base}=require('../functions/stage0-gcloud-plan.cjs');
test('archive validation reports development drift without accepting it as the frozen source',()=>{const archive=validateCandidateArchive();assert.equal(archive.archiveValid,true);assert.equal(archive.mode,'frozen-archive-validation-only');if(archive.sourceDrift.length)assert.throws(()=>validateCandidate(),/Accepted source changed/);else assert.equal(validateCandidate().valid,true);});
test('local backend stages current classroom support and never rewrites the accepted archive',()=>{const before=hash(fs.readFileSync(path.join(base,'manifest.json')));const staged=require('../tools/prepare-local-assessment.cjs').prepareLocalBackend();assert.equal(staged.manifest.acceptedCandidate,false);assert.equal(staged.manifest.productionExecutionEnabled,false);assert.equal(hash(fs.readFileSync(path.join(staged.functions,'student-assessment.js'))),hash(fs.readFileSync('functions/student-assessment.js')));const entry = fs.readFileSync(path.join(staged.functions,'index.js'),'utf8');
 const original=fs.readFileSync(path.join(base,'functions/index.js'),'utf8');
 const wrapped=original.replace('const { onCall, HttpsError }','const { onCall: firebaseOnCall, HttpsError }')
   .replace('initializeApp();',`initializeApp();
const {duringService}=require('./maintenance');
const onCall=(options,handler)=>firebaseOnCall(options,duringService(getFirestore(),HttpsError,handler));`);
 assert.ok(entry.startsWith(wrapped));
 assert.equal(hash(fs.readFileSync(path.join(staged.functions,'chapter-adaptive.js'))),hash(fs.readFileSync('functions/chapter-adaptive.js')));
 assert.match(entry,/exports\.studentClassroomAccess/);assert.ok(fs.readFileSync(staged.rules,'utf8').includes("'submissionVersion']") );assert.equal(before,hash(fs.readFileSync(path.join(base,'manifest.json'))));assert.equal(validateCandidateArchive().archiveValid,true);});
