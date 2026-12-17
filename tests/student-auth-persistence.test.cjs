const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'../js/auth-ui.js'),'utf8')
    .replace(/import[\s\S]*?from\s+"[^"]+";/g,'');

function element(value='') {
    const handlers=new Map();
    return {value,checked:false,disabled:false,hidden:false,textContent:'',innerHTML:'',
        classList:{add(){},remove(){}},
        addEventListener(type,callback){handlers.set(type,callback);},
        trigger(type){return handlers.get(type)?.({preventDefault(){}});}};
}
function fixture({register=false,remember=false}={}) {
    const elements=new Map();
    const field=(id,value='')=>{const item=element(value);elements.set(id,item);return item;};
    const button=element(),form=field(register?'studentRegisterForm':'loginForm');
    form.querySelector=()=>button;
    form.reportValidity=()=>true;
    form.reset=()=>{form.resetCount=(form.resetCount||0)+1;};
    if(register){
        for(const [id,value]of Object.entries({firstName:' Ana ',middleName:'',lastName:' Cruz ',studentEmail:'student@example.com',studentPassword:'secret123',studentConfirmPassword:'secret123'}))field(id,value);
        field('studentTerms').checked=true;
        field('studentRegisterMessage');field('studentRegistrationContinue').hidden=true;
    } else {
        field('loginEmail','student@example.com');field('loginPassword','secret123');
        field('rememberMe').checked=remember;field('loginMessage');
    }
    const calls=[],profiles=new Map(),auth={currentUser:null},local={kind:'LOCAL'},session={kind:'SESSION'};
    const state={gate:null,persistenceFails:false,loginProfile:{role:'student',status:'active'},profileError:null,profileGate:null};
    const window={location:{href:''}};window.self=window;window.top=window;
    const context=vm.createContext({URLSearchParams,watchMaintenance(){},showMaintenanceLogin(){},maintenanceActive:async()=>false,auth,db:{},window,console:{log(){},error(){}},
        document:{getElementById:id=>elements.get(id)||null,querySelectorAll:()=>[],addEventListener(type,callback){if(type==='DOMContentLoaded')callback();}},
        browserLocalPersistence:local,browserSessionPersistence:session,
        setPersistence:async(instance,persistence)=>{
            assert.equal(instance,auth);calls.push(['persistence',persistence.kind]);
            if(state.gate)await state.gate;
            if(state.persistenceFails)throw Object.assign(Error('Private storage detail'),{code:'auth/web-storage-unsupported'});
        },
        signInWithEmailAndPassword:async(instance,email,password)=>{calls.push(['signIn',email,password]);auth.currentUser={uid:'student',email,emailVerified:true};return{user:auth.currentUser};},
        createUserWithEmailAndPassword:async(instance,email,password)=>{calls.push(['create',email,password]);auth.currentUser={uid:'student',email};return{user:auth.currentUser};},
        signOut:async()=>{calls.push(['signOut']);auth.currentUser=null;},
        doc:(_,collection,id)=>collection+'/'+id,
        getDoc:async()=>{throw Error('Cache-capable account access read used.');},
        getDocFromServer:async ref=>{
            if(register)return{exists:()=>profiles.has(ref),data:()=>profiles.get(ref)};
            calls.push(['profile',ref]);if(ref.startsWith('teacherApplications/'))return{exists:()=>state.applicationProfile!==null,data:()=>state.applicationProfile===undefined?{status:'approved',revision:1,emailVerified:true,email:auth.currentUser.email}:state.applicationProfile};if(state.profileGate)await state.profileGate;if(state.profileError)throw state.profileError;
            return{exists:()=>state.loginProfile!==null,data:()=>state.loginProfile};
        },
        setDoc:async(ref,data)=>{calls.push(['save',ref]);profiles.set(ref,data);},
        serverTimestamp:()=>123
    });
    vm.runInContext(source,context);
    return {calls,auth,state,window,form,button,elements,profiles,
        submit:()=>form.trigger('submit'),
        message:()=>elements.get(register?'studentRegisterMessage':'loginMessage').textContent};
}
const tick=async()=>{for(let i=0;i<4;i++)await Promise.resolve();};

