const fs=require('fs'),path=require('path'),{runFixture}=require('./student-missing-features-browser.cjs');
const read=p=>fs.readFileSync(p,'utf8'),src=read('js/teacher-workspace.js'),page=read('pages/teacher-classes.html');
const out=fs.mkdtempSync(path.resolve('build/create-class-'));
function part(a,b){const i=src.indexOf(a),j=src.indexOf(b,i);if(i<0||j<i)throw Error(a);return src.slice(i,j);}
const css=['navy-gold-theme','teacher-workspace','workspace-ui'].map(n=>read('css/'+n+'.css').replace(/@import[^;]+;/g,'')).join('\n').replaceAll('../assets/landing/hero-coastal-dawn.webp','data:image/webp;base64,'+fs.readFileSync('assets/landing/hero-coastal-dawn.webp').toString('base64'));
const script=`try{
const $=id=>document.getElementById(id),classCreation=document.querySelector('details'),directoryHeader=document.querySelector('header'),planLimitReached=()=>false,rememberEdits=()=>{};
${read('js/teacher-class-policy.js').split('export function invitationCode')[0].replaceAll('export ','')}
${part('function node(tag,','const statusActions=')}
${part("const newSectionInput =","const invitationSummary=")}
${part("const panel = node('section', null, null, 'directory-create-panel');","const limitNotice=node(")}
create.click();
if(innerWidth<500&&preview.getBoundingClientRect().top<=newSectionInput.getBoundingClientRect().bottom)throw Error('mobile stacking');
if(panel.hidden||document.activeElement!==newSectionInput)throw Error('open');
function type(v){newSectionInput.value=v;newSectionInput.dispatchEvent(new Event('input',{bubbles:true}));}
type('Grade 5 - Sampaguita');if(!error.textContent)throw Error('validation');
type('W'.repeat(90));if(panel.scrollWidth>panel.clientWidth+1)throw Error('overflow');
actions.querySelector('button').click();if(!panel.hidden||newSectionInput.value||document.activeElement!==create)throw Error('cancel');
create.click();await Promise.resolve();type('Sampaguita');
if(name.textContent!=='Grade 5 - Sampaguita'||error.textContent)throw Error('class name');
await new Promise(resolve=>setTimeout(resolve,400));
$('fixtureResult').textContent='PASS';
}catch(e){document.getElementById('fixtureResult').textContent='FAIL '+e.message}`;
(async()=>{for(const width of [1200,768,390]){
const file=path.join(out,width+'.html');
fs.writeFileSync(file,`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><body data-role="teacher" class="lakbay-theme teacher-workspace classroom-directory-page authenticated"><main id="teacher-main" style="padding:14px;margin:0"><header></header>${page.match(/<details><summary>Create a class[^]*?<\/details>/)[0]}</main><output id="fixtureResult" hidden>RUNNING</output><script type="module">${script}</script>`);
const result=await runFixture(file,width);console.log(file,result);if(result!=='PASS')process.exitCode=1;}})();
