// Local-only security check. Does not change user-created classes.
const assert=require('node:assert/strict');
const base='http://127.0.0.1:8180/v1/projects/demo-lakbay-local/databases/(default)/documents';
const authBase='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/';
const encode=object=>({fields:Object.fromEntries(Object.entries(object).map(([k,v])=>[k,typeof v==='number'?{integerValue:String(v)}:{stringValue:v}]))});
async function call(url,method,body,token='owner'){const r=await fetch(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json().catch(()=>({}))};}
(async()=>{
 const login=await call(authBase+'accounts:signInWithPassword?key=local-emulator-key','POST',{email:'student@lakbay.local',password:'LakbayLocal123!',returnSecureToken:true});assert.equal(login.status,200);const token=login.data.idToken,uid=login.data.localId;
 const classId='classmates-security-'+Date.now(),member=uid+'_'+classId;
 const classroom=base+'/classes/'+classId,directory=classroom+'/classmates/'+uid;
 const previousWeek=classroom+'/classmates/previous-week';
 try{
  assert.equal((await call(classroom,'PATCH',encode({teacherId:'fixture-teacher',status:'active',name:'Security fixture'}))).status,200);
  assert.equal((await call(directory,'PATCH',encode({displayName:'Explorer'}),token)).status,403,'nonmember cannot publish a name');
  assert.equal((await call(base+'/classMembers/'+member,'PATCH',encode({classId,userId:uid,status:'active'}))).status,200);
  assert.equal((await call(directory,'PATCH',encode({displayName:'Explorer'}),token)).status,200,'member can share a name');
  assert.equal((await call(directory,'PATCH',encode({displayName:'Explorer',avatarId:'',frameId:'none',finishedMissions:3}),token)).status,403,'client cannot post legacy mission totals');
  assert.equal((await call(directory,'PATCH',encode({displayName:'Explorer',finishedMissions:-1}),token)).status,403,'negative mission totals are rejected');
  const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../js/classmate-appearance.js'),'utf8').replace(/^import .*\r?\n/gm,'');
  const {leaderboardWeek,weeklyRankingStride}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const monday=Date.parse('2026-12-06T16:00:00Z');
  const current=leaderboardWeek(monday);
  assert.equal(current.key-leaderboardWeek(monday-1).key,7*weeklyRankingStride,'the standings reset at Monday midnight in Manila');
  const weeklyKey=current.key;
  const privateScore=base+'/studentLeaderboardScores/'+uid;
  assert.equal((await call(privateScore,'PATCH',encode({week:weeklyKey,total:3,verifiedRankingKey:weeklyKey+3}),token)).status,403);
  assert.equal((await call(directory,'PATCH',encode({displayName:'Explorer',verifiedRankingKey:weeklyKey+3}),token)).status,403);
  assert.equal((await call(previousWeek,'PATCH',encode({displayName:'Previous week',verifiedRankingKey:weeklyKey-1}))).status,200);
  // Publish a server-written fixture without touching a user's actual private score.
  assert.equal((await call(directory,'PATCH',encode({displayName:'Explorer',verifiedRankingKey:weeklyKey+3}))).status,200);
  const ranked=await call(classroom+':runQuery','POST',{structuredQuery:{
   from:[{collectionId:'classmates'}],orderBy:[{field:{fieldPath:'verifiedRankingKey'},direction:'DESCENDING'}],
   startAt:{values:[{integerValue:String(weeklyKey+10000)}],before:true},
   endAt:{values:[{integerValue:String(weeklyKey)}],before:false},limit:100
  }},token);
  assert.equal(ranked.status,200);
  assert.equal(ranked.data.filter(row=>row.document).length,1);
  assert.equal(ranked.data[0].document.fields.verifiedRankingKey.integerValue,String(weeklyKey+3));
  assert.equal((await call(directory,'PATCH',encode({displayName:'Explorer',email:'private@example.com'}),token)).status,403,'private extra fields are rejected');
  assert.equal((await call(classroom+'/classmates/someone-else','PATCH',encode({displayName:'Impersonation'}),token)).status,403,'cannot edit another student');
  assert.equal((await call(classroom+'/classmates','GET',null,token)).status,200,'members can list names');
  assert.equal((await call(base+'/classMembers/'+member,'DELETE',null,token)).status,403,'leaving must also remove directory entry');
  assert.equal((await call(directory,'DELETE',null,token)).status,200);
  assert.equal((await call(base+'/classMembers/'+member,'DELETE',null,token)).status,200);
  assert.equal((await call(classroom+'/classmates','GET',null,token)).status,403,'former members cannot list names');
  console.log('PASS: class leaderboard ranking, access and lifecycle checks (local emulator only).');
 }finally{await call(previousWeek,'DELETE');await call(directory,'DELETE');await call(base+'/classMembers/'+member,'DELETE');await call(classroom,'DELETE');}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
