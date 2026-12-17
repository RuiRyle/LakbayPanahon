const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
test('dashboard offers progress and level-setting recovery without a page reload',async()=>{
 const element=()=>({textContent:'',children:[],append(child){this.children.push(child);},addEventListener(_,fn){this.click=fn;},remove(){},replaceChildren(){this.children=[];}});
 const panel=element(),progress=element(),elements={newJourneyState:panel,nextLevelText:{parentElement:progress}};
 let profileFails=true,policyFails=false,reads=0;
 const context=vm.createContext({dashboardGeneration:0,auth:{currentUser:{uid:'student'}},db:{},console:{error(){},warn(){}},
 document:{getElementById:id=>elements[id]||null,createElement:element},doc:()=>'',
 collection(){reads++;if(profileFails)throw Error('Offline');return{};},where(){},query(){},getDocs:async()=>({docs:[]}),getDocFromServer:async()=>({}),
 loadProgressionPolicy:async()=>{if(policyFails)throw Error('Unavailable');return{xpPerLevel:100};},progressionState:()=>({level:1}),
 setText(){},loadPlayerProgress(){},loadCompletedMissionCount:async()=>{},loadCurrentJourney:async()=>{},loadBadgeCount:async()=>{}});
 const source=fs.readFileSync(path.join(__dirname,'../js/student.js'),'utf8');
 vm.runInContext(source.slice(source.indexOf('async function loadStudentDashboard('),source.indexOf('onVerifiedStudentChange(loadStudentDashboard)'))+source.slice(source.indexOf('function appendDashboardRetry(')),context);
 await context.loadStudentDashboard({user:context.auth.currentUser,profile:{firstName:'Ana',xp:0}});
 assert.match(panel.textContent,/could not finish/);assert.equal(panel.children[0].textContent,'Retry Loading Dashboard');
 profileFails=false;await panel.children[0].click();assert.equal(reads,2);
 policyFails=true;await context.loadStudentDashboard({user:context.auth.currentUser,profile:{firstName:'Ana',xp:0}});
 assert.equal(progress.children[0].textContent,'Retry Level Settings');
 policyFails=false;await progress.children[0].click();assert.equal(reads,4);
});

test('independent dashboard sections start together and one failure does not replace successful guidance',async()=>{
 const started=[];let release;const gate=new Promise(resolve=>{release=resolve;});
 const panel={textContent:'current journey'};
 const section=name=>async()=>{started.push(name);if(name==='badges')throw Error('Unavailable');await gate;};
 const context=vm.createContext({dashboardGeneration:0,auth:{currentUser:{uid:'student'}},db:{},console:{error(){},warn(){}},
 document:{getElementById:id=>id==='newJourneyState'?panel:null},doc:()=>'',getDocFromServer:async()=>({exists:()=>true,data:()=>({role:'student',xp:0})}),collection:(_,name)=>({name}),where:()=>({}),query:ref=>ref,getDocs:async()=>({docs:[]}),
 loadProgressionPolicy:async()=>({xpPerLevel:100}),progressionState:()=>({level:1}),setText(){},loadPlayerProgress(){},
 loadCompletedMissionCount:section('missions'),loadCurrentJourney:section('journey'),loadBadgeCount:section('badges')});
 const source=fs.readFileSync(path.join(__dirname,'../js/student.js'),'utf8');
 vm.runInContext(source.slice(source.indexOf('async function loadStudentDashboard('),source.indexOf('onVerifiedStudentChange(loadStudentDashboard)')),context);
 const loading=context.loadStudentDashboard({user:context.auth.currentUser,profile:{firstName:'Ana',xp:0}});await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(started,['missions','journey','badges']);release();await loading;
 assert.equal(panel.textContent,'current journey');
});
test('Home clears on access loss and reloads the updated verified profile on return',()=>{
 const seen=[],context=vm.createContext({verifiedStudent:null,showStudentLanguage(){},loadStudentDashboard:access=>seen.push(access?.profile.xp)});
 const guard=fs.readFileSync(path.join(__dirname,'../js/auth-guard.js'),'utf8');
 const home=fs.readFileSync(path.join(__dirname,'../js/student.js'),'utf8');
 vm.runInContext(guard.slice(guard.indexOf('const studentAccessListeners'),guard.indexOf('function lockProtectedPage')).replace('export function','function')+home.match(/onVerifiedStudentChange\(loadStudentDashboard\);/)[0],context);
 context.setVerifiedStudent({profile:{xp:1}});
 context.setVerifiedStudent(null);
 context.setVerifiedStudent({profile:{xp:10}});
 assert.deepEqual(seen,[1,undefined,10]);
});
