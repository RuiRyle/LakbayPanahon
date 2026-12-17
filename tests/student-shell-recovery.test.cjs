const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function fixture(){
    const elements=new Map(),timers=new Map();let next=0;
    const page=fs.readFileSync('pages/student-shell.html','utf8');
    for(const [,id] of page.matchAll(/id="([^"]+)"/g)) elements.set(id,{
        hidden:false,dataset:{},listeners:{},querySelector:()=>({}),removeAttribute(name){delete this[name]},focus(){},
        addEventListener(name,handler){this.listeners[name]=handler}
    });
    const frame=elements.get('studentRouteFrame');
    frame.contentDocument={title:'Mission',head:{},querySelector:()=>({}),addEventListener(){}};
    frame.contentWindow={location:{href:'https://example.test/pages/story.html?mission=m1'},addEventListener(){}};
    let connect;
    const context=vm.createContext({URL,URLSearchParams,
        auth:{currentUser:{uid:'student'}},db:{},doc:()=>'',onAuthStateChanged:(_,fn)=>{connect=fn;},
        getDocFromServer:async()=>({data:()=>({role:'student',status:'active'})}),
        maintenanceActive:async()=>false,watchMaintenance:()=>()=>{},findStudentClass:async()=>({active:true}),
        MutationObserver:class{constructor(callback){frame.titleChanged=callback}observe(){}disconnect(){}},
        document:{getElementById:id=>elements.get(id),documentElement:{lang:'en'}},
        window:{addEventListener(){},location:{href:'https://example.test/pages/student-shell.html?route=story.html%3Fmission%3Dm1',search:'?route=story.html%3Fmission%3Dm1'},history:{replaceState(){}}},
        setTimeout(fn){const id=++next;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);}
    });
    vm.runInContext(fs.readFileSync('js/student-shell-route.js','utf8').replace(/export /g,''),context);
    vm.runInContext(fs.readFileSync('js/student-shell.js','utf8').replace(/^import .*;\r?\n/gm,''),context);
    await connect(context.auth.currentUser);
    return {elements,frame,timers,context};
}
test('slow initial shell load offers recovery and retry retains the mission route',async()=>{
    const {elements,frame,timers}=await fixture();
    assert.equal(elements.get('shellRecovery').hidden,true);
    [...timers.values()][0]();assert.equal(elements.get('shellRecovery').hidden,false);
    await elements.get('shellRetry').listeners.click();assert.equal(elements.get('shellRecovery').hidden,true);
    assert.equal(frame.src,'https://example.test/pages/story.html?mission=m1');
    frame.listeners.load();assert.equal(elements.get('shellLoading').hidden,true);assert.equal(timers.size,0);
});
test('frame errors expose retry and invalid retry destinations never leave the student routes',async()=>{
    const {elements,frame,timers,context}=await fixture();frame.listeners.error();
    assert.equal(elements.get('shellRecovery').hidden,false);assert.equal(timers.size,0);
    context.window.location.search='?route=https%3A%2F%2Fevil.test%2Fquiz.html';
    await elements.get('shellRetry').listeners.click();assert.match(frame.src,/\/pages\/story\.html\?mission=m1$/);
});

test('translated frame titles update the browser tab without repeating the brand',async()=>{
    const {frame,context}=await fixture();
    frame.listeners.load();
    assert.equal(context.document.title,'Mission | LakbayPanahon');
    frame.contentDocument.title='Aralin | LakbayPanahon';
    frame.titleChanged();
    assert.equal(context.document.title,'Aralin | LakbayPanahon');
    frame.contentDocument.title='Lesson | LakbayPanahon';
    frame.titleChanged();
    assert.equal(context.document.title,'Lesson | LakbayPanahon');
});
test('request lookup keeps recovery visible and a late result cannot replace the next account',async()=>{
    const {elements,context,timers,frame}=await fixture();
    context.findStudentClass=async()=>null;
    let release,started;
    const reading=new Promise(resolve=>started=resolve);
    context.getDocFromServer=async()=>{
        if(!context.lookup){context.lookup=true;return {data:()=>({role:'student',status:'active'})};}
        started();
        return new Promise(resolve=>release=resolve);
    };
    const pending=context.openStudentWorkspace(context.auth.currentUser);
    await reading;
    assert.equal(elements.get('shellLoading').hidden,false);
    assert.equal(timers.size,1);
    [...timers.values()][0]();
    assert.equal(elements.get('shellRecovery').hidden,false);
    elements.get('studentJoinCode').value='PRIVATE';
    context.auth.currentUser={uid:'other'};
    context.getDocFromServer=async()=>({data:()=>({role:'student',status:'active'})});
    context.findStudentClass=async()=>({active:true});
    await context.openStudentWorkspace(context.auth.currentUser);
    release({data:()=>({status:'pending'})});await pending;
    assert.equal(elements.get('studentJoinCode').value,'');
    assert.equal(elements.get('studentJoinScreen').hidden,true);
    assert.equal(frame.hidden,false);
});
test('an earlier approval does not suppress the next approval and late cancel errors are ignored',async()=>{
    const {elements,context,frame}=await fixture();
    context.console={warn(){}};
    elements.get('studentJoinStatus').dataset={};
    let watch,fail;
    context.doc=(_,name)=>name;
    context.getDocFromServer=async name=>({data:()=>name==='users'?{role:'student',status:'active'}:{status:'approved'}});
    context.findStudentClass=async()=>null;
    context.watchStudentClassRequest=(_,callback)=>{watch=callback;return ()=>{};};
    await context.openStudentWorkspace(context.auth.currentUser);
    watch({status:'pending'});
    context.cancelStudentClassRequest=()=>new Promise((_,reject)=>fail=reject);
    const cancel=elements.get('studentCancelClassRequest').listeners.click();
    context.findStudentClass=async()=>({active:true});
    watch({status:'approved'});
    fail(Error('late'));await cancel;await new Promise(setImmediate);
    assert.equal(frame.hidden,false);
    assert.equal(elements.get('studentJoinStatus').textContent,'');
});
test('inactive student session ends before returning to login',async()=>{
 const {context,frame}=await fixture(),redirects=[];
 context.window.location.replace=url=>redirects.push(url);
 context.getDocFromServer=async()=>({data:()=>({role:'student',status:'inactive'})});
 context.signOut=async auth=>{auth.currentUser=null;await context.openStudentWorkspace(null);};
 await context.openStudentWorkspace(context.auth.currentUser);
 assert.equal(context.auth.currentUser,null);assert.equal(frame.hidden,true);
 assert.deepEqual(redirects,['login.html?reason=session-expired']);
});
test('failed maintenance sign-out stays locked and retry retains the reason',async()=>{
 const {context,frame,elements}=await fixture(),redirects=[];
 context.window.location.replace=url=>redirects.push(url);
 context.maintenanceActive=async()=>true;
 context.signOut=async()=>{throw Error('storage unavailable');};
 await context.openStudentWorkspace(context.auth.currentUser);
 assert.equal(frame.inert,true);assert.equal(frame.hidden,true);assert.deepEqual(redirects,[]);
 assert.ok([...elements.values()].some(el=>el.textContent?.includes('Could not sign out')));
 context.signOut=async auth=>{auth.currentUser=null;await context.openStudentWorkspace(null);};
 await context.openStudentWorkspace(context.auth.currentUser);
 assert.deepEqual(redirects,['login.html?reason=maintenance']);
});
