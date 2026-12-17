const {spawn}=require('node:child_process'),assert=require('node:assert/strict');
const root='http://127.0.0.1:18973/v1/projects/demo-lp-teacher-review/databases/(default)/documents/';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const jar=process.env.USERPROFILE+'/.cache/firebase/emulators/cloud-firestore-emulator-v1.22.0.jar';
const b=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const token=uid=>b({alg:'none',typ:'JWT'})+'.'+b({sub:uid,email:"ana@example.test",email_verified:true,user_id:uid,aud:'demo-lp-teacher-review',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,firebase:{sign_in_provider:'password'}})+'.';
(async()=>{
 if(await fetch(root).then(()=>true,()=>false))throw Error('Test port busy');
 const proc=spawn('java',['-jar',jar,'--host','127.0.0.1','--port','18973','--project_id','demo-lp-teacher-review','--rules','firestore.rules'],{windowsHide:true,stdio:'inherit'});
 try{
 for(let n=0;n<60;n++){if(proc.exitCode!==null)throw Error('Emulator stopped');if(await fetch(root).then(()=>true,()=>false))break;await wait(400);}
 async function seed(path,values){const r=await fetch(root+path,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:Object.fromEntries(Object.entries(values).map(([k,stringValue])=>[k,{stringValue}]))})});assert.ok(r.ok,await r.text());}
 await seed('teacherApplications/applicant',{status:'submitted'});
 for(const [role,status,expected] of [['teacher','pending',200],['teacher','active',200],['teacher','inactive',403],['teacher','rejected',403],['student','active',403]]){
 await seed('users/applicant',{role,status});
 const res=await fetch(root+'teacherApplications/applicant',{headers:{Authorization:'Bearer '+token('applicant')}});
 console.log(role,status,res.status);assert.equal(res.status,expected);}
 await seed('users/ana',{role:'teacher',status:'pending'});
 const headers={Authorization:'Bearer '+token('ana'),'Content-Type':'application/json'};
 const write=(path,values,times)=>({update:{name:root.split('/v1/')[1]+path,fields:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v===null?{nullValue:null}:typeof v==='number'?{integerValue:String(v)}:typeof v==='boolean'?{booleanValue:v}:{stringValue:v}]))},updateTransforms:times.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))});
 const commit=async(writes,expected,label)=>{
  const r=await fetch(root.slice(0,-1)+':commit',{method:'POST',headers,body:JSON.stringify({writes})});
  console.log(label,r.status);assert.equal(r.status,expected,await r.text());
 };
 const evidence=revision=>write('teacherEvidence/ana',{userId:'ana',revision,name:'proof.png',mime:'image/png',data:'YQ=='},['uploadedAt']);
 const application=revision=>write('teacherApplications/ana',{userId:'ana',email:'ana@example.test',emailVerified:true,revision,status:'submitted',legalName:'Ana Cruz',institution:'',locality:'',roleTitle:'',officialWebsite:'',workEmail:'',prcNumber:'',prcExpiresAt:null,sponsorName:'',sponsorContact:'',statement:'',applicantType:'general_teacher',acknowledged:true,evidenceRevision:revision,evidenceName:'proof.png'},['updatedAt','evidenceUploadedAt']);
 await commit([application(1),evidence(1)],200,'submit with proof');
 await commit([evidence(1)],403,'replace without revision');
 await commit([{delete:root.split('/v1/')[1]+'teacherEvidence/ana'}],403,'delete current proof');
 await commit([application(2),evidence(2)],200,'replace with new application revision');
 await seed('users/ana',{role:'teacher',status:'inactive'});
 await commit([application(3),evidence(3)],403,'inactive application write');
 }finally{proc.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
