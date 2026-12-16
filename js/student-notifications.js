import {auth,db} from './firebase-config.js';
import {watchStudentName,watchTeacherNames,nameStatus} from './student-names.js';
import {mountSystemAnnouncements} from './system-announcements.js';
import {collection,doc,documentId,getDocFromServer,getDocsFromServer,limit,onSnapshot,orderBy,query,startAfter,where}
 from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {classAnnouncementSeenKey,classAnnouncementVersion,publishedAnnouncements} from './class-announcements.js';
import {notificationActivityType,classActivityNotifications,classActivityStatuses,dueSoonActivity,readClassNotificationState,saveClassNotificationState} from './class-notification-state.js';

const updateEvent='lakbay:class-updates-changed';
const badgeLifetime=120000;
const maxDisplayed=12;
const rows=snapshot=>snapshot.docs.map(entry=>({...entry.data(),id:entry.id}));
function timestamp(value){
 const time=value?.toMillis?.();
 return Number.isFinite(time)&&time>0&&time<=Date.now()?time:0;
}
const noticeDate=new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',timeZone:'Asia/Manila'});
const deadlineDate=new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Manila'});
const bellPath='M18 8a6 6 0 0 0-12 0c0 7-2 8-2 8h16s-2-1-2-8M10 20a2 2 0 0 0 4 0';
const messagePath='M22 7l-9 6a2 2 0 0 1-2 0L2 7M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z';
const scrollPath='M15 12h-5m5-4h-5m9 9V5a2 2 0 0 0-2-2H4M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3';
const compassPath='M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0Zm-6-4-2 6-6 2 2-6Z';
const kindIcons={
 reply:messagePath,feedback:messagePath,announcement:scrollPath,ended:scrollPath,due:compassPath,deadline:compassPath,
 activity:'M12 5v16m8-2a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-4a5 5 0 0 0-4 2 5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4a5 5 0 0 1 4 2 5 5 0 0 1 4-2Z',
 guidance:'M15 14c.3-1.4 3-3.1 3-6a6 6 0 0 0-12 0c0 2.9 2.7 4.6 3 6m0 4h6m-5 4h4'
};

async function readClassUpdatePages(collectionName,scope,current){
 const records=[];
 let cursor;
 while(current()){
  const result=await getDocsFromServer(query(collection(db,collectionName),...scope,
   orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(100)));
  records.push(...rows(result));
  if(result.docs.length<100)return records;
  cursor=result.docs.at(-1);
 }
 return [];
}