test('unchecked Remember me waits for SESSION persistence and blocks duplicate sign-in',async()=>{
    const f=fixture();let release;f.state.gate=new Promise(resolve=>release=resolve);
    const pending=f.submit();await tick();
    assert.deepEqual(f.calls,[['persistence','SESSION']]);
    assert.equal(f.button.disabled,true);
    await f.submit();assert.equal(f.calls.length,1);
    release();await pending;
    assert.deepEqual(f.calls.map(call=>call[0]),['persistence','signIn','profile']);
    assert.equal(f.window.location.href,'student-shell.html');
    assert.equal(f.button.disabled,false);
});

test('checked Remember me selects LOCAL persistence before sign-in',async()=>{
    const f=fixture({remember:true});await f.submit();
    assert.deepEqual(f.calls[0],['persistence','LOCAL']);
    assert.equal(f.calls[1][0],'signIn');
});

test('failed login persistence authenticates nobody, hides storage details and permits retry',async()=>{
    const f=fixture({remember:true});f.state.persistenceFails=true;await f.submit();
    assert.deepEqual(f.calls,[['persistence','LOCAL']]);
    assert.equal(f.auth.currentUser,null);
    assert.equal(f.window.location.href,'');
    assert.equal(f.button.disabled,false);
    assert.match(f.message(),/could not apply your sign-in choice/);
    assert.doesNotMatch(f.message(),/Private|web-storage/);
    assert.equal(f.elements.get('loginEmail').value,'student@example.com');
    f.state.persistenceFails=false;f.elements.get('rememberMe').checked=false;await f.submit();
    assert.deepEqual(f.calls[1],['persistence','SESSION']);
    assert.equal(f.calls.filter(call=>call[0]==='signIn').length,1);
    assert.equal(f.window.location.href,'student-shell.html');
});

// Username signup reserves a retry key before sending the server request.
function signupFixture(){
 const src=fs.readFileSync(path.join(__dirname,'../js/student-username-signup.js'),'utf8');
 const fields={value:'sample'},calls=[];
 const ctx=vm.createContext({calls,submit:{},validateAnswers(){},password:fields,confirmation:fields,username:fields,email:fields,question:fields,answer:fields,byId:()=>fields,
  form:{reportValidity:()=>true,addEventListener(_,fn){this.send=()=>fn({preventDefault(){}});},reset(){calls.push('reset');}},
  storageKey:'register',registrationKey:null,crypto:{randomUUID:()=>'unique-key'},
  studentTabStorage:{getItem(){},setItem(_,key){calls.push(key);},removeItem(){calls.push('clear');}},
  message(text){calls.push(text);},window:{location:{replace:url=>calls.push(url)}},
  client:{studentAccessRequest:async data=>calls.push('register '+data.registrationKey)}});
 vm.runInContext(src.slice(src.indexOf("form.addEventListener('submit'"),src.indexOf("window.addEventListener('pagehide'")).replace("await import('./student-access-client.js')","client"),ctx);
 return ctx;
}
test('signup reserves the retry key before registration and prevents duplicate submissions',async()=>{
 const ctx=signupFixture();let release;
 ctx.client.studentAccessRequest=data=>new Promise(resolve=>{ctx.calls.push('register '+data.registrationKey);release=resolve;});
 const pending=ctx.form.send();await ctx.form.send();await tick();
 assert.deepEqual(ctx.calls.slice(1),['unique-key','register unique-key']);
 release();await pending;
 assert.deepEqual(ctx.calls.slice(-3),['clear','reset','login.html?reason=student-account-created']);
});
test('failed signup key persistence sends no request and permits retry without exposing details',async()=>{
 const ctx=signupFixture(),save=ctx.studentTabStorage.setItem;
 ctx.studentTabStorage.setItem=()=>{throw Error('Private storage detail');};
 await ctx.form.send();assert.equal(ctx.submit.disabled,false);
 assert.doesNotMatch(ctx.calls.join(' '),/Private|register unique-key|reset/);
 ctx.studentTabStorage.setItem=save;await ctx.form.send();
 assert.equal(ctx.calls.filter(value=>value==='register unique-key').length,1);
});


