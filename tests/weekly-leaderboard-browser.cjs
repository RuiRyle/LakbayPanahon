// Browser regression against the running local preview, using a temporary student and class.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const base='http://127.0.0.1:4173',rest='http://127.0.0.1:8180/v1/projects/demo-lakbay-local/databases/(default)/documents',fixture='weekly-board-' +Date.now(),cleanup=[];
let browser,socket,seq=0;const pending=new Map(),delay=ms=>new Promise(r=>setTimeout(r,ms));
async function admin(relative,method='GET',body){const r=await fetch(rest+'/'+relative,{method,headers:{Authorization:'Bearer owner','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error('Local fixture request failed: '+r.status);return r.json().catch(()=>({}));}
function fields(object){return Object.fromEntries(Object.entries(object).map(([k,v])=>[k,v instanceof Date?{timestampValue:v.toISOString()}:typeof v==='number'?{integerValue:String(v)}:typeof v==='boolean'?{booleanValue:v}:{stringValue:v}]));}
async function seed(relative,data){await admin(relative,'PATCH',{fields:fields(data)});cleanup.push(relative);}
function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('Browser timeout'));},30000);pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject});socket.send(JSON.stringify({id,method,params}));});}
const frameContexts=new Map();
async function evaluate(expression){const tree=await send('Page.getFrameTree');const child=tree.frameTree.childFrames?.find(f=>f.frame.url.includes('/pages/'));const contextId=child&&frameContexts.get(child.frame.id);const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,...(contextId?{contextId}:{})});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result?.value;}