async function loadUpdates(uid,current){
 const memberships=rows(await getDocsFromServer(query(collection(db,'classMembers'),where('userId','==',uid))));
 if(!current())return {entries:[],incomplete:false};
 const classes=new Map(memberships
  .filter(row=>row.userId===uid&&row.status==='active'&&typeof row.classId==='string'&&row.classId)
  .map(row=>[row.classId,row]));
 const settled=await Promise.allSettled([...classes].map(async ([classId,membership])=>{
  if(!current())return {entries:[],incomplete:false};
  const classroom=await getDocFromServer(doc(db,'classes',classId));
  if(!current())return {entries:[],incomplete:false};
  if(!classroom.exists())throw Error('Class unavailable');
  if(classroom.data().status!=='active')return {entries:[],incomplete:false};
  const scope=where('classId','==',classId),owner=where('userId','==',uid);
  const results=await Promise.allSettled([
   getDocsFromServer(query(collection(db,'classAnnouncements'),scope,where('status','==','published'))).then(rows),
   readClassUpdatePages('classFeedback',[scope,owner],current),
   readClassUpdatePages('classHelpRequests',[scope,owner,where('status','==','answered')],current),
   getDocsFromServer(query(collection(db,'classAssignments'),scope,where('status','in',classActivityStatuses))).then(rows),
   getDocsFromServer(query(collection(db,'classReviewAssignments'),scope,owner,where('status','in',classActivityStatuses))).then(rows),
   readClassUpdatePages('classReviewReflections',[scope,owner],current)
  ]);
  if(!current())return {entries:[],incomplete:false};
  const loaded=index=>results[index].status==='fulfilled'?results[index].value:[];
  const entries=[];
  const add=(kind,id,label,time)=>entries.push({kind,id,label,time,classId});
  if(results[0].status==='fulfilled'){
   const announcements=publishedAnnouncements(loaded(0),classId);
   let seen=null;
   try{seen=localStorage.getItem(classAnnouncementSeenKey(uid,classId));}catch{}
   if(announcements.length&&classAnnouncementVersion(announcements,classroom.data().teacherName)!==seen){
    entries.push({kind:'announcement',id:announcements[0].id,label:'Class announcements updated',
     detail:announcements[0].title,time:timestamp(announcements[0].publishedAt),classId,
     messages:announcements.map(row=>({title:row.title,body:row.body,time:timestamp(row.publishedAt)})),
     teacher:classroom.data().teacherName,seenVersion:classAnnouncementVersion(announcements,classroom.data().teacherName)});
   }
  }
  if(results[1].status==='fulfilled'){
   for(const row of loaded(1)){
    if(row.userId===uid&&row.classId===classId&&!row.readAt)add('feedback',row.id,'New teacher feedback',timestamp(row.updatedAt));
   }
  }
  if(results[2].status==='fulfilled'){
   for(const row of loaded(2)){
    if(row.userId===uid&&row.classId===classId&&row.status==='answered'&&!row.understanding&&typeof row.assignmentId==='string'&&row.assignmentId)
     entries.push({kind:'reply',id:row.assignmentId,label:'Your teacher replied',time:timestamp(row.answeredAt),classId,
      activityType:row.assignmentKind==='targeted-review'?'targeted-review':'class-goal'});
   }
  }
  const activities=[
   ...loaded(3).filter(row=>row.classId===classId&&classActivityStatuses.includes(row.status)),
   ...loaded(4).filter(row=>row.userId===uid&&row.classId===classId&&classActivityStatuses.includes(row.status))
    .map(row=>({...row,assignmentType:'targeted-review'}))
  ];
  const reflections=loaded(5).filter(row=>row.userId===uid&&row.classId===classId);
  let attempts=null,attemptsUnavailable=false;
  const dueMissions=[...new Set(activities.filter(row=>dueSoonActivity(row)).map(row=>row.missionId)
   .filter(id=>typeof id==='string'&&id))];
  if(dueMissions.length){
   try{
    const groups=[];
    for(let start=0;start<dueMissions.length;start+=10)groups.push(dueMissions.slice(start,start+10));
    const snapshots=await Promise.all(groups.map(missions=>getDocsFromServer(query(
     collection(db,'studentQuizAttempts'),owner,where('missionId','in',missions)
    ))));
    attempts=snapshots.flatMap(rows).filter(row=>row.userId===uid);
   }catch{attemptsUnavailable=true;}
  }
  if(!current())return {entries:[],incomplete:false};
  const state=readClassNotificationState(uid,membership);
  const activityUpdates=classActivityNotifications({activities,reflections,attempts,membership,uid,state});
  saveClassNotificationState(uid,membership,activityUpdates.state);
  for(const entry of activityUpdates.entries)entries.push({...entry,classId});
  const tasks=activities.filter(row=>row.status==='published').map(row=>({
   id:row.id,title:row.title,classId,className:classroom.data().name,type:notificationActivityType(row),
   posted:timestamp(row.assignedAt)||timestamp(row.publishedAt),due:row.dueAt?.toMillis?.(),
   soon:activityUpdates.entries.some(entry=>entry.kind==='due'&&entry.id===row.id&&entry.activityType===notificationActivityType(row))
  }));
  return {entries,tasks,incomplete:attemptsUnavailable||results.some(item=>item.status==='rejected')};
 }));
 return {
  tasks:settled.flatMap(item=>item.status==='fulfilled'?item.value.tasks||[]:[]),
  entries:settled.flatMap(item=>item.status==='fulfilled'?item.value.entries:[]).sort((a,b)=>b.time-a.time),
  incomplete:settled.some(item=>item.status==='rejected'||item.value.incomplete)
 };
}

