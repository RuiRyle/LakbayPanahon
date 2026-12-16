// Run the map renderer with isolated progress records, without signing in or writing to Firebase.
const fs=require('node:fs'),path=require('node:path');
const {runFixture}=require('./student-missing-features-browser.cjs');
const out=fs.mkdtempSync(path.resolve('build/atlas-states-'));
const atlasSource=fs.readFileSync('js/expedition-atlas.js','utf8');
const render=atlasSource.slice(atlasSource.indexOf('const atlas='),atlasSource.indexOf('let queued='));
const script=`
const auth={currentUser:{uid:'browser-test'}},db={},collection=(_,name)=>name,query=name=>name,where=()=>{},limit=()=>{};
let saved='';
const getDocs=async name=>({empty:saved!==name,metadata:{fromCache:saved==='offline'}});
${render}
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
try {
 const eras=[1,2].map(order=>({order,id:'era'+order,status:'active',title:'Island '+order}));
 const chapters=['a','b','c'].map((id,i)=>({id,status:'active',eraId:i===2?'era2':'era1'}));
 catalog={uid:auth.currentUser.uid,eras,chapters,completed:new Set(),started:null};
 for(const era of eras){
  const card=node('div','','era-card');
  card.dataset.eraId=era.id;card.dataset.locked=String(era.order===2);
  const action=node('a','','era-button');action.href='era.html?era='+era.id;
  card.append(action);cards.append(card);
 }
 const active=()=>atlas.querySelector('[aria-current=step]');
 const status=()=>active().querySelector('.atlas-island-status').textContent;
 enhance();
 await checkFirstVisit(catalog);
 check(status()==='Start Exploring','New student action');
 check(active().querySelector('.atlas-island-marker').textContent==='You are here','Location marker');
 check(!atlas.querySelector('[data-state=locked] progress'),'No progress on locked islands');
 for(saved of ['studentLearningDrafts','studentProgress','studentQuizAttempts']){
  await checkFirstVisit(catalog);check(status()==='Continue','Saved '+saved);
 }
 saved='offline';catalog.started=null;await checkFirstVisit(catalog);
 check(status()==='Explore','Unknown history fallback');
 catalog.started=true;catalog.completed.add('a');enhance();
 const meter=active().querySelector('progress');
 check(meter.value===1&&meter.max===2,'Partial chapter progress');
 document.body.classList.add('lakbay-reduce-motion');
 catalog.completed.add('b');cards.lastChild.dataset.locked='false';enhance();
 const finished=atlas.querySelector('[data-state=complete]');
 check(finished.querySelector('.atlas-island-marker').textContent==='Complete','Completion badge');
 check(finished.querySelector('.atlas-island-status').textContent==='Revisit','Completed era link');
 check(active().href.endsWith('era=era2')&&status()==='Continue','Next unlocked island');
 check(getComputedStyle(active().querySelector('.atlas-island-marker'),'::before').animationName==='none','Reduced motion');
 document.querySelector('output').textContent='PASS';
}catch(e){document.querySelector('output').textContent='FAIL '+e.message}
`;
(async()=>{
 const file=path.join(out,'map.html');
 fs.writeFileSync(file,`<!doctype html><base href="../../pages/"><link rel="stylesheet" href="../css/expedition-atlas.css">
 <body><div id="expeditionAtlas"></div><div id="eraList"></div><dialog id="atlasPreview"></dialog>
 <output id="fixtureResult" hidden>RUNNING</output><script type="module">${script}</script>`);
 const result=await runFixture(file,1100);
 console.log(result);if(result!=='PASS')process.exitCode=1;
})();
