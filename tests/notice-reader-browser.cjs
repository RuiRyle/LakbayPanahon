const fs=require('fs'),path=require('path'),{runFixture}=require('./student-missing-features-browser.cjs');
const read=p=>fs.readFileSync(p,'utf8'),src=read('js/system-announcements.js'),out=fs.mkdtempSync(path.resolve('build/notice-reader-'));
const styles=['student','teacher','admin'].map(role=>'<style data-role="'+role+'" media="not all">'+[...read('pages/'+role+'-dashboard.html').matchAll(/href="\.\.\/(css\/[^"]+\.css)"/g)].map(m=>read(m[1]).replace(/@import[^;]+;/g,'')).join('\n')+'</style>').join('');
const script=`
${src.slice(src.indexOf('const kinds')).replaceAll('export function','function')}
let onSnapshot;const doc=(_,collection,id)=>id;let getDocFromServer;const db={},collection=(_,c)=>c,where=()=>{},query=x=>x,mountCalendar=()=>()=>{};
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
try{
 for(const role of ['student','teacher','admin']){
 document.querySelectorAll('style[data-role]').forEach(el=>el.media=el.dataset.role===role?'all':'not all');
 document.body.dataset.role=role;
 document.body.className=role==='student'?'lp-craft-pilot lakbay-theme lp-web-navigation student-home-page student-headquarters':'lakbay-theme teacher-workspace '+(role==='admin'?'admin-workspace':'');
 const centered=async dialog=>{
  await new Promise(r=>setTimeout(r,350));
  const rect=dialog.getBoundingClientRect();
  assert(Math.abs(rect.left+rect.width/2-document.documentElement.clientWidth/2)<2&&Math.abs(rect.top+rect.height/2-innerHeight/2)<2,role+' off center '+JSON.stringify(rect));
 };
 let open=true,unread,emit,emitSchedule;
 const uid=crypto.randomUUID();
 getDocFromServer=async id=>({data:()=>({...sample.data(),status:'scheduled',publishedBy:id==='mine'?uid:'another-admin',publishAt:{toMillis:()=>Date.now()-1000}})});
 onSnapshot=(q,opts,cb)=>{if(q==='systemAnnouncements')emit=cb;else emitSchedule=cb;return ()=>{}};
 const system=document.querySelector('section'),footer=document.querySelector('footer');
 const instance=mountSystemAnnouncements({role,system,footer,uid,current:()=>true,signal:new AbortController().signal,onUnread:n=>unread=n,closePanel:()=>open=false,openPanel:()=>open=true});
 const sample={id:'notice',data:()=>({title:'New chapters in the Lesson Library',kind:'update',body:'You can now explore the new history chapters.\\n\\n'+('Open the library to see the latest lessons. '.repeat(29)),publishedAt:{toMillis:()=>Date.now()}})};
 if(role==='admin'){
  const mine={id:'own',data:()=>({...sample.data(),publishedBy:uid})};
  emit({metadata:{},docs:[mine]});
  assert(unread===0&&!system.querySelector('.system-summary'),'own post in bell');
  const due=id=>({id,data:()=>({at:{toMillis:()=>Date.now()-1000}})});
  emitSchedule({metadata:{},docs:[due('mine'),due('other')]});
  await new Promise(r=>setTimeout(r,30));
  assert(unread===1&&system.querySelectorAll('.system-summary').length===1&&system.querySelector('[data-id="other"]'),'scheduled sender exclusion');
  emitSchedule({metadata:{},docs:[]});
  await new Promise(r=>setTimeout(r,30));
 }
 emit({metadata:{},docs:[sample]});assert(unread===1,'unread');
 const source=system.querySelector('.system-summary');source.click();
 const dialog=document.querySelector('.notice-reader');
 assert(dialog.open&&!open&&unread===0,'open and read');
 await centered(dialog);
 const scroll=dialog.querySelector('.reader-content');
 if(scroll.scrollHeight>scroll.clientHeight+2){
  scroll.scrollTop=scroll.scrollHeight;scroll.dispatchEvent(new Event('scroll'));
  assert(dialog.querySelector('.reader-track i').style.transform==='scaleX(1)','Reading progress');
 }
 assert(!!dialog.querySelector('button.reader-extra')===(role==='admin'),'admin actions');
 assert(dialog.scrollWidth<=dialog.clientWidth+1&&dialog.querySelector('footer').getBoundingClientRect().bottom<=innerHeight,'overflow');
 dialog.querySelector('.reader-done').click();await new Promise(r=>setTimeout(r,60));
 assert(!dialog.open&&!open,'Got it dismisses the reader and panel');
 open=true;source.click();
 dialog.querySelector('header button').click();await new Promise(r=>setTimeout(r,60));
 assert(open&&document.activeElement===source,'focus');
 if(role==='student'){
 instance.openReader(source,[{title:'Class news',body:'Welcome to class.'}],'From your teacher','my-class.html');
 await centered(dialog);
 assert(dialog.querySelector('a.reader-extra'),'class link');assert(dialog.querySelector('.reader-track').hidden,'Short notice has no progress bar');dialog.close();await new Promise(r=>setTimeout(r,60));
 }
 source.click();emit({metadata:{},docs:[]});await new Promise(r=>setTimeout(r,60));
 assert(!dialog.open,'withdrawal');
 if(role==='admin'){emit({metadata:{},docs:[sample]});system.querySelector('.system-summary').click();break;}
 instance.dispose();system.replaceChildren();footer.replaceChildren();
 }
 await new Promise(r=>setTimeout(r,350));document.querySelector('output').textContent='PASS';
}catch(e){document.querySelector('output').textContent='FAIL '+e.message}
`;
(async()=>{for(const width of [1440,900,390]){
 const file=path.join(out,width+'.html');
 fs.writeFileSync(file,`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">${styles}<link rel="stylesheet" href="../../css/notifications.css"><body class="teacher-workspace lakbay-theme"><div class="student-notifications"><section></section><footer></footer></div><output hidden id="fixtureResult">RUNNING</output><script type="module">${script}</script>`);
 const result=await runFixture(file,width);console.log(file,result);if(result!=='PASS')process.exitCode=1;
}})();