function element(tag,className,parent,text){
 const node=document.createElement(tag);
 node.className=className;
 if(text)node.textContent=text;
 parent.append(node);
 return node;
}
function notificationIcon(shape){
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
 icon.setAttribute('viewBox','0 0 24 24');
 icon.setAttribute('aria-hidden','true');
 icon.setAttribute('focusable','false');
 const path=document.createElementNS('http://www.w3.org/2000/svg','path');
 path.setAttribute('d',shape);
 icon.append(path);
 return icon;
}

export function mountStudentNotifications(profileButton,isCurrent,enrollment){
 return mountWorkspaceNotifications(profileButton?.parentElement,isCurrent,'student',profileButton,enrollment);
}

export function mountWorkspaceNotifications(container,isCurrent,role,profileButton=null,enrollment=null){
 if(!container||!auth.currentUser||!isCurrent())return()=>{};
 if(!document.getElementById('notificationStyles')){
  const style=document.createElement('link');
  style.id='notificationStyles';
  style.rel='stylesheet';
  style.href=new URL('../css/notifications.css',import.meta.url).href;
  document.head.append(style);
 }
 const uid=auth.currentUser.uid;
 const current=()=>isCurrent()&&auth.currentUser?.uid===uid&&host.isConnected;
 const events=new AbortController();
 const listen=(node,type,handler)=>node.addEventListener(type,handler,{signal:events.signal});
 const host=document.createElement('div');
 host.className='student-notifications';
 if(profileButton)profileButton.before(host);
 else container.insertBefore(host,container.querySelector('.teacher-identity'));
 const toggle=element('button','student-notification-toggle',host);
 toggle.type='button';
 toggle.setAttribute('aria-controls','studentNotificationsPanel');
 toggle.setAttribute('aria-expanded','false');
 toggle.setAttribute('aria-label','Notifications');
 toggle.title='Notifications';
 toggle.append(notificationIcon(bellPath));
 const dot=element('span','student-notification-dot',toggle);
 dot.hidden=true;
 dot.setAttribute('aria-hidden','true');
 const panel=element('section','student-notification-panel',host);
 panel.id='studentNotificationsPanel';
 panel.hidden=true;
 panel.setAttribute('aria-labelledby','studentNotificationsTitle');
 const heading=element('header','student-notification-heading',panel);
 element('h2','student-notification-title',heading,'Notifications').id='studentNotificationsTitle';
 const count=element('span','student-notification-count',heading);
 count.hidden=true;
 const close=element('button','student-notification-close',heading);
 close.type='button';
 close.setAttribute('aria-label','Close notifications');
 element('span','student-notification-close-mark',close,'×').setAttribute('aria-hidden','true');
 const content=element('div','notification-content',panel);
 const names=element('section','notification-classroom name-notifications',content);
 names.hidden=true;
 const adminQueue=role==='admin'?element('section','notification-classroom admin-notification-queue',content):null;
 const system=element('section','system-notices',content);
 const classroom=element('section','notification-classroom',content);
 classroom.hidden=!profileButton;
 element('h3','notification-source',classroom,'My class');
 const notice=element('p','student-notification-status',classroom,'Checking for updates…');
 notice.setAttribute('role','status');
 const list=element('ul','student-notification-list',classroom);
 const footer=element('div','student-notification-footer',panel);
 const openClass=element('a','student-notification-class',footer,'Open My Class');
 openClass.href='my-class.html';
 openClass.hidden=!profileButton;
 const retry=element('button','student-notification-retry',footer,'Refresh');
 retry.type='button';
 const badgeKey='lakbay:class-notification-badge:'+uid;
 let pending=false,refreshQueued=false,lastLoaded=0,classCount=0,systemCount=0,adminCount=0,nameCount=0;

 function updateBadge(){
  const total=classCount+systemCount+adminCount+nameCount;
  const label=adminCount||nameCount?total+(total===1?' update':' updates'):total+' new';
  dot.hidden=!total;
  count.hidden=!total;
  count.textContent=total?label:'';
  toggle.setAttribute('aria-label',total?'Notifications, '+label:'Notifications');
 }
 const stopAdminQueue=[];
 function nameLink(title,detail,href){
  names.hidden=false;
  const link=element('a','student-notification-link',names);
  link.href=href;
  const copy=element('span','student-notification-copy',link);
  element('strong','student-notification-label',copy,title);
  element('span','student-notification-detail',copy,detail);
  element('span','student-notification-chevron',link).setAttribute('aria-hidden','true');
  return link;
 }
 function nameError(){
  names.hidden=false;
  names.textContent='Couldn’t check name requests. Reload to try again.';
  nameCount=0;
  updateBadge();
 }
 if(role==='teacher'){
  stopAdminQueue.push(watchTeacherNames(uid,requests=>{
   if(!current())return;
   names.replaceChildren();
   names.hidden=!requests.size;
   for(const [studentId,request] of requests){
    const params=new URLSearchParams({class:request.classId,rosterStudent:studentId});
    nameLink('Name change request',request.currentName+' · Review in class roster',
     'teacher-classroom.html?'+params+'#classroomRosterTitle');
   }
   nameCount=requests.size;
   updateBadge();
  },nameError));
 }else if(role==='student'&&enrollment){
  stopAdminQueue.push(watchStudentName(uid,enrollment,request=>{
   if(!current())return;
   names.replaceChildren();
   names.hidden=true;
   nameCount=0;
   if(request&&request.status!=='pending'){
    const key='lakbay:name-result:'+uid;
    const link=nameLink('Your name request',nameStatus(request),'my-profile.html#profileNameDetailsTitle');
    nameCount=1;
    try{if(localStorage.getItem(key)===request.id)nameCount=0;}catch{}
    link.onclick=()=>{
     try{localStorage.setItem(key,request.id);}catch{}
     nameCount=0;
     updateBadge();
    };
   }
   updateBadge();
  },nameError));
 }
 if(adminQueue){
  element('h3','notification-source',adminQueue,'Needs review');
  const sources=[
   {collectionName:'teacherNameRequests',status:'pending',title:'Teacher name correction',nameKey:'name',
    route:'admin-accounts.html',params:{role:'teacher'},more:'Browse teacher accounts'},
   {collectionName:'teacherApplications',status:'submitted',title:'Teacher application submitted',nameKey:'email',
    route:'admin-applications.html',params:{category:'review'},more:'Browse applications'}
  ];
  const counts=new Map();
  for(const source of sources){
   const status=element('p','student-notification-status',adminQueue,'Checking for '+source.title.toLowerCase()+' updates…');
   status.setAttribute('role','status');
   const items=element('ul','student-notification-list',adminQueue);
   const more=element('a','student-notification-class',adminQueue,source.more);
   more.href=source.route+'?'+new URLSearchParams(source.params);
   more.hidden=true;
   const reviewQuery=query(collection(db,source.collectionName),where('status','==',source.status),limit(13));
   stopAdminQueue.push(onSnapshot(reviewQuery,snapshot=>{
    if(!current())return;
    const activeHref=items.contains(document.activeElement)?document.activeElement.href:null;
    items.replaceChildren();
    for(const record of snapshot.docs.slice(0,12)){
     const entry=record.data();
     const item=element('li','student-notification-item',items);
     const link=element('a','student-notification-link',item);
     link.href=source.route+'?'+new URLSearchParams({...source.params,account:record.id});
     const copy=element('span','student-notification-copy',link);
     element('strong','student-notification-label',copy,source.title);
     element('span','student-notification-detail',copy,entry[source.nameKey]||'Open account to review');
     element('span','student-notification-chevron',link).setAttribute('aria-hidden','true');
    }
    if(activeHref)[...items.querySelectorAll('a')].find(link=>link.href===activeHref)?.focus({preventScroll:true});
    counts.set(source.collectionName,snapshot.size);
    adminCount=[...counts.values()].reduce((sum,value)=>sum+value,0);
    more.hidden=snapshot.size<=12;
    status.textContent=snapshot.size>12?'Showing 12 pending items.':snapshot.empty?
     (source.status==='pending'?'No pending name corrections.':'No submitted applications awaiting review.'):'';
    updateBadge();
   },()=>{
    if(!current())return;
    status.textContent='Could not check '+source.title.toLowerCase()+' updates. Reload the page to retry.';
   }));
  }
 }
 const announcements=mountSystemAnnouncements({
  system,footer,uid,role,current,signal:events.signal,
  onUnread:value=>{systemCount=value;updateBadge();},
  closePanel:()=>show(false,true), openPanel:()=>show(true)
 });
 const classHint=role==='student'?document.getElementById('homeClassHint'):null;
 const defaultHint=classHint?.textContent;
 const homeTasks=role==='student'?document.getElementById('homeTasks'):null;
 function showTasks(tasks=[],incomplete=false){
  if(!homeTasks)return;
  homeTasks.replaceChildren();
  const latest=tasks.sort((a,b)=>Number(b.soon)-Number(a.soon)||b.posted-a.posted).slice(0,2);
  for(const task of latest){
   const link=element('a','home-task',homeTasks);
   link.href='my-class.html?'+new URLSearchParams({classroom:task.classId,update:'activity',item:task.id,type:task.type});
   element('strong','',link,task.title||'Class activity');
   const date=task.due?'Due '+deadlineDate.format(task.due)+' PH time':'';
   element('span','',link,[task.className,date].filter(Boolean).join(' · '));
  }
  if(incomplete||!latest.length)element('p','',homeTasks,incomplete?'Some activities could not load. Check My Class.':'No activities posted yet. You can keep exploring your missions!');
 }
 function draw({entries,incomplete,tasks}){
  showTasks(tasks,incomplete);
  if(classHint){
   const next=entries.filter(item=>item.kind==='due'&&item.due>Date.now()).sort((a,b)=>a.due-b.due)[0];
   classHint.textContent=next?'Due '+deadlineDate.format(next.due)+' PH time'+(next.detail?' · '+next.detail:''):
    entries.some(item=>item.kind==='activity')?'Your teacher added a task':defaultHint;
  }
  const focusedLink=document.activeElement?.closest('.student-notification-link');
  const focusedHref=list.contains(focusedLink)?focusedLink.getAttribute('href'):null;
  const scrollTop=content.scrollTop;
  list.replaceChildren();
  for(const {kind,id,label,detail,time,due,classId,activityType,version,messages,teacher,seenVersion} of entries.slice(0,maxDisplayed)){
   const item=element('li','student-notification-item',list);
   const link=element('a','student-notification-link',item);
   const route=new URLSearchParams({classroom:classId,update:kind,item:id});
   if(activityType)route.set('type',activityType);
   if(version)route.set('version',version);
   link.href='my-class.html?'+route;
   link.dataset.kind=kind;
   if(kind==='announcement'&&messages?.length){
    link.setAttribute('aria-haspopup','dialog');
    link.onclick=event=>{
     if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!current())return;
     if(!announcements.openReader(link,messages,teacher?'From '+teacher:'From your teacher',link.href))return;
     event.preventDefault();
     try{localStorage.setItem(classAnnouncementSeenKey(uid,classId),seenVersion);}catch{}
     draw({entries:entries.filter(row=>row.kind!=='announcement'||row.classId!==classId),incomplete});
    };
   }
   const medal=element('span','student-notification-emblem',link);
   medal.setAttribute('aria-hidden','true');
   medal.append(notificationIcon(kindIcons[kind]));
   const copy=element('span','student-notification-copy',link);
   element('strong','student-notification-label',copy,label);
   if(detail)element('span','student-notification-detail',copy,detail);
   if(due)element('span','student-notification-due',copy,'Due '+deadlineDate.format(due)+' PH time');
   else if(time)element('span','student-notification-date',copy,noticeDate.format(time));
   element('span','student-notification-chevron',link).setAttribute('aria-hidden','true');
  }
  classCount=entries.length;
  updateBadge();
  notice.textContent=incomplete?'Some updates could not load. Use Refresh to check again.':
   entries.length>maxDisplayed?'Showing the newest updates. Open My Class to see more.':entries.length?'':'No new class updates.';
  panel.dataset.state=incomplete?'retry':entries.length?'ready':'empty';
  content.scrollTop=scrollTop;
  if(focusedHref&&!panel.hidden){
   const replacement=[...list.querySelectorAll('a')].find(link=>link.getAttribute('href')===focusedHref);
   (replacement||openClass).focus({preventScroll:true});
  }
  if(!incomplete){
   try{sessionStorage.setItem(badgeKey,JSON.stringify({at:lastLoaded,count:entries.length}));}catch{}
  }
 }
 async function refresh(){
  if(!profileButton||!current())return;
  if(pending){refreshQueued=true;return;}
  pending=true;
  retry.disabled=true;
  notice.textContent='Checking for updates…';
  panel.dataset.state='loading';
  try{
   const requestCurrent=()=>current()&&!refreshQueued;
   const result=await loadUpdates(uid,requestCurrent);
   if(requestCurrent()){lastLoaded=Date.now();draw(result);}
  }catch{
   if(current()){
    showTasks([],true);
    notice.textContent='Updates could not load. Use Refresh to try again.';
    panel.dataset.state='retry';
   }
  }finally{
   pending=false;
   if(current()){
    retry.disabled=false;
    if(refreshQueued){refreshQueued=false;void refresh();}
   }
  }
 }
 function show(open,restoreFocus=false){
  panel.hidden=!open;
  toggle.setAttribute('aria-expanded',String(open));
  if(open){
   panel.style.setProperty('--notification-top',Math.ceil(toggle.getBoundingClientRect().bottom+8)+'px');
   if(!pending&&Date.now()-lastLoaded>15000)void refresh();
  }else if(restoreFocus)toggle.focus();
 }
 listen(toggle,'click',()=>show(panel.hidden));
 listen(close,'click',()=>show(false,true));
 listen(retry,'click',()=>{announcements.refresh();void refresh();});
 listen(document,'click',event=>{
  if(!panel.hidden&&!host.contains(event.target)&&!event.target.closest('.lakbay-dialog'))show(false);
 });
 listen(host,'keydown',event=>{
  if(event.key==='Escape'&&!panel.hidden){event.preventDefault();show(false,true);}
 });
 listen(window,updateEvent,()=>{
  try{sessionStorage.removeItem(badgeKey);}catch{}
  void refresh();
 });
 listen(window,'pageshow',event=>{if(event.persisted)void refresh();});
 listen(document,'visibilitychange',()=>{
  if(!document.hidden&&Date.now()-lastLoaded>badgeLifetime)void refresh();
 });
 let cached=null;
 try{cached=JSON.parse(sessionStorage.getItem(badgeKey));}catch{}
 if(profileButton&&Number.isInteger(cached?.count)&&!homeTasks&&Date.now()-cached.at>=0&&Date.now()-cached.at<badgeLifetime){
  classCount=cached.count;
  updateBadge();
 }
 else void refresh();

 return()=>{
  homeTasks?.replaceChildren();
  if(classHint)classHint.textContent=defaultHint;
  stopAdminQueue.forEach(stop=>stop());
  events.abort();
  announcements.dispose();
  host.remove();
  if(!isCurrent()&&auth.currentUser?.uid!==uid){
   try{sessionStorage.removeItem(badgeKey);}catch{}
  }
 };
}
