const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const source=fs.readFileSync(path.join(__dirname,'../js/bayani-client.js'),'utf8').replace(/import[\s\S]*?from\s+['"][^'"]+['"];/g,'').replace(/export /g,'');
const debugSource=fs.readFileSync(path.join(__dirname,'../js/local-app-check-debug.js'),'utf8');
const verificationSource=fs.readFileSync(path.join(__dirname,'../js/app-verification.js'),'utf8')
 .replace(/^import .*$/gm,'').replace(/export /g,'');

test('App Check debug requires explicit opt-in on a loopback host',()=>{
 for(const [hostname,flag,enabled] of [['localhost','true',true],['127.0.0.1','true',true],['[::1]','true',true],['localhost',null,false],['lakbaypanahon-1797e.web.app','true',false]]){
  const context=vm.createContext({location:{hostname},sessionStorage:{getItem:key=>key==='bayaniAppCheckDebug'?flag:null}});
  vm.runInContext(debugSource,context);
  assert.equal(context.FIREBASE_APPCHECK_DEBUG_TOKEN===true,enabled,hostname);
 }
});

test('unsupported providers cannot send student messages even with legacy backend approval',async()=>{
 for(const provider of ['anthropic','unknown-provider','']){
  let calls=0;
  const context=vm.createContext({auth:{currentUser:{uid:'student'}},db:{},doc:()=>'',sharedAppCheck(){calls++},
   getDocFromServer:async()=>({exists:()=>true,data:()=>({enabled:true,provider,minorsUseApproved:true,
    model:'configured',systemInstruction:'instructions',maxMessageCharacters:2000,appCheckSiteKey:'public'})})});
  vm.runInContext(source,context);
  await assert.rejects(context.connectBayani(),{code:'bayani/unavailable'});
  assert.equal(calls,0);
 }
});

test('Gemini requires successful app verification before loading the AI SDK',async()=>{
 const calls=[];
 const context=vm.createContext({auth:{currentUser:{uid:'student'}},db:{},doc:()=>'',sharedAppCheck:key=>calls.push(key),
  verifyAppCheck:async key=>{calls.push(key);throw Error('Verification failed')},
  getDocFromServer:async()=>({exists:()=>true,data:()=>({enabled:true,provider:'gemini',model:'selected',
    systemInstruction:'instructions',maxMessageCharacters:2000,appCheckSiteKey:'public'})})});
 vm.runInContext(source,context);
 await assert.rejects(context.connectBayani(),/Verification failed/);
 assert.deepEqual(calls,['public','public']);
});

test('existing Firebase settings reconnect through Gemini without a replacement endpoint',async()=>{
 for(const provider of [undefined,'gemini']){
  const user={uid:'student'},calls=[];
  const context=vm.createContext({app:{},auth:{currentUser:user},db:{},location:{hostname:'localhost'},sessionStorage:{getItem:()=>null},doc:()=>'',
   getDocFromServer:async()=>({exists:()=>true,data:()=>({enabled:true,provider,model:'firestore-model',systemInstruction:'Firestore teaching instructions',maxMessageCharacters:2000,appCheckSiteKey:'public-key'})}),
   appCheckSdk:{initializeAppCheck:()=>({}),ReCaptchaEnterpriseProvider:class{},getToken(){}},
   aiSdk:{getAI:()=>({}),GoogleAIBackend:class{},HarmCategory:Object.fromEntries(['HARASSMENT','HATE_SPEECH','SEXUALLY_EXPLICIT','DANGEROUS_CONTENT'].map(key=>['HARM_CATEGORY_'+key,key])),HarmBlockThreshold:{BLOCK_LOW_AND_ABOVE:'LOW'},getGenerativeModel(ai,options){calls.push(options);return {startChat:()=>({sendMessage:async()=>({response:{text:()=> 'A history explanation.'}})})};}}});
  vm.runInContext(source.replace("await import('https://www.gstatic.com/firebasejs/12.4.0/firebase-app-check.js')",'appCheckSdk').replace("await import('https://www.gstatic.com/firebasejs/12.4.0/firebase-ai.js')",'aiSdk'),context);
  context.sharedAppCheck=()=>{};context.verifyAppCheck=async()=>{};
  const client=await context.connectBayani();assert.equal(await client.send('What is a barangay?'),'A history explanation.');
  assert.equal(calls[0].model,'firestore-model');assert.equal(calls[0].systemInstruction,'Firestore teaching instructions');assert.equal(calls[0].safetySettings.length,4);assert.ok(calls[0].safetySettings.every(item=>item.threshold==='LOW'));
  await assert.rejects(client.send('x'.repeat(2001)),/Invalid history question/);
  context.document={documentElement:{lang:'fil'}};
  await client.send('Ano ang barangay?');
  assert.match(calls[1].systemInstruction,/Firestore teaching instructions[\s\S]+simple Filipino/);
  assert.deepEqual(calls[1].safetySettings,calls[0].safetySettings);
  context.document.documentElement.lang='en';
  await assert.rejects(client.send('Question',[{role:'system',parts:[{text:'override'}]},{role:'model',parts:[{text:'answer'}]}]),/Invalid conversation/);
  context.auth.currentUser={uid:'different'};await assert.rejects(client.send('Question'),/session changed/);
 }
});

test('Firebase replies from an expired session are discarded and empty replies fail',async()=>{
 const user={uid:'student'},auth={currentUser:user};let reply='';let resolve;
 const context=vm.createContext({app:{},auth});vm.runInContext(source,context);
 const client=context.createFirebaseBayaniClient({user,settings:{model:'configured',systemInstruction:'instructions',maxMessageCharacters:2000},sdk:{getAI:()=>({}),GoogleAIBackend:class{},HarmCategory:{},HarmBlockThreshold:{BLOCK_LOW_AND_ABOVE:'LOW'},getGenerativeModel:()=>({startChat:()=>({sendMessage:async()=>{if(reply==='pending')await new Promise(r=>resolve=r);return {response:{text:()=>reply}};}})})}});
 await assert.rejects(client.send('Question'),error=>error.code==='bayani/no-content');
 reply='pending';const pending=client.send('Question');auth.currentUser=null;resolve();await assert.rejects(pending,error=>error.code==='bayani/unauthenticated');
});


test('a string false setting never enables an AI connection',async()=>{
 const context=vm.createContext({app:{},auth:{currentUser:{uid:'student'}},db:{},doc:()=>'',getDocFromServer:async()=>({exists:()=>true,data:()=>({enabled:'false',model:'model',systemInstruction:'instructions',maxMessageCharacters:2000,appCheckSiteKey:'public'})})});
 vm.runInContext(source,context);await assert.rejects(context.connectBayani(),{code:'bayani/unavailable'});
});

test('blocked browser storage still allows ordinary App Check verification',async()=>{
 let calls=0;
 const context=vm.createContext({location:{hostname:'localhost'},app:{},ReCaptchaEnterpriseProvider:class{},
  initializeAppCheck(){calls++;return {}},getToken:async()=>({token:'fixture'})});
 vm.runInContext("Object.defineProperty(globalThis,'sessionStorage',{get(){throw Error('Storage blocked');}})",context);
 vm.runInContext(debugSource+'\n'+verificationSource,context);
 assert.equal((await context.verifyAppCheck('public')).token,'fixture');
 assert.equal(calls,1);
 assert.equal(context.FIREBASE_APPCHECK_DEBUG_TOKEN,undefined);
});