async function wait(expression){for(let i=0;i<160;i++){if(await evaluate(expression).catch(()=>false))return;await delay(250);}throw Error('Browser state failed: '+expression+'; '+await evaluate('document.body.innerText.slice(-1600)'));}
async function login(email){await send('Page.navigate',{url:base+'/pages/login.html'});await wait("document.readyState==='complete'&&document.getElementById('loginEmail')");await evaluate(`(()=>{document.getElementById('loginEmail').value=${JSON.stringify(email)};document.getElementById('loginPassword').value='LakbayLocal123!';document.getElementById('loginForm').requestSubmit();})()`);await wait("!location.pathname.endsWith('login.html')");}
let account;
(async()=>{
 const email='weekly-board-'+Date.now()+'@example.com';
 const signup=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-emulator-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'LakbayLocal123!',returnSecureToken:true})});
 account=await signup.json();
 assert.ok(account.localId);
 const uid=account.localId;
 const classId=fixture;
 await seed('users/'+uid,{role:'student',status:'active',displayName:'Test Explorer',avatarId:'compass',level:5});
 await seed('studentCosmetics/'+uid,{frameId:'sunburst'});
 await seed('classes/'+classId,{teacherId:'fixture-teacher',status:'active',name:'Weekly Explorers'});
 await seed('studentClassSlots/'+uid,{classId});
 await seed('classMembers/'+uid+'_'+classId,{classId,userId:uid,status:'active',joinedAt:new Date()});
 const localDay=Math.floor((Date.now()+8*3600000)/86400000);
 const monday=localDay-(localDay+3)%7;
 const weekKey=monday*10001;
 await seed('classes/'+classId+'/classmates/peer',{displayName:'Map Explorer',verifiedRankingKey:weekKey+3});
 await seed('classes/'+classId+'/classmates/tied',{displayName:'Trail Explorer',verifiedRankingKey:weekKey+1});
 await seed('classes/'+classId+'/classmates/old',{displayName:'Previous Week Explorer',verifiedRankingKey:weekKey-1});
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-weekly-board-'));
 browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--remote-debugging-port=9348','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
 let target;for(let i=0;i<60;i++){try{target=(await fetch('http://127.0.0.1:9348/json').then(r=>r.json())).find(t=>t.type==='page');if(target)break;}catch{}await delay(200);}assert.ok(target);socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));socket.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.executionContextCreated'&&m.params.context.auxData?.isDefault)frameContexts.set(m.params.context.auxData.frameId,m.params.context.id);});await send('Page.enable');await send('Runtime.enable');
 await login(email);
 await send('Page.navigate',{url:base+'/pages/student-shell.html?route=my-class.html'});
 await wait("document.querySelector('.student-class-card')");
 await evaluate("[...document.querySelectorAll('[role=tab]')].find(tab=>tab.textContent==='Leaderboard').click()");
 await wait("document.querySelector('.leaderboard-next-step')?.textContent.includes('Finish one new mission')");
 assert.equal(await evaluate("document.querySelector('.leaderboard-journey').getAttribute('href')"),'my-journey.html');
 assert.equal(await evaluate("document.querySelector('.leaderboard-metric').hidden"),true);
 await seed('studentLeaderboardScores/'+uid,{week:weekKey,total:1,verifiedRankingKey:weekKey+1});
 await evaluate("[...document.querySelectorAll('[role=tab]')].find(tab=>tab.textContent==='Activities').click(); [...document.querySelectorAll('[role=tab]')].find(tab=>tab.textContent==='Leaderboard').click()");
 await wait("document.querySelectorAll('.leaderboard-standings li').length===3");
 const rows=await evaluate("[...document.querySelectorAll('.leaderboard-standings li')].map(row=>[row.dataset.rank,row.textContent])");
 assert.equal(rows[0][0],'1');
 assert.equal(await evaluate("document.querySelector('.classmate-mission-total').getAttribute('aria-label')"),'3 missions finished this week');
 assert.match(rows[0][1],/Map Explorer3$/);
 assert.equal(rows[1][0],'2');
 assert.equal(rows[2][0],'2');
 assert.match(rows[1][1],/Tied.*Test Explorer/);
 assert.match(rows[2][1],/Tied.*Trail Explorer/);
 assert.equal(await evaluate("document.querySelector('.leaderboard-metric strong').textContent"),'#2 (tied)');
 assert.match(rows.find(row=>row[1].includes('You'))[1],/Test ExplorerYouLevel 51$/);
 const ownEntry=(await admin('classes/'+classId+'/classmates/'+uid)).fields;
 assert.equal(ownEntry.verifiedRankingKey.integerValue,String(weekKey+1));
 assert.equal(ownEntry.displayName.stringValue,'Test Explorer');
 assert.equal(ownEntry.avatarId.stringValue,'compass');
 assert.equal(ownEntry.level.integerValue,'5');
 assert.equal(await evaluate("document.querySelector('.is-current-student .classmate-avatar').dataset.levelFrame"),'sunburst');
 assert.equal(await evaluate("document.querySelector('.is-current-student .classmate-avatar').textContent.trim() === String.fromCodePoint(0x1F9ED)"),true);
 cleanup.push('classes/'+classId+'/classmates/'+uid);
 await evaluate("[...document.querySelectorAll('button')].find(button=>button.textContent==='Find my row').click()");
 assert.equal(await evaluate("document.activeElement.matches('.is-current-student')"),true);
 await send('Emulation.setDeviceMetricsOverride',{width:375,height:812,deviceScaleFactor:1,mobile:true});
 assert.equal(await evaluate("document.querySelector('.classmates-panel').scrollWidth<=document.querySelector('.classmates-panel').clientWidth"),true);
 assert.equal(await evaluate("document.querySelector('.leaderboard-labels').lastElementChild.textContent"),'Missions finished');
 assert.equal(await evaluate("Math.abs(document.querySelector('.leaderboard-labels').lastElementChild.getBoundingClientRect().right - document.querySelector('.classmate-mission-total').getBoundingClientRect().right) <= 2"),true);
 assert.equal(await evaluate("Boolean(document.querySelector('.leaderboard-privacy'))"),false);
 console.log('PASS: signed-in weekly leaderboard, auto-sync, shared rank, previous-week exclusion, own-row navigation and narrow layout');
})().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{
 socket?.close();
 browser?.kill();
 if(account?.localId){
  await admin('classes/'+fixture+'/classmates/'+account.localId,'DELETE').catch(()=>{});
 }
 for(const key of cleanup.reverse())await admin(key,'DELETE').catch(()=>{});
 if(account?.idToken)await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:delete?key=local-emulator-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:account.idToken})}).catch(()=>{});
});
