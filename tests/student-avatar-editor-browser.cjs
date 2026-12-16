const fs=require('fs'),path=require('path'),{runFixture}=require('./student-missing-features-browser.cjs');
const read=p=>fs.readFileSync(p,'utf8'),src=read('js/student-profile.js'),out=fs.mkdtempSync(path.resolve('build/profile-editor-'));
const css=['student','navy-gold-theme','student-layout','explorer-profile','student-expedition-polish'].map(n=>read('css/'+n+'.css').replace(/@import[^;]+;/g,'')).join('\n').replaceAll('../assets/landing/hero-coastal-dawn.webp','data:image/webp;base64,'+fs.readFileSync('assets/landing/hero-coastal-dawn.webp').toString('base64'));
const script=`
${src.slice(src.indexOf('export let studentAvatars'),src.indexOf('let latestIdentity')).replaceAll('export ','')}
${src.slice(src.indexOf('export function mountStudentProfile')).replaceAll('export ','')}
let profileSession,saved;
const noop=()=>{},syncStudentProfileOwner=noop,normalizeStudentTopbar=noop,normalizeStudentNavigation=noop,renderStudentIdentity=noop;
const auth={currentUser:{uid:'sample'}},db={},collection=noop,doc=noop,onSnapshot=()=>noop,watchStudentName=()=>noop,studentFullName=p=>p.firstName+' '+p.lastName,serverTimestamp=()=>123,saveStudentAppearance=async(a,b,v)=>saved=v;
const getDocsFromServer=async()=>({docs:${JSON.stringify(require('../data/avatar-catalog.json'))}.map(a=>({id:a.id,data:()=>a}))});
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
try{
 mountStudentProfile({firstName:'Maria',lastName:'Reyes',username:'maria_reyes',avatarId:'initials',profileSetupCompletedAt:123});
 await new Promise(r=>setTimeout(r,50));
 const trigger=document.getElementById('profileButton');trigger.click();
 const form=document.querySelector('#studentProfileForm'),save=form.querySelector('[type=submit]'),choice=form.querySelectorAll('.student-avatar-choice')[1];
 assert(form.closest('dialog').open&&save.disabled,'Saved state');
 choice.click();assert(!save.disabled&&form.querySelector('.profile-avatar-state').dataset.preview==='true','Preview');
 form.querySelector('.student-profile-cancel').click();trigger.click();assert(save.disabled,'Cancel');
 choice.isConnected&&choice.click();form.querySelectorAll('.student-avatar-choice')[1].click();save.click();await new Promise(r=>setTimeout(r,60));
 assert(saved.avatarId&&document.querySelector('.student-profile-saved-dialog').open,'Save');
 document.querySelector('.student-profile-saved-dialog button').click();await new Promise(r=>setTimeout(r,60));trigger.click();
 assert(form.scrollWidth<=form.clientWidth+1&&save.getBoundingClientRect().bottom<=innerHeight,'Overflow');
 await new Promise(r=>setTimeout(r,450));document.querySelector('output').textContent='PASS';
}catch(e){document.querySelector('output').textContent='FAIL '+e.message}
`;
(async()=>{for(const width of [1440,900,390]){
 const file=path.join(out,width+'.html');
 fs.writeFileSync(file,`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><body data-role="student" class="lakbay-theme authenticated ${width===900?'explorer-profile-page':''}"><button id="profileButton">My Profile</button><output hidden id="fixtureResult">RUNNING</output><script type="module">${script}</script>`);
 const result=await runFixture(file,width);console.log(file,result);if(result!=='PASS')process.exitCode=1;
}})();
