const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../js/student-language-core.js'));
const core = import('data:text/javascript;base64,'+source.toString('base64'));
const student = (uid,preferredLanguage) => ({user:{uid},profile:{role:'student',status:'active',preferredLanguage}});
const words = {
    step:{en:'Step {number} of {total}',fil:'Hakbang {number} sa {total}'},
    greeting:{en:'Hello, {name}!',fil:'Kumusta, {name}!'},
    incomplete:{en:'Points {count}',fil:'Puntos'},
    empty:{en:'Start',fil:'  '},
    missing:{en:'Back'}
};

test('Filipino preserves names and zero counts and falls back to English per message',async()=>{
    const {translate}=await core;
    const text=(key,data)=>translate(words,'fil',key,data);
    assert.equal(text('step',{number:0,total:4}),'Hakbang 0 sa 4');
    assert.equal(text('greeting',{name:'Ana {name}'}),'Kumusta, Ana {name}!');
    assert.equal(text('missing'),'Back');
    assert.equal(text('empty'),'Start');
    assert.equal(text('incomplete',{count:0}),'Points 0');
    assert.equal(translate(words,'unknown','greeting',{name:'Ana'}),'Hello, Ana!');
    assert.throws(()=>text('step',{number:1}),/Missing value/);
    assert.throws(()=>text('unknown'),/Missing English/);
});

test('account preference follows a returning student, isolated from other users',async()=>{
    const {createStudentLanguage}=await core;
    const store=new Map();
    const open=()=>createStudentLanguage(async (uid,code)=>store.set(uid,code));
    const first=open(),events=[];
    const stop=first.subscribe(code=>events.push(code));
    first.connect(student('a'));
    assert.equal(first.current(),'en');
    assert.equal(store.size,0);
    await first.save('fil');
    assert.equal(first.text(words,'step',{number:1,total:3}),'Hakbang 1 sa 3');
    stop();
    assert.deepEqual(events,['en','en','fil']);
    first.connect(null);
    assert.equal(first.current(),'en');
    await assert.rejects(first.save('fil'),/verified student/);
    first.connect(student('b','unexpected'));
    assert.equal(first.current(),'en');
    const second=open();
    second.connect(student('a',store.get('a')));
    assert.equal(second.current(),'fil');
    await second.save('en');
    assert.equal(store.get('a'),'en');
    assert.equal(store.has('b'),false);
});

test('failed writes, invalid choices and late responses cannot change the active preference',async()=>{
    const {createStudentLanguage}=await core;
    const gate=Promise.withResolvers();
    const owner=createStudentLanguage((uid)=>uid==='a'?gate.promise:Promise.reject(Error('offline')));
    owner.connect(student('a'));
    await assert.rejects(owner.save('toString'),RangeError);
    const pending=owner.save('fil');
    assert.equal(owner.current(),'en');
    await assert.rejects(owner.save('en'),/in progress/);
    owner.connect(student('b'));
    gate.resolve();
    await assert.rejects(pending,/session changed/);
    await assert.rejects(owner.save('fil'),/offline/);
    assert.equal(owner.current(),'en');
    for (const [role,status] of [['teacher','active'],['student','inactive']]){
        owner.connect({user:{uid:'b'},profile:{role,status,preferredLanguage:'fil'}});
        assert.equal(owner.current(),'en');
        await assert.rejects(owner.save('fil'),/verified student/);
    }
});

test('settings connects the verified profile and writes only its language through Firestore',async()=>{
    const html=fs.readFileSync(require.resolve('../pages/settings.html'),'utf8');
    assert.match(html,/src="\.\.\/js\/student-language\.js"/);
    const moduleUrl=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
    const fixture=moduleUrl(`
        export const auth={currentUser:{uid:'one'}}, db={}, writes=[];
        export let connect;
        export function onVerifiedStudentChange(fn){connect=fn;}
        export function doc(_,collection,id){return collection+'/'+id}
        export async function runTransaction(_,fn){return fn({update:(path,data)=>writes.push([path,data])})}
    `);
    const code=fs.readFileSync(require.resolve('../js/student-language.js'),'utf8')
        .replaceAll('./student-language-core.js',moduleUrl(source))
        .replaceAll('./firebase-config.js',fixture)
        .replaceAll('./auth-guard.js',fixture)
        .replace(/https:[^']+firebase-firestore\.js/,fixture);
    const api=await import(moduleUrl(code));
    const session=await import(fixture);
    session.connect(student('one','fil'));
    assert.equal(api.getStudentLanguage(),'fil');
    await api.saveStudentLanguage('en');
    assert.deepEqual(session.writes,[['users/one',{preferredLanguage:'en'}]]);
    session.auth.currentUser={uid:'two'};
    await assert.rejects(api.saveStudentLanguage('fil'),/session changed/);
    assert.equal(session.writes.length,1);
});