for(const role of ['student','teacher','admin'])test('fresh login routes active '+role+' correctly',async()=>{
 const f=fixture();f.state.loginProfile={role,status:'active',teacherVerifiedRevision:1,email:'student@example.com'};await f.submit();assert.equal(f.window.location.href,role==='student'?'student-shell.html':role+'-dashboard.html');
});
for(const profile of [{role:'teacher',status:'inactive'},{role:'student',status:'inactive'},null])test('fresh login refuses '+JSON.stringify(profile),async()=>{
 const f=fixture();f.state.loginProfile=profile;await f.submit();assert.equal(f.window.location.href,'');assert.equal(f.auth.currentUser,null);assert.equal(f.calls.at(-1)[0],'signOut');
});
test('pending teachers sign in to their application portal',async()=>{const f=fixture();f.state.loginProfile={role:'teacher',status:'pending'};await f.submit();assert.equal(f.window.location.href,'teacher-application.html');assert.notEqual(f.auth.currentUser,null);});
test('unavailable server access check does not authorize from a cached profile and permits retry',async()=>{
 const f=fixture();f.state.profileError=Object.assign(Error('Offline'),{code:'unavailable'});await f.submit();assert.equal(f.window.location.href,'');assert.match(f.message(),/current account access/);assert.equal(f.button.disabled,false);
 f.state.profileError=null;f.elements.get('loginPassword').value='secret123';await f.submit();assert.equal(f.window.location.href,'student-shell.html');
});
test('late login profile response cannot redirect a changed session',async()=>{
 const f=fixture();let release;f.state.profileGate=new Promise(r=>release=r);const pending=f.submit();await tick();f.auth.currentUser={uid:'other'};release();await pending;assert.equal(f.window.location.href,'');assert.equal(f.auth.currentUser.uid,'other');assert.match(f.message(),/session changed/);
});

for(const application of [null,{status:'submitted',revision:1},{status:'needs_changes',revision:1},{status:'approved',revision:2}])test('active teacher returns to setup when approval is missing, pending or stale: '+JSON.stringify(application),async()=>{
 const f=fixture();f.state.loginProfile={role:'teacher',status:'active',teacherVerifiedRevision:1};f.state.applicationProfile=application;await f.submit();assert.equal(f.window.location.href,'teacher-application.html');assert.equal(f.auth.currentUser.uid,'student');
});
test('login cannot replace an account restored during persistence setup',async()=>{
 const f=fixture();let release;f.state.gate=new Promise(resolve=>release=resolve);
 const pending=f.submit();await tick();const restored={uid:'other'};f.auth.currentUser=restored;
 release();await pending;
 assert.equal(f.auth.currentUser,restored);assert.deepEqual(f.calls,[['persistence','SESSION']]);
 assert.match(f.message(),/session changed/);assert.equal(f.button.disabled,false);
});
for(const revision of [-1,'1',1.5])test('invalid teacher approval revision stays in setup '+JSON.stringify(revision),async()=>{
 const f=fixture();f.state.loginProfile={role:'teacher',status:'active',teacherVerifiedRevision:revision,email:'teacher@example.com'};
 f.state.applicationProfile={status:'approved',revision,emailVerified:true,email:'teacher@example.com'};
 await f.submit();assert.equal(f.window.location.href,'teacher-application.html');
 assert.equal(f.calls.some(call=>call[1]==='teacherApplications/student'),false);
});
