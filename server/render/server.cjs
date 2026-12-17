'use strict';
const http=require('node:http'),fs=require('node:fs'),{createRequire}=require('node:module');
const {isIP}=require('node:net');
const serviceRequire=createRequire(require('node:path').resolve(__dirname,'../../functions/package.json'));
const names={startStudentAssessment:'start',advanceStudentAssessment:'advance',resumeStudentAssessment:'resume',submitStudentActivity:'submit'};
const studentAccessName='studentClassroomAccess';
const approvalMailName='sendTeacherApprovalNotification';
const teacherPlanName='teacherClassroomPlan';
const teacherEmailName='syncTeacherSignInEmail';
function configuration(env){
 const enabled=env.ASSESSMENT_ENABLED==='true';
 if(!enabled)return {enabled:false,origins:[]};
 if(env.FUNCTIONS_EMULATOR||env.FIRESTORE_EMULATOR_HOST||env.FIREBASE_AUTH_EMULATOR_HOST||env.FIREBASE_APPCHECK_DEBUG_TOKEN)throw Error('Emulator/debug configuration is forbidden on Render.');
 if(env.GOOGLE_CLOUD_PROJECT!=='lakbaypanahon-1797e')throw Error('Configure the intended Firebase project.');
 const origins=(env.ASSESSMENT_ALLOWED_ORIGINS||'').split(',').map(v=>v.trim()).filter(Boolean);
 if(!origins.length||!origins.every(value=>{try{const u=new URL(value);return u.origin===value&&(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname));}catch{return false;}}))throw Error('Explicit website origins are required.');
 if(env.GOOGLE_APPLICATION_CREDENTIALS!=='/etc/secrets/firebase-service-account.json')throw Error('Configure the Render secret file path.');
 const approvalMail=[env.MAILJET_API_KEY,env.MAILJET_SECRET_KEY,env.MAILJET_SENDER_EMAIL].every(value=>Boolean(value?.trim()));
 const teacherTestCheckout=env.TEACHER_XENDIT_TEST_CHECKOUT_ENABLED==='true' &&
  /^xnd_development_\S+$/.test(env.TEACHER_XENDIT_DEVELOPMENT_KEY??'');
 return {enabled:true,origins,studentAccessEnabled:env.STUDENT_ACCESS_ENABLED==='true',guardianMail:approvalMail&&env.STUDENT_GUARDIAN_MAIL_ENABLED==='true',approvalMail,teacherTestCheckout};
}
function createApp({express,config,callables={},studentAccessConfig}){
 const app=express();app.disable('x-powered-by');
 app.use((req,res,next)=>{res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});next();});
 app.get('/healthz',(_,res)=>{
  const revision=process.env.RENDER_GIT_COMMIT;
  if(/^[a-f0-9]{40}$/i.test(revision||''))res.set('X-Release-Revision',revision.slice(0,12));
  res.json({status:'ok',assessmentEnabled:config.enabled});
 });
 app.get('/student-access-config',async(req,res)=>{
  const origin=req.headers.origin;
  if(!config.origins.includes(origin))return res.sendStatus(403);
  res.vary('Origin').set('Access-Control-Allow-Origin',origin);
  if(!config.studentAccessEnabled)return res.json({enabled:false});
  const siteKey=await studentAccessConfig();
  return res.json({enabled:!!siteKey,...(siteKey?{siteKey,selfSignup:true,...(config.guardianMail?{guardianMail:true}:{})}:{})});
 });
 app.get('/teacher-plan-config',async(req,res)=>{
  const origin=req.headers.origin;
  if(!config.origins.includes(origin))return res.sendStatus(403);
  res.vary('Origin').set('Access-Control-Allow-Origin',origin);
  return res.json({
   siteKey:config.enabled?await studentAccessConfig():null,
   testCheckoutEnabled:config.teacherTestCheckout===true,
   embeddedTestCheckout:config.teacherTestCheckout===true,
   publicTestCheckoutSupported:config.teacherTestCheckout===true
  });
 });
 const routes=config.studentAccessEnabled?[...Object.keys(names),studentAccessName]:Object.keys(names);
 if(config.approvalMail)routes.push(approvalMailName);
 if(callables[teacherPlanName])routes.push(teacherPlanName);
 if(callables.adminStudentOverview)routes.push('adminStudentOverview');
 if(callables.deleteInactiveAccount)routes.push('deleteInactiveAccount');
 if(callables[teacherEmailName])routes.push(teacherEmailName);
 app.use((req,res,next)=>{
  if(!routes.includes(req.path.slice(1)))return res.status(404).json({error:{status:'NOT_FOUND'}});
  if(!config.enabled)return res.status(503).json({error:{status:'UNAVAILABLE',message:'Assessment service is not activated.'}});
  const origin=req.headers.origin;if(!config.origins.includes(origin))return res.status(403).json({error:{status:'PERMISSION_DENIED'}});
  for(const key of ['authorization','x-firebase-appcheck','origin','content-type']){let count=0;for(let i=0;i<req.rawHeaders.length;i+=2)if(req.rawHeaders[i].toLowerCase()===key)count++;if(count>1)return res.status(400).json({error:{status:'INVALID_ARGUMENT'}});}
  if(!['POST','OPTIONS'].includes(req.method))return res.status(405).json({error:{status:'INVALID_ARGUMENT'}});
  next();
 });
 app.use(express.raw({type:'application/json',limit:'64kb'}));
 app.use((req,res,next)=>{if(req.method==='POST'){if(!Buffer.isBuffer(req.body))return res.status(400).json({error:{status:'INVALID_ARGUMENT'}});try{req.rawBody=req.body;req.body=JSON.parse(req.body.toString('utf8'));}catch{return res.status(400).json({error:{status:'INVALID_ARGUMENT'}});}}next();});
 for(const name of routes)app.all('/'+name,(req,res)=>callables[name](req,res));
 app.use((error,req,res,next)=>{if(!res.headersSent)res.status(error.type==='entity.too.large'?413:500).json({error:{status:error.type==='entity.too.large'?'INVALID_ARGUMENT':'INTERNAL'}});});
 return app;
}
function productionCallables(config,env){
 const credential=JSON.parse(fs.readFileSync('/etc/secrets/firebase-service-account.json','utf8'));
 if(credential.type!=='service_account'||credential.project_id!=='lakbaypanahon-1797e')throw Error('Secret file belongs to the wrong Firebase project.');
 const {initializeApp,cert}=serviceRequire('firebase-admin/app');initializeApp({projectId:credential.project_id,credential:cert(credential)});
 const {getFirestore,FieldValue,Timestamp}=serviceRequire('firebase-admin/firestore'),{onCall,HttpsError}=serviceRequire('firebase-functions/v2/https');
 const {assessmentHandlers}=require('../../functions/assessment-callables');
 const db=getFirestore(),timestamp=()=>FieldValue.serverTimestamp();
 const handlers=assessmentHandlers(db,timestamp),options={enforceAppCheck:true,cors:config.origins};
 const {duringService}=require('../../functions/maintenance');
 const protectedCall=handler=>onCall(options,duringService(db,HttpsError,handler));
 const callables=Object.fromEntries(Object.entries(names).map(([name,method])=>[name,protectedCall(handlers[method])]));
 const {teacherPlanHandler}=require('../../functions/teacher-plan-callable');
 const {teacherEmailSyncHandler}=require('../../functions/teacher-email-sync');
 const {getAuth}=serviceRequire('firebase-admin/auth');
 callables.adminStudentOverview=protectedCall(require('../../functions/admin-student-overview').studentOverviewHandler({db,HttpsError}));
 callables.deleteInactiveAccount=protectedCall(require('../../functions/delete-inactive-account').deleteInactiveAccountHandler({db,auth:getAuth(),HttpsError,timestamp}));
 callables[teacherEmailName]=protectedCall(teacherEmailSyncHandler({db,auth:getAuth(),HttpsError}));
 callables[teacherPlanName]=protectedCall(teacherPlanHandler({
  db,HttpsError,timestamp,timestampFromMillis:Timestamp.fromMillis,
  hostedTestEnabled:config.teacherTestCheckout,
  xenditTestKey:env.TEACHER_XENDIT_DEVELOPMENT_KEY
 }));
 if(config.approvalMail){
  const {teacherApprovalMailjet}=require('../../functions/teacher-approval-mailjet');
  callables[approvalMailName]=onCall(options,teacherApprovalMailjet({db,auth:getAuth(),HttpsError,
   apiKey:env.MAILJET_API_KEY,secretKey:env.MAILJET_SECRET_KEY,sender:env.MAILJET_SENDER_EMAIL}));
 }
 if(config.studentAccessEnabled){
  const {studentAccessHandler}=require('../../functions/student-access-callable');
  const {mailjetDelivery}=require('../../functions/mailjet-delivery');
  const sendGuardianMail=config.guardianMail?mailjetDelivery({
   apiKey:env.MAILJET_API_KEY,secretKey:env.MAILJET_SECRET_KEY,sender:env.MAILJET_SENDER_EMAIL
  }):undefined;
  const clientAddress=request=>{
   // Render's Cloudflare ingress sets the client address used for rate limits.
   const client=request.headers['cf-connecting-ip'];
   return process.env.RENDER==='true'&&typeof client==='string'&&isIP(client)?client:request.ip;
  };
  callables[studentAccessName]=protectedCall(studentAccessHandler({db,auth:getAuth(),timestamp,clientAddress,guardianMail:config.guardianMail,sendGuardianMail}));
 }
 const studentAccessConfig=async()=>{
  const key=(await db.doc('learningSettings/bayaniAI').get()).data()?.appCheckSiteKey;
  return typeof key==='string'&&key?key:null;
 };
 return {callables,studentAccessConfig};
}
function start(env=process.env){const config=configuration(env),express=serviceRequire('express');const app=createApp({express,config,...(config.enabled?productionCallables(config,env):{})});const port=Number(env.PORT||10000);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT.');const server=http.createServer({maxHeaderSize:16384},app);server.headersTimeout=15000;server.requestTimeout=120000;server.listen(port,'0.0.0.0');return server;}
module.exports={configuration,createApp,start};
if(require.main===module)try{start();}catch{console.error('Assessment startup failed. Verify project, allowed origins and secret-file configuration.');process.exitCode=1;}
