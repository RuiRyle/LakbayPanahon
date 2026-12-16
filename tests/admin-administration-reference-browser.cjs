const fs=require('fs'),path=require('path');const {runFixture}=require('./student-missing-features-browser.cjs');const temp=fs.mkdtempSync(path.resolve('build/administration-reference-'));const source=fs.readFileSync('js/admin-administration-view.js','utf8').replace(/export /g,'');
(async()=>{for(const width of [1440,900,390]){let html=fs.readFileSync('pages/admin-administration.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');html=html.replace('../assets/brand/lakbay-sun.svg','data:image/svg+xml;base64,'+fs.readFileSync('assets/brand/lakbay-sun.svg').toString('base64'));const css=['navy-gold-theme','expedition','teacher-workspace','workspace-loading','admin-workspace','admin-layout','workspace-ui','maintenance','notifications','admin-operations'].map(name=>fs.readFileSync('css/'+name+'.css','utf8').replace(/@import[^;]+;/g,'')).join('\n');const artwork='data:image/svg+xml;base64,'+fs.readFileSync('assets/brand/administration-landscape.svg').toString('base64');
const composer=fs.readFileSync('js/system-announcements.js','utf8');const script=`${fs.readFileSync("js/lakbay-calendar.js","utf8").replaceAll("export function","function").replaceAll("postedDate","pickerDate")}
${source.replace('../assets/brand/administration-landscape.svg',artwork)}
${composer.slice(composer.indexOf('const kinds'),composer.indexOf('export function mountSystemAnnouncements')).replace('export function','function')}
try{const assert=(ok,label)=>{if(!ok)throw Error(label)};document.body.classList.add('authenticated');document.body.classList.remove('workspace-loading');document.body.dataset.adminView='environment';document.querySelectorAll('[data-teacher-tab]').forEach(link=>{link.removeAttribute('aria-current');link.setAttribute('aria-pressed',String(link.dataset.teacherTab==='environment'));});document.querySelector('[data-teacher-tab=environment]').setAttribute('aria-current','page');const root=document.getElementById('adminEnvironment');document.getElementById('admin-main').replaceChildren(root);root.hidden=false;
mountAdministration(root);
const panel=document.createElement('section');
panel.className='maintenance-control';panel.dataset.phase='open';panel.dataset.enabled='false';
panel.innerHTML='<h2>Maintenance mode</h2><button>Schedule maintenance</button>';
const notices=root.querySelector('.ops-notices');
root.querySelector('.ops-registration').after(panel);
assert(!root.querySelector('.administration-tile'),'Duplicate navigation');
assert(root.querySelector('.ops-log')&&root.querySelector('.ops-state'),'Missing status or activity');
assert(root.querySelector('.admin-recovery-guide').open===false,'Help must start closed');
assert(panel.offsetTop>notices.offsetTop,'Normal order');
panel.dataset.enabled='true';panel.dataset.phase='scheduled';
assert(panel.offsetTop<notices.offsetTop,'Countdown priority');
assert(root.scrollWidth<=root.clientWidth+1,'Horizontal overflow');
const editor=createComposer('admin',()=>true,()=>{});
editor.open();
const form=document.querySelector('.system-composer form');
assert(form.querySelector('[type=submit]').textContent==='Next: Review','Review action');
form.elements.subject.value='Update';
form.elements.message.value='Read this message';
form.elements.audience.value='teacher';
form.requestSubmit();
assert(!form.querySelector('article').hidden&&form.querySelector('article').textContent.includes('Teachers only'),'Audience preview');
assert(form.querySelector('[type=submit]').textContent==='Send now','Immediate action');
form.querySelector('footer button').click();
assert(form.elements.subject.value==='Update'&&form.dataset.step==='write','Back preserves message');
form.elements.timing.value='later';
form.querySelector('[name=timing]:checked').dispatchEvent(new Event('input',{bubbles:true}));
const calendar=document.querySelector('.notice-calendar');
form.querySelector('.nc-trigger').click();
assert(calendar.open&&!calendar.querySelector('.nc-time').hidden,'Publication calendar');
assert(calendar.scrollWidth<=calendar.clientWidth+1,'Calendar overflow');
calendar.querySelector('[aria-label="Next month"]').click();
calendar.querySelector('.nc-days button:not(:disabled)').click();
const selectedDay=calendar.querySelector('[aria-pressed=true]');
selectedDay.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
assert(document.activeElement.dataset.day!==selectedDay.dataset.day,'Arrow navigation');
calendar.querySelector('.nc-actions button:last-child').click();
assert(!calendar.open&&form.elements.start.value,'Apply date');
form.querySelectorAll('.nc-trigger')[1].click();
assert(calendar.querySelector('.nc-time').hidden&&calendar.querySelector('.nc-actions button').disabled,'Expiration minimum');
calendar.querySelector('.nc-actions button:nth-child(2)').click();
form.elements.start.value='2020-01-01T09:00';
form.elements.start.dispatchEvent(new Event('input',{bubbles:true}));
assert(!form.checkValidity(),'Past date allowed');
form.elements.start.value='2099-01-01T09:00';
form.elements.start.dispatchEvent(new Event('input',{bubbles:true}));
form.requestSubmit();
assert(form.querySelector('article').textContent.includes('2099'),'Scheduled preview');
assert(form.querySelector('[type=submit]').textContent==='Schedule announcement','Schedule action');
editor.dispose();
const deadlineForm=document.createElement('form');
deadlineForm.id='assignmentForm';
deadlineForm.innerHTML='<input type="date" name="dueDate"><div class="activity-date-controls"></div>';
document.body.append(deadlineForm);
const due=deadlineForm.elements.dueDate;
const sync=mountDeadlineCalendar(due,deadlineForm.querySelector('div'));
const trigger=deadlineForm.querySelector('button'),picker=document.querySelector('.lp-date-host dialog');
trigger.click();
assert(picker.open&&picker.querySelector('.nc-time').hidden,'Date-only deadline');
picker.querySelector('[aria-label="Next month"]').click();
const choice=picker.querySelector('.nc-days button:not(:disabled)'),key=choice.dataset.day;
choice.click();picker.querySelector('.nc-actions button:last-child').click();
assert(new FormData(deadlineForm).get('dueDate')===key,'Deadline form value');
trigger.click();picker.querySelector('.nc-actions button:nth-child(3)').click();
assert(due.value===key,'Cancel preserves date');
trigger.click();picker.querySelector('.nc-actions button:nth-child(2)').click();
assert(!due.value,'Clear date');
due.value='2028-02-29';sync();assert(trigger.textContent.includes('2028'),'Edit leap day');
deadlineForm.reset();await Promise.resolve();assert(trigger.textContent.includes('Choose due date'),'Reset deadline');
deadlineForm.remove();
{
const db={},auth={currentUser:{uid:'admin',email:'admin@example.test'}};
const doc=(_,name)=>name,query=x=>x,collection=doc,orderBy=()=>null;
let sendNotices;
function onSnapshot(source,options,callback){
 if(source==='systemAnnouncements')sendNotices=callback;
 const stamp=ms=>({toMillis:()=>ms});
 const sample=['published','scheduled','withdrawn'].map((status,i)=>({id:'item'+i,data:()=>({title:'Notice '+i,body:'Body',status,publishedAt:stamp(Date.now()-2000),publishedBy:'admin',audience:'student',publishAt:i===1?stamp(Date.now()+60000):null,withdrawnAt:i===2?stamp(Date.now()-500):null})}));
 queueMicrotask(()=>callback({metadata:{},data:()=>({student:true,teacher:false}),docs:source==='systemAnnouncements'?sample:[]}));
 return ()=>{};
}
${fs.readFileSync('js/admin-operations.js','utf8').replace(/^[^]*?const date=/,'const date=').replace('export function','function')}
mountOperations(root,auth.currentUser);await Promise.resolve();
for(const tab of root.querySelectorAll('[data-list]')){
 tab.click();assert(root.querySelectorAll('.ops-feed details').length===1,tab.dataset.list);
}
const title=root.querySelector('.ops-feed summary');
title.click();
assert(root.querySelector('.ops-feed details[open] .ops-actions button').textContent==='Republish as new','History action');
sendNotices({metadata:{},docs:[]});
assert(!root.querySelector('.ops-empty').hidden,'Empty state');
sendNotices({metadata:{},docs:[{id:'one',data:()=>({status:'published',kind:'update',publishedAt:{toMillis:()=>Date.now()},publishedBy:'admin',title:'New history lessons',body:'Three new lessons are available.'})}]});
root.querySelector('.ops-registration button').click();
const settings=document.querySelector('.ops-settings form');
assert(settings.elements.teacher.value==='paused','Read settings');
settings.elements.teacher.value='open';settings.requestSubmit();
assert(!settings.querySelector('section').hidden,'Review registration');
settings.closest('dialog').close();
root.querySelector('[data-list=Active]').click();
panel.dataset.enabled='false';panel.dataset.phase='open';
if(innerWidth<500)assert(getComputedStyle(root.querySelector('.ops-meta')).display==='grid','Stacked metadata');
root.querySelector('.ops-state').textContent='Site online';
}
assert(root.scrollWidth<=root.clientWidth+1,'Content overflow');if(innerWidth<500)assert(panel.offsetTop>root.querySelector('.ops-registration').offsetTop,'Mobile stacking');
{
 root.querySelector('.ops-notices header button').click();
 const schedule=document.querySelector('.system-composer form');
 schedule.elements.timing.value='later';
 schedule.querySelector('[name=timing]:checked').dispatchEvent(new Event('input',{bubbles:true}));
 if(innerWidth===900){
  schedule.elements.subject.value='New history lessons';
  schedule.elements.message.value='Open the Lesson Library to explore the latest chapters.';
  schedule.elements.timing.value='now';schedule.querySelector('[name=timing]:checked').dispatchEvent(new Event('input',{bubbles:true}));
  schedule.requestSubmit();
 }
 const scroll=schedule.querySelector('.compose-scroll');
 assert(scroll.scrollWidth<=scroll.clientWidth+1,'Composer overflow');
 assert(schedule.querySelector('footer').getBoundingClientRect().bottom<=innerHeight,'Footer in view');
}
await new Promise(resolve=>setTimeout(resolve,950));
document.getElementById('fixtureResult').textContent='PASS: Admin Tools '+innerWidth;
}catch(error){document.getElementById('fixtureResult').textContent='FAIL: '+error.message;}`;
html=html.replace('</head>','<style>'+css+'</style></head>').replace('</body>','<output id="fixtureResult" style="position:fixed;left:-9999px">RUNNING</output><script type="module">'+script+'</script></body>');const file=path.join(temp,'administration-'+width+'.html');fs.writeFileSync(file,html);const result=await runFixture(file,width);console.log(result);if(!result?.startsWith('PASS:'))process.exitCode=1;}})().catch(error=>{console.error(error);process.exitCode=1;});
