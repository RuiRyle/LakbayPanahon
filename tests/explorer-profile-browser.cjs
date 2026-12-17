const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const originalRunner=require('./student-missing-features-browser.cjs').runFixture;
// Same local Chrome runner, preserving the requested page scroll for identity screenshots.
const runFixture=eval('('+originalRunner.toString().replace("document.getElementById('levelRewardsCollection')?.scrollIntoView({block:'start'})","void 0")+')');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-explorer-profile-'));
const source=n=>fs.readFileSync('js/'+n,'utf8').replace(/import[\s\S]*?from\s+['"][^'"]+['"];/g,'').replace(/export /g,'');
async function main(){for(const width of [1440,768,390]){
 const original=fs.readFileSync('pages/my-profile.html','utf8');let html=original.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
 const css=[...original.matchAll(/href=["']\.\.\/css\/([^"'?]+)(?:\?[^"']*)?["']/g)].map(m=>fs.readFileSync('css/'+m[1],'utf8').replace(/@import[^;]+;/g,'').replace(/url\(["']?(\.\.\/[^)'"\s]+)["']?\)/g,(_,p)=>'url("'+pathToFileURL(path.resolve('css',p)).href+'")')).join('\n');
 const script=`
 const errors=[];window.addEventListener('error',e=>{errors.push(e.message);document.getElementById('fixtureResult').textContent='FAIL: '+e.message});window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 const auth={currentUser:{uid:'profile-preview'}},db={},records=new Map(),handlers=new Map();const authListeners=[];
 const onAuthStateChanged=(_,fn)=>{authListeners.push(fn);queueMicrotask(()=>fn(auth.currentUser));};
 const doc=(_,name,id)=>name+'/'+id,collection=(_,name)=>({name}),where=(field,op,value)=>({field,value}),query=(ref,...filters)=>({...ref,filters}),serverTimestamp=()=>0;
 const snap=key=>({id:key.split('/').at(-1),exists:()=>records.has(key),data:()=>records.get(key),metadata:{hasPendingWrites:false,fromCache:false}});
 const getDoc=async key=>snap(key),getDocFromServer=getDoc;
 const onSnapshot=(key,fn)=>{if(!handlers.has(key))handlers.set(key,new Set());handlers.get(key).add(fn);queueMicrotask(()=>fn(snap(key)));return()=>handlers.get(key)?.delete(fn);};
 const emit=key=>{for(const fn of handlers.get(key)||[])fn(snap(key));};
 const setDoc=async(key,data)=>{records.set(key,data);emit(key);},updateDoc=async(key,data)=>{records.set(key,{...records.get(key),...data});emit(key);};
 const watchStudentName=()=>()=>{};
 ${source('student-names.js').split('function watchStudentName')[0].replace('import.meta.url','document.baseURI')}
 const saveStudentAppearance=(uid,kind,data)=>setDoc(kind+'/'+uid,data);
 const watchDisplayRewards=()=>()=>{};
 const {displayCard,rewardLabel,rewardArt}=(()=>{
 ${source('display-rewards.js')}
 return {displayCard,rewardLabel,rewardArt};})();
 const artifactDisplayName=a=>a.name,artifactExhibitHref=a=>'achievements.html?exhibit='+a.id,createArtifactArtwork=()=>document.createElement('span');
 const avatars=${fs.readFileSync('data/avatar-catalog.json','utf8')};
 const getDocs=async ref=>({docs:(ref.name==='classRecognition'?[{id:'award',userId:'profile-preview',classId:'history',badge:'effort',note:'Good work!',seenAt:true}]:ref.name==='avatars'?avatars:[{id:'p1',completed:true},{id:'p2',completed:true},{id:'p3',completed:true}]).map(row=>({id:row.id,data:()=>row}))}),getDocsFromServer=getDocs;
 records.set('users/profile-preview',{role:'student',status:'active',firstName:'Ana',middleName:'Reyes',lastName:'Santos',email:'ana@example.test',xp:450,level:5,learningStreak:4,avatarId:'book',createdAt:{toDate:()=>new Date('2026-09-01')}});records.set('studentCosmetics/profile-preview',{frameId:'bamboo'});records.set('learningSettings/progression',{xpPerLevel:100});
 for(const id of ['one','two']){records.set('studentArtifacts/profile-preview_'+id,{userId:'profile-preview',artifactId:id});records.set('artifacts/'+id,{status:'active',name:id==='one'?'Community Keepsake':'Maritime Discovery',description:'An earned token from a completed history lesson.',icon:id==='one'?'🏺':'⛵'});}
 records.set('studentEvidenceJournal/note',{userId:'profile-preview',chapterId:'chapter-1',missionId:'mission-1',sceneId:'scene-1',clueIndex:0});records.set('chapters/chapter-1',{status:'active',title:'Early Filipino Communities'});records.set('missions/mission-1',{status:'active',chapterId:'chapter-1',title:'Life in the Barangay'});records.set('storyScenes/scene-1',{status:'active',missionId:'mission-1',exploreItems:[{title:'Shared responsibilities',discovery:'A saved explanation from the history lesson.'}]});
 ${source('discovery-pins.js')}
 ${source('explorer-art.js')}
 ${source('evidence-journal.js')}
 toggleDiscoveryPin(auth.currentUser.uid,{kind:'artifact',id:'one'});toggleDiscoveryPin(auth.currentUser.uid,{kind:'artifact',id:'two'});toggleDiscoveryPin(auth.currentUser.uid,{kind:'journal',id:'note'});
 (function(){
 ${source('teacher-class-policy.js').split('const recognitionBadges=').map((s,i)=>i?'const recognitionBadges='+s:'').join('')}
 ${source('student-feedback.js').split('async function renderStudentFeedback(')[0]}
 const awardModule={renderRecognitionAwards};
 ${source('student-profile.js').replace("import('./student-feedback.js')","Promise.resolve(awardModule)").replace("import('./student-class-client.js?v=20261214-approved-name')","Promise.resolve({loadStudentClassroomTeacherName:async()=> 'Teacher Ana'})")}
 mountStudentProfile(records.get('users/profile-preview'),{classId:'history'});})();
 ${source('level-reward-policy.js')}
 (function(){${source('level-rewards.js')}})();
 (function(){${source('discovery-wall-page.js')}})();
 const tick=(ms=80)=>new Promise(r=>setTimeout(r,ms)),check=(v,m)=>{if(!v)throw Error(m);};
 (async()=>{document.body.classList.add('authenticated');document.body.classList.remove('auth-checking');await tick(900);
 check(document.getElementById('profilePageName').textContent==='Ana Reyes Santos','Identity mismatch');check(document.getElementById('profilePageXp').textContent==='450'&&document.getElementById('profilePageLevel').textContent==='5'&&document.getElementById('profilePageStreak').textContent==='4'&&document.getElementById('profilePageMissions').textContent==='3','Stats changed');
 check(document.querySelector('.profile-identity-level').textContent.includes('Level 5'),'Level is missing beside the name');
 document.getElementById('editProfileButton').click();await tick();check(document.querySelector('.student-profile-dialog').open,'Edit did not open');document.querySelector('.student-profile-close').click();check(!document.querySelector('.profile-details-card [data-edit-profile]'),'The account section repeats the edit button');check(document.getElementById('levelRewardsCollection').compareDocumentPosition(document.getElementById('discoveryWall')) & Node.DOCUMENT_POSITION_FOLLOWING,'Level rewards must come before the Discovery Wall');
 check(document.querySelectorAll('.discovery-wall-card').length===3,'Pins missing');check(!toggleDiscoveryPin(auth.currentUser.uid,{kind:'artifact',id:'four'}).ok,'Pin limit changed');
 const remove=document.querySelector('.discovery-wall-card .discovery-pin-button');remove.click();await tick();check(document.querySelectorAll('.discovery-wall-card').length===2,'Unpin failed');document.getElementById('refreshDiscoveryWall').click();await tick();check(document.querySelectorAll('.discovery-wall-card').length===2,'Refresh wall failed');
 const rewards=document.getElementById('levelRewardsCollection');check(rewards.hidden,'Rewards should start collapsed');document.getElementById('profileRewardToggle').click();check(!rewards.hidden,'Open rewards');
 const unlocked=[...document.querySelectorAll('.level-reward-card[data-unlocked=true] button')].find(b=>!b.disabled&&b.dataset.frameId==='sunburst');check(unlocked,'Unlocked reward unavailable');unlocked.click();await tick();check(records.get('studentCosmetics/profile-preview').frameId===unlocked.dataset.frameId,'Equip not saved');check(document.querySelector('.profile-page-avatar').dataset.levelFrame===unlocked.dataset.frameId,'Equipped frame not shown');if(unlocked.dataset.frameId==='sunburst')check(getComputedStyle(document.querySelector('.profile-page-avatar')).backgroundImage.includes('conic-gradient'),'Equipped frame outline hidden');
 check([...document.querySelectorAll('.level-reward-card[data-unlocked=false] button')].every(b=>b.disabled),'Locked reward selectable');
 const lockedPreview=rewards.querySelector('[data-unlocked=false] summary');
 lockedPreview.click();await tick();
 check(lockedPreview.parentElement.open,'Locked frame preview missing');
 for(const kind of ['journal','banner','journey','artifact','frame']){
  rewards.querySelector('[data-category="'+kind+'"]').click();
  check(rewards.querySelector(kind==='frame'?'.level-frame-sample':'[data-reward-kind="'+kind+'"]'),'Category missing '+kind);
 }
 rewards.querySelector('.reward-close').click();
 check(rewards.hidden&&document.activeElement.id==='profileRewardToggle','Rewards close focus');
 document.getElementById('profileRewardToggle').click();
 check(!document.querySelector('.profile-page-links')&&!document.getElementById('profileAccount').open,'Private details start collapsed');
 const titles=document.getElementById('explorerTitleChoice');check(titles.options.length===3,'Only earned titles');
 titles.selectedIndex=0;titles.dispatchEvent(new Event('change'));check(document.getElementById('profileExplorerTitle').textContent==='History Scout','Title choice');
 check(document.querySelector('#profileAwardList').textContent.includes('Good work!'),'Missing award '+document.querySelector('#profileAwardList').textContent);
 const account=document.getElementById('profileAccount');
 account.querySelector('summary').click();
 check(account.open,'Account details did not open');
 document.getElementById('profileFixName').click();await tick();
 const nameForm=document.querySelector('.name-fix-dialog[open]');
 check(nameForm,'Name correction did not open');
 nameForm.querySelector('form [type=button]').click();await tick();
 check(!nameForm.open,'Could not cancel name correction');
 const setLanguage=(()=>{${require('./student-interface-source.cjs')}
 return applyStudentInterface;})();
 setLanguage('fil');await tick();
 check(document.querySelector('#appearanceHeading').textContent.includes('Aking hitsura'),'Translation missing');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Filipino overflow');
 setLanguage('en');await tick();account.querySelector('summary').click();check(!account.open,'Account details did not close');
 const identity=document.querySelector('.profile-identity-card').getBoundingClientRect(),heading=document.querySelector('.profile-page-heading').getBoundingClientRect();check(Math.abs(identity.width-heading.width)<2,'Unused profile column remains');check(document.documentElement.scrollWidth<=innerWidth+1,'Horizontal overflow');check(!errors.length,'Browser errors: '+errors.join('; '));await tick(300);scrollTo(0,0);document.getElementById('fixtureResult').textContent='PASS: Explorer Profile '+innerWidth+'px, identity, three stats and banner XP, edit, reward order, wall, pin limit, equip, locks, titles, overflow, runtime errors';
 })().catch(e=>document.getElementById('fixtureResult').textContent='FAIL: '+e.message);
 `;
 html=html.replace('<head>','<head><base href="'+pathToFileURL(path.resolve('pages')).href+'/">').replace('</head>','<style>'+css+'</style></head>').replace('</body>','<output id="fixtureResult">RUNNING</output><script type="module">'+script+'</script></body>');
 for(const detail of [false,true]){const file=path.join(out,'profile-'+width+(detail?'-rewards':'')+'.html');fs.writeFileSync(file,detail?html.replace('scrollTo(0,0);',"scrollTo(0,document.getElementById('levelRewardsCollection').getBoundingClientRect().top+scrollY-90);"):html);const result=await runFixture(file,width);console.log(result);if(!result?.startsWith('PASS:'))process.exitCode=1;}
 }console.log('Captures: '+out);}
main().catch(e=>{console.error(e);process.exitCode=1;});
