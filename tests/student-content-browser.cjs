const fs=require('fs'),path=require('path'),os=require('os');
const {runFixture}=require('./student-missing-features-browser.cjs');
const {compile}=require('../scripts/compile-filipino-content.cjs');
const output=fs.mkdtempSync(path.join(os.tmpdir(),'lp-fil-'));
const catalog=compile([{source:'Archipelago',fil:'Kapuluan',reviewed:true},{source:'A map',fil:'Isang mapa'}]);
const renderer=fs.readFileSync('js/student-content-language.js','utf8').replace(/^export /gm,'');
const ui=require('./student-interface-source.cjs').replace("import('./student-content-language.js')",'Promise.resolve({mountLearningLanguage})').replace("import('./learning-fil.js')",'Promise.resolve({default:catalog})');
async function run(){
 for(const [page,id] of [['story','storyText'],['quiz','questionText'],['practice','practiceQuestion'],['chapter-challenge','challengeQuestionText']]){
 let html=fs.readFileSync('pages/'+page+'.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 const css=[...html.matchAll(/href="\.\.\/css\/([^"?]+)(?:\?[^"]*)?"/g)].map(m=>fs.readFileSync('css/'+m[1],'utf8').replace(/@import[^;]+;/g,'')).join('\n');
 html=html.replace(/<link\b[^>]*>/gi,'').replace('</head>',()=>'<style>'+css+'</style></head>');
 const script=`
 const catalog=${JSON.stringify(catalog)};
 const mountLearningLanguage=(()=>{
${renderer}
return mountLearningLanguage;})();
 ${ui}
 const result=document.getElementById('fixtureResult');
 const wait=async f=>{for(let i=0;i<50;i++){if(f())return;await new Promise(r=>setTimeout(r,30))}throw Error(String(f))};
 try{
 document.body.classList.remove('auth-checking');document.body.classList.add('authenticated');
 const main=document.querySelector('#student-main,.chapter-challenge-page');
 let target=document.getElementById('${id}');
 if(!target){target=document.createElement('h2');target.id='${id}';main.append(target)}
 for(let el=target;el&&el!==main;el=el.parentElement){el.hidden=false;el.style.display='block'}
 target.innerHTML='<span lang="en" translate="no">Archipelago</span>';
 const label=target.firstChild;
 const pick=document.createElement('select');pick.innerHTML='<option value="A">A map</option>';target.after(pick);
 const segmented=['quiz','chapter-challenge'].includes('${page}');
 const control=()=>main.querySelector(segmented?'.assessment-language-options button:last-child':'.learning-language-tools button');
 const english=()=>main.querySelector('.assessment-language-options button:first-child');
 if(segmented){
   applyStudentInterface('en');
   await wait(()=>english()?.getAttribute('aria-pressed')==='true');
   if(label.textContent!=='Archipelago')throw Error('English default changed');
   control().click();await wait(()=>label.textContent==='Kapuluan');
   english().click();await wait(()=>label.textContent==='Archipelago');
 }
 applyStudentInterface('fil');
 await wait(()=>label.textContent==='Kapuluan'&&control()?.textContent===(segmented?'Filipino':'Basahin sa Filipino'));
 if(pick.selectedOptions[0].textContent!=='A map')throw Error('Draft shown automatically');
 const box=control().getBoundingClientRect();if(!box.width||box.left<0||box.right>innerWidth+1)throw Error('Hidden or clipped control '+JSON.stringify(box));
 control().click();await wait(()=>pick.selectedOptions[0].textContent==='Isang mapa');
 if(pick.value!=='A')throw Error('Answer changed');
 if(segmented && control().getAttribute('aria-pressed')!=='true')throw Error('Missing Filipino selection');
 (segmented?english():control()).click();await wait(()=>label.textContent==='Archipelago');
 if(segmented && (english().getAttribute('aria-pressed')!=='true'||pick.value!=='A'))throw Error('English selection or answer changed');
 control().click();await wait(()=>label.textContent==='Kapuluan');
 label.textContent='Unlisted content';await new Promise(r=>setTimeout(r,70));
 if(label.textContent!=='Unlisted content')throw Error('Stale translation');
 applyStudentInterface('en');await wait(()=>(segmented?english()?.getAttribute('aria-pressed')==='true':!control())&&pick.selectedOptions[0].textContent==='A map');
 result.textContent='PASS: ${page} '+innerWidth;
 }catch(e){result.textContent='FAIL: ${page} '+e.message}
 `;
 const file=path.join(output,page+'.html');
 fs.writeFileSync(file,html.replace('</body>',()=>'<output id="fixtureResult">RUNNING</output><script type="module">'+script+'</script></body>'));
 for(const width of [390,1440]){const r=await runFixture(file,width);console.log(r);if(!r?.startsWith('PASS:'))process.exitCode=1}
 }
}
run().catch(e=>{console.error(e);process.exitCode=1});
