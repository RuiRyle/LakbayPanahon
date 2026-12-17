const fs=require('fs'),path=require('path'),os=require('os'),{pathToFileURL}=require('url');
const {runFixture}=require('./student-missing-features-browser.cjs');const root=path.resolve(__dirname,'..'),out=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-atlas-'));
const source=f=>fs.readFileSync(path.join(root,'js',f),'utf8').replace(/import[\s\S]*?from\s+['"][^'"]+['"];?/g,'').replace(/export /g,'');
const catalog=require('../functions/audit-student-handoff.cjs').catalog().snapshot.collections;
const localization=require('./student-interface-source.cjs');
const script=`
const setLanguage=(()=>{
${localization}
return applyStudentInterface;})();
const auth={currentUser:{uid:'student'}},db={},listeners=[];const data=${JSON.stringify({eras:catalog.eras,chapters:catalog.chapters,studentChapterProgress:[]})};
const limit=()=>({field:"userId",value:"student"}),onAuthStateChanged=(_,fn)=>{listeners.push(fn);queueMicrotask(()=>fn(auth.currentUser));},collection=(_,name)=>({name}),where=(field,op,value)=>({field,value}),query=(ref,...filters)=>({...ref,filters}),instructionalSnapshot=(_,fn)=>fn();
const getDocs=async ref=>{const values=(data[ref.name]||[]).filter(row=>(ref.filters||[]).every(f=>row[f.field]===f.value));const docs=values.map(row=>({id:row.id||row.chapterId,data:()=>row}));return {metadata:{fromCache:false},docs,size:docs.length,empty:!docs.length,forEach:fn=>docs.forEach(fn)};};
${source('chapters.js')}
${source('expedition-atlas.js')}
const tick=()=>new Promise(r=>setTimeout(r,100)),checks=[],check=(v,m)=>{if(!v)throw Error(m);checks.push(m);};
(async()=>{document.body.classList.remove('auth-checking');document.body.classList.add('authenticated');await tick();await tick();
check(cards.querySelectorAll('.era-card').length===4,'All active eras retained');const islands=()=>[...atlas.querySelectorAll('.atlas-island')];
check(islands().length===4&&cards.hasAttribute('inert'),'All four islands replace the fallback list');
const current=atlas.querySelector('a[aria-current=step]');
check(current.href.includes('era.html?era=early-philippine-communities'),'First era link');
check(current.querySelector('.atlas-island-status').textContent==='Start Exploring','First visit');
check(current.querySelector('progress').value===0,'Fresh progress');
check(islands().every(i=>i.querySelector('.atlas-island-art').src.includes('/assets/atlas/')),'Island art');
setLanguage('fil');await tick();
check(current.querySelector('.atlas-island-status').textContent==='Simulan'&&current.querySelector('strong').textContent==='Pilipinas Bago ang Pananakop','Filipino island');
check(document.documentElement.scrollWidth<=innerWidth+1,'Filipino map fits');
for(const locked of islands().slice(1)){
 check(locked.tagName==='BUTTON'&&locked.dataset.state==='locked','Locked island cannot open a lesson');
 locked.click();await tick();
 check(content.querySelector('h3').textContent==='Paano mabubuksan ang islang ito?'&&content.querySelector('a').textContent.includes('Panahon 1'),'Localized unlock dialog');
 check(dialog.open&&content.querySelector('ol li')&&content.querySelector('ul li'),'Unlock requirements and chapter preview');
 check(content.querySelectorAll('a').length===1&&content.querySelector('a').href===current.href,'Only current island is linked');
 content.querySelector('.unlock-actions button').click();check(!dialog.open,'Preview closes');
}
setLanguage('en');check(current.querySelector('.atlas-island-status').textContent==='Start Exploring','Restore language');
const completedEra=data.eras.find(era=>era.id==='early-philippine-communities');for(const c of data.chapters.filter(ch=>ch.eraId===completedEra.id&&ch.status==='active'))data.studentChapterProgress.push({id:c.id,userId:'student',chapterId:c.id,completed:true});await loadEras();await loadAtlas(auth.currentUser);await tick();
check(islands()[0].dataset.state==='complete'&&islands()[0].querySelector('.atlas-island-status').textContent==='Revisit','Completed island offers review');
check(islands()[1].matches('a[aria-current=step]')&&islands()[1].querySelector('.atlas-island-status').textContent==='Continue','Next island available');
data.studentChapterProgress=[];await loadEras();await loadAtlas(auth.currentUser);await tick();
check(document.documentElement.scrollWidth<=innerWidth+1,'No horizontal page overflow');await new Promise(r=>setTimeout(r,600));document.getElementById('fixtureResult').textContent='PASS: '+checks.length+' atlas checks at '+innerWidth+'px';})().catch(e=>document.getElementById('fixtureResult').textContent='FAIL: '+e.stack);
`;
(async()=>{for(const width of [1920,1440,768,390]){let html=fs.readFileSync('pages/chapters.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');html=html.replace(/<link\b[^>]*href="([^"]+\.css)"[^>]*>/g,(_,href)=>{const f=path.resolve('pages',href);return '<style>'+fs.readFileSync(f,'utf8').replace(/url\(['"]?([^)'"\s]+)['"]?\)/g,(all,url)=>url.startsWith('data:')?all:'url("'+pathToFileURL(path.resolve(path.dirname(f),url)).href+'")')+'</style>';});html=html.replace('<head>','<head><base href="'+pathToFileURL(path.resolve('pages')).href+'/">').replace('</body>','<output id="fixtureResult">RUNNING</output><script type="module">'+script+'</script></body>');const file=path.join(out,'atlas-'+width+'.html');fs.writeFileSync(file,html);const result=await runFixture(file,width);console.log(result);if(!result?.startsWith('PASS:'))process.exitCode=1;}console.log('Screenshots: '+out);})().catch(e=>{console.error(e);process.exitCode=1;});
