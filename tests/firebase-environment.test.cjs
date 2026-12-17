const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../js/firebase-config.js'),'utf8').replace(/import[\s\S]*?from\s*['"][^'"]+['"];?/g,'').replace(/export \{[^}]+\};/g,'');
function run(environment,hostname='localhost'){
 const calls=[];const scope=vm.createContext({firebaseEnvironment:environment,location:{hostname},initializeExplorationPreview(){},initializeApp:options=>{calls.push(['app',options.projectId]);return{options};},getAuth:()=>({}),getFirestore:()=>({}),initializeFirestore:(_,options)=>{assert.equal(options.experimentalForceLongPolling,true);return{};},getFunctions:(_,region)=>{assert.equal(region,'asia-southeast1');return{};},connectAuthEmulator:(_,url)=>calls.push(['auth',url]),connectFirestoreEmulator:(_,host,port)=>calls.push(['firestore',host,port]),connectFunctionsEmulator:(_,host,port)=>calls.push(['functions',host,port]),document:{readyState:'loading',addEventListener(){}}});
 vm.runInContext(source,scope);return calls;
}
test('normal pages use the main project even on localhost',()=>{
 const calls=run(null);assert.deepEqual(calls,[['app','lakbaypanahon-1797e']]);
});
test('dedicated emulator config routes core SDK services to loopback demo endpoints',()=>{
 const calls=run({mode:'emulator',projectId:'demo-lakbay-local'});assert.deepEqual(calls,[['app','demo-lakbay-local'],['auth','http://127.0.0.1:9099'],['firestore','127.0.0.1',8180],['functions','127.0.0.1',5001]]);
});

test('callable clients reuse the configured service without reconnecting',()=>{
 const source=fs.readFileSync(require.resolve('../js/firebase-functions.js'),'utf8');
 assert.ok(source.includes("export { functions } from './firebase-config.js'"));
 assert.doesNotMatch(source,/connectFunctionsEmulator|getFunctions/);
});
test('emulator opt-in fails closed on a hosted domain or unexpected project',()=>{
 assert.throws(()=>run({mode:'emulator',projectId:'demo-lakbay-local'},'example.com'),/restricted/);
 assert.throws(()=>run({mode:'emulator',projectId:'lakbaypanahon-1797e'}),/restricted/);
});
