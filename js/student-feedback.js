import {appConfirm} from './app-dialog.js';
import {recognitionBadges,recognitionIcon,reviewLearningStages} from './teacher-class-policy.js';
import {auth,db} from './firebase-config.js';
import {loadAvatarCatalog,renderAvatarPortrait} from './student-profile.js';
import {leaderboardWeek,syncLeaderboardEntry,weeklyRankingStride} from './classmate-appearance.js';
import {collection,doc,query,where,orderBy,documentId,startAfter,startAt,endAt,limit,getDocsFromServer,getDocFromServer,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';

function feedbackElement(tag,value,parent,className) {
    const element=document.createElement(tag);
    if(value!=null)element.textContent=value;
    if(className)element.className=className;
    parent?.append(element);return element;
}
export function renderRecognitionAwards(parent,classroom,isCurrent){
    const user=auth.currentUser;
    const host=feedbackElement('section',null,parent,'recognition-awards');
    host.hidden=true;
    const current=()=>isCurrent()&&auth.currentUser===user&&host.isConnected;
    const load=async()=>{
        host.dataset.state='loading';
        try{
            const snapshot=await getDocsFromServer(query(collection(db,'classRecognition'),
                where('classId','==',classroom.id),where('userId','==',user.uid)));
            if(!current())return;
            const awards=snapshot.docs.map(d=>({...d.data(),id:d.id})).filter(row=>
                row.classId===classroom.id&&row.userId===user.uid&&recognitionBadges.some(b=>b.id===row.badge))
                .sort((a,b)=>(b.awardedAt?.toMillis?.()||0)-(a.awardedAt?.toMillis?.()||0));
            host.replaceChildren();host.hidden=!awards.length&&parent.id!=='profileAwardList';
            if(!awards.length&&!host.hidden){
                feedbackElement('strong','Your badges will appear here',host);
                feedbackElement('p','Your teacher can give you badges for effort, improvement, curiosity and explaining ideas.',host);
            }
            if(awards.length){
                if(parent.id!=='profileAwardList')feedbackElement('h3','Badges from your teacher',host);
                if(classroom.teacherName){
                    const teacher=feedbackElement('p',null,host,'recognition-teacher');
                    if(parent.id==='profileAwardList')feedbackElement('span','Awarded by',teacher);
                    feedbackElement('span',classroom.teacherName,teacher).translate=false;
                }
            }
            for(const row of awards){
                const badge=recognitionBadges.find(b=>b.id===row.badge);
                const card=feedbackElement('article',null,host,'recognition-award');
                card.dataset.awardId=row.id;
                recognitionIcon(card,badge);
                const copy=feedbackElement('div',null,card);
                feedbackElement('h4',badge.title,copy);
                feedbackElement('p',badge.reason,copy);
                if(row.note)feedbackElement('blockquote',row.note,copy,'class-feedback-body').translate=false;
                if(row.awardedAt?.toDate)feedbackElement('time',row.awardedAt.toDate().toLocaleDateString('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'}),copy);
                if(!row.seenAt){
                    const mark=feedbackElement('button','Mark as seen',card,'text-button');
                    mark.type='button';
                    const status=feedbackElement('span',null,copy);status.setAttribute('role','status');
                    mark.onclick=async()=>{
                        if(!current()||mark.disabled)return;
                        mark.disabled=true;
                        try{
                            await runTransaction(db,async tx=>{
                                const ref=doc(db,'classRecognition',row.id),snap=await tx.get(ref);
                                if(!current()||!snap.exists())throw Error('Unavailable');
                                if(!snap.data().seenAt)tx.update(ref,{seenAt:serverTimestamp()});
                            });
                            if(!current())return;
                            mark.remove();status.textContent='Seen';
                            window.dispatchEvent(new Event('lakbay:class-updates-changed'));
                        }catch{mark.disabled=false;status.textContent='Could not save. Check your connection and try again.';}
                    };
                }
            }
            host.dataset.state='ready';
        }catch{
            if(!current())return;
            host.replaceChildren();host.hidden=false;host.dataset.state='retry';
            const retry=feedbackElement('button','Try loading badges again',host,'text-button');
            retry.type='button';retry.onclick=()=>{retry.disabled=true;void load();};
        }
        host.dispatchEvent(new Event('awards-loaded'));
    };
    void load();
}
export async function renderStudentFeedback(parent,classroom,path,isCurrent,targetId=null) {
    const user=auth.currentUser;if(!user)return;
    const section=feedbackElement('section',null,parent,'class-feedback');
    feedbackElement('h3','Feedback from your teacher',section);
    const notice=feedbackElement('p','Loading your feedback...',section,'class-feedback-status');notice.setAttribute('role','status');
    const content=feedbackElement('div',null,section);
    const current=()=>isCurrent()&&auth.currentUser===user&&section.isConnected;
    const load=async()=>{
        section.dataset.loadState='loading';
        notice.textContent='Loading your feedback...';content.replaceChildren();
        try {
            const snapshot=await getDocsFromServer(query(collection(db,'classFeedback'),where('classId','==',classroom.id),where('userId','==',user.uid),orderBy(documentId()),limit(100)));
            if(!current())return;
            const messages=snapshot.docs.map(d=>({...d.data(),id:d.id})).filter(item=>item.classId===classroom.id&&item.userId===user.uid);
            const matchingId=typeof targetId==='string'&&targetId.length<=400&&
                targetId.startsWith(classroom.id+'_'+user.uid+'_')&&!targetId.includes('/');
            let targetUnavailable=false;
            if(matchingId&&snapshot.docs.length===100&&!messages.some(message=>message.id===targetId)){
                try{
                    const target=await getDocFromServer(doc(db,'classFeedback',targetId));
                    if(!current())return;
                    if(target.exists()&&target.data().userId===user.uid&&target.data().classId===classroom.id){
                        messages.push({...target.data(),id:targetId});
                    }else targetUnavailable=true;
                }catch{
                    if(!current())return;
                    targetUnavailable=true;
                }
            }
            messages.sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0));
            notice.textContent=messages.length ? 'Your teacher’s latest guidance for each mission. Marking feedback as read does not complete the mission.' : 'No feedback yet. Your teacher’s guidance will appear here.';
            section.dataset.unread=String(messages.filter(item=>!item.readAt).length);
            section.dataset.empty=String(!messages.length && !targetUnavailable);
            if(targetUnavailable)feedbackElement('p','This notification’s message could not open. You can refresh Class to try again.',content,'class-feedback-status');
            if(snapshot.docs.length===100)feedbackElement('p','Showing a page of mission feedback and any message opened from notifications.',content,'class-feedback-status');
            for(const message of messages){
                const article=feedbackElement('article',null,content,'class-feedback-message');
                article.dataset.feedbackId=message.id;
                const mission=path.find(m=>m.id===message.missionId&&m.chapterId===message.chapterId);
                feedbackElement('h4',mission?.title||'Mission: '+message.missionId,article);
                feedbackElement('p',message.body,article,'class-feedback-body');
                if(message.updatedAt?.toDate)feedbackElement('p','Updated '+message.updatedAt.toDate().toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'})+' (Philippine time)',article,'class-feedback-status');
                const state=feedbackElement('p',message.readAt?'Marked as read':'New feedback',article,'class-feedback-status');state.setAttribute('role','status');
                const actions=feedbackElement('div',null,article,'class-feedback-actions');
                const canOpen=classroom.status==='active'&&mission?.accessible;
                const journey=feedbackElement('a',canOpen?'Revisit this lesson':'Find this mission in My Journey',actions,'text-button');journey.href=canOpen?'story.html?'+new URLSearchParams({chapter:message.chapterId,mission:message.missionId}):'my-journey.html';
                const mark=message.readAt?null:feedbackElement('button','Mark as Read',actions,'text-button');
                const response=feedbackElement('div',null,article,'feedback-response');
                response.hidden=classroom.status!=='active';
                response.setAttribute('role','group');
                const prompt=feedbackElement('strong','Did this help you?',response);
                prompt.id='response-'+encodeURIComponent(message.id);
                response.setAttribute('aria-labelledby',prompt.id);
                const choices=feedbackElement('div',null,response,'feedback-response-options');
                const reply=feedbackElement('p',null,response,'feedback-response-note');
                reply.setAttribute('role','status');
                const buttons=new Map();
                let selected=message.responseRevision===message.revision?message.understanding:null;
                let saving=false, stale=false, read=!!message.readAt;
                const paint=()=>{
                    for(const [value,control] of buttons)control.setAttribute('aria-pressed',String(selected===value));
                    reply.textContent=selected==='understood'?'Your teacher knows you understand.'
                        :selected==='needs-help'?'Your teacher will see that you need help.'
                        :'Choose an answer to tell your teacher. You can change it later.';
                };
                async function save(value){
                    if(!current()||!article.isConnected||saving||stale||(value&&value===selected))return;
                    saving=true;
                    const notice=value?reply:state;
                    const controls=[...buttons.values(),...(mark?[mark]:[])];
                    controls.forEach(control=>control.disabled=true);
                    notice.textContent='Saving…';
                    try{
                        const answer=await runTransaction(db,async tx=>{
                            const reference=doc(db,'classFeedback',message.id),snapshot=await tx.get(reference);
                            if(!current())throw Error('Session changed');
                            const fresh=snapshot.exists()?snapshot.data():null;
                            if(!fresh||fresh.userId!==user.uid||fresh.classId!==classroom.id||fresh.teacherId!==message.teacherId||
                                fresh.revision!==message.revision||fresh.missionId!==message.missionId)throw Error('stale');
                            const previous=fresh.responseRevision===fresh.revision?fresh.understanding:null;
                            if(value&&previous!==selected&&previous!==value)throw Error('stale');
                            const update={};
                            if(!fresh.readAt)update.readAt=serverTimestamp();
                            if(value&&previous!==value)Object.assign(update,{understanding:value,understandingAt:serverTimestamp(),responseRevision:message.revision});
                            if(Object.keys(update).length)tx.update(reference,update);
                            return value||previous;
                        });
                        if(!current()||!article.isConnected)return;
                        selected=answer;
                        state.textContent='Marked as read';
                        if(!read){
                            read=true;
                            article.dataset.read='true';
                            mark?.remove();
                            section.dataset.unread=String(Math.max(0,Number(section.dataset.unread||0)-1));
                            section.closest('.student-class-card')?.dispatchEvent(new CustomEvent('class-feedback-loaded'));
                            window.dispatchEvent(new Event('lakbay:class-updates-changed'));
                        }
                        paint();
                    }catch(error){
                        if(!current())return;
                        stale=error.message==='stale';
                        notice.textContent=stale?'This feedback changed. Read the latest message before you answer.':'Could not save. Check your connection and try again.';
                        if(stale){
                            const reload=feedbackElement('button','Reload feedback',article,'text-button');
                            reload.type='button';
                            reload.addEventListener('click',async()=>{await load();if(current())section.querySelector('button,a')?.focus();});
                            reload.focus();
                        }
                    }finally{
                        saving=false;
                        if(current()&&!stale){
                            controls.forEach(control=>control.disabled=false);
                            if(document.activeElement===document.body)(buttons.get(value)||buttons.values().next().value)?.focus({preventScroll:true});
                        }
                    }
                }
                if(mark){mark.type='button';mark.addEventListener('click',()=>save(null));}
                for(const [value,label] of [['understood','I understand'],['needs-help','I still need help']]){
                    const control=feedbackElement('button',label,choices,'text-button');
                    control.type='button';
                    control.dataset.response=value;
                    buttons.set(value,control);
                    control.addEventListener('click',()=>save(value));
                }
                paint();
            }
            section.dataset.loadState='ready';
            section.closest('.student-class-card')?.dispatchEvent(new CustomEvent('class-feedback-loaded'));
        }catch{
            if(!current())return;
            notice.textContent='Feedback could not load. Your lessons and assignments are still available.';
            const retry=feedbackElement('button','Retry Feedback',content,'text-button');retry.type='button';retry.addEventListener('click',load);
            section.dataset.loadState='retry';
            section.closest('.student-class-card')?.dispatchEvent(new CustomEvent('class-feedback-load-failed'));
        }
    };
    await load();
}


function node(tag,value,parent,className){const el=document.createElement(tag);el.textContent=value;if(className)el.className=className;parent.append(el);return el;}
const helpReasons={lesson:'I need the lesson explained',question:'I am stuck on a question','next-step':'I do not know what to do next'};
export function renderStudentReviewStages(parent,classroom,assignment,evidence,isCurrent){
 const user=auth.currentUser,requested=!!assignment.reflectionQuestion;const host=node('details','',parent,'review-learning-stages');node('summary','Review learning steps',host);const list=node('ol','',host,'review-stage-list');const notice=node('p','Practice, explanation, and teacher guidance are separate. This checklist does not change scores or rewards.',host,'teacher-note');notice.setAttribute('role','status');const refresh=node('button','Check review steps',host,'text-button');refresh.type='button';refresh.hidden=!requested;let record=null,available=!requested,busy=false,loaded=false,checked=false;
 const current=()=>isCurrent()&&auth.currentUser===user&&host.isConnected;
 const render=()=>{const stages=reviewLearningStages(evidence,record,{requested,reflectionAvailable:available});list.replaceChildren();for(const [key,title,label]of [['practice','Practice',stages.practiceLabel],['explanation','Your explanation',stages.explanationLabel],['guidance','Teacher guidance',stages.guidanceLabel]]){const item=node('li','',list);item.dataset.reviewStage=key;item.dataset.state=stages[key];node('strong',title,item);node('span',requested&&!checked&&key!=='practice'?'Not checked yet':label,item);}};render();
 async function load(){if(!current()||busy||!requested)return;checked=true;busy=true;refresh.disabled=true;notice.textContent='Checking your saved explanation and teacher guidance...';try{const snapshot=await getDocFromServer(doc(db,'classReviewReflections',assignment.id));if(!current())return;record=snapshot.exists()?snapshot.data():null;available=!record||(record.classId===classroom.id&&record.userId===user.uid&&record.reviewId===assignment.id);loaded=true;render();notice.textContent=available?'Saved review steps checked. A passing practice result does not mean your teacher has reviewed your explanation.':'The explanation record could not be verified. Refresh Classes to check the activity.';}catch{if(current()){available=false;render();notice.textContent='Explanation and guidance status could not load. Your practice result is unchanged.';}}finally{busy=false;if(current()){refresh.disabled=false;refresh.textContent='Refresh review steps';}}}
 host.addEventListener('toggle',()=>{if(host.open&&!loaded)load();});refresh.addEventListener('click',load);parent.addEventListener('review-reflection-changed',event=>{if(!current()||event.detail?.reviewId!==assignment.id)return;checked=true;record=event.detail.record;available=!record||(record.classId===classroom.id&&record.userId===user.uid&&record.reviewId===assignment.id);loaded=true;render();notice.textContent='Review steps updated from your saved explanation. Practice scores and rewards are unchanged.';});
}
export function renderReviewReflection(parent,classroom,assignment,evidence,isCurrent){
 const ended=['closed','withdrawn'].includes(assignment.status);if(!assignment.reflectionQuestion||(!ended&&(!evidence?.completed||!evidence.passingAttemptId)))return;
 const user=auth.currentUser,host=node('details','',parent,'mission-help review-reflection');node('summary',ended?'Read your explanation and guidance':'Explain what you learned',host);node('p','A short explanation helps your teacher understand your thinking. This is separate from your quiz result and earns no extra XP.',host);
 node('strong',assignment.reflectionQuestion,host).translate=false;
 const state=node('p','',host,'class-feedback-status');state.setAttribute('role','status');const previous=node('div','',host);
 const form=node('form','',host,'mission-help-form'),label=node('label','Your explanation (up to 600 characters)',form),body=node('textarea','',label);body.required=true;body.maxLength=600;body.rows=3;form.hidden=ended;
 const save=node('button','Share my explanation',form,'text-button');save.type='submit';const retry=node('button','Refresh explanation',host,'text-button');retry.type='button';
 const ref=doc(db,'classReviewReflections',assignment.id);let loaded=false,busy=false,revision=0;const current=()=>isCurrent()&&auth.currentUser===user&&host.isConnected;
 const load=async()=>{if(busy)return;busy=true;save.disabled=retry.disabled=true;try{const snapshot=await getDocFromServer(ref);if(!current())return;previous.replaceChildren();loaded=true;const savedReflection=snapshot.exists()?snapshot.data():null;if(savedReflection&&(savedReflection.classId!==classroom.id||savedReflection.userId!==user.uid||savedReflection.reviewId!==assignment.id))throw Error('Review context changed');parent.dispatchEvent(new CustomEvent('review-reflection-changed',{detail:{reviewId:assignment.id,record:savedReflection}}));if(snapshot.exists()){const row=snapshot.data();revision=row.revision;body.value=row.body;if(ended){node('strong','Your saved explanation',previous);node('p',row.body,previous,'class-feedback-body');}state.textContent=row.response?'Your teacher responded to your explanation.':'Explanation shared. Your teacher can now read it.';if(row.response){node('strong','Your teacher’s guidance',previous);node('p',row.response,previous,'class-feedback-body');}save.textContent='Update my explanation';}else state.textContent=ended?'No explanation was shared before this activity ended.':'Explain the idea in your own words and include a clue.';}catch{if(current())state.textContent='Your saved explanation could not load. Refresh before sending.';}finally{busy=false;if(current()){save.disabled=!loaded||ended;retry.disabled=false;}}};
 host.addEventListener('toggle',()=>{if(host.open&&!loaded)load();});retry.addEventListener('click',async ()=>{if(body.value.trim()&&!(await appConfirm('Refresh and replace your current explanation with the saved version?')))return;load();});
 form.addEventListener('submit',async event=>{event.preventDefault();if(ended||!current()||busy||!loaded||!body.value.trim())return;const submittedText=body.value.trim();busy=true;save.disabled=true;body.readOnly=true;state.textContent='Sharing...';try{await runTransaction(db,async tx=>{const snapshot=await tx.get(ref);if(!current()||(snapshot.exists()?snapshot.data().revision:0)!==revision)throw Error('changed');tx.set(ref,{classId:classroom.id,userId:user.uid,reviewId:assignment.id,question:assignment.reflectionQuestion,body:submittedText,attemptId:evidence.passingAttemptId,revision:revision+1,submittedAt:serverTimestamp(),response:'',respondedAt:null});});if(current()){revision++;parent.dispatchEvent(new CustomEvent('review-reflection-changed',{detail:{reviewId:assignment.id,record:{classId:classroom.id,userId:user.uid,reviewId:assignment.id,body:submittedText,response:'',revision}}}));state.textContent='Explanation shared with your teacher. Your quiz result is unchanged.';previous.replaceChildren();save.textContent='Update my explanation';}}catch{if(current())state.textContent='Could not share your explanation. Your text is preserved; refresh if this record changed.';}finally{busy=false;if(current()){save.disabled=false;body.readOnly=false;}}});
}
// Shared, cursor-paged teacher inbox. Loading another page never replaces reply drafts.
const supportMessageDate = new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',year:'numeric',timeZone:'Asia/Manila'});
function renderTeacherFollowupInbox(parent,classroom,members,studentName,isCurrent,kind,{standalone=false,loadMembers,activityTitle}={}){
 const reflection=kind==='explanation',name=reflection?'classReviewReflections':'classHelpRequests';
 const host=node(standalone?'section':'details','',parent,'teacher-help-inbox');host.dataset.followupKind=kind;
 if(!standalone)node('summary',reflection?'Student explanations':'Student questions',host);
 const state=node('p',standalone?'':reflection?'Read explanations alongside quiz results.':'Open this section to read and answer private questions.',host,'teacher-note');state.setAttribute('role','status');
 const toolbar=node('div','',host,'teacher-inbox-toolbar');
 const filters=[['pending','Needs a reply'],['answered','Replied'],['all','All']];
 let selectedFilter=standalone?'pending':'all';
 const filterButtons=new Map();
 if(standalone){
  const group=node('div','',toolbar,'classroom-support-filters');
  group.setAttribute('role','group');group.setAttribute('aria-label','Filter inbox by reply status');
  for(const [value,label] of filters){
   const control=node('button',label,group,'text-button');control.type='button';
   node('span','',control,'classroom-support-filter-count').hidden=true;
   control.setAttribute('aria-pressed',String(value===selectedFilter));
   filterButtons.set(value,control);
   control.addEventListener('click',()=>{selectedFilter=value;if(loaded||records.size)update();});
  }
 }else{
  const label=node('label','Show',toolbar),filter=node('select','',label);
  filter.setAttribute('aria-label',reflection?'Filter explanations':'Filter help requests');
  for(const [value,text] of [['all','All'],...filters.slice(0,2)])node('option',text,filter).value=value;
  filter.addEventListener('change',()=>{selectedFilter=filter.value;if(loaded)update();});
  filterButtons.set('select',filter);
 }
 const refresh=node('button',standalone?'Refresh inbox':reflection?'Load explanations':'Refresh questions',toolbar,'text-button');refresh.type='button';
 if(!standalone)toolbar.prepend(refresh);
 const targetState=node('p','',host,'teacher-note');targetState.setAttribute('role','status');const targetRetry=node('button','Retry selected request',host,'text-button');targetRetry.type='button';targetRetry.hidden=true;
 const list=node('div','',host,'teacher-inbox-list'),pageState=node('p','',host,'teacher-note'),more=node('button',reflection?'Load more explanations':'Load more questions',host,'text-button');more.type='button';more.hidden=true;
 const records=new Map(),user=auth.currentUser;
 let allowed=new Set(members.map(member=>member.userId)),loaded=false,busy=false,cursor=null,hasMore=false,pageCount=0,targetId=null,pendingTarget=null;
 const current=()=>isCurrent()&&auth.currentUser===user&&host.isConnected;
 const pending=row=>reflection?!row.response:row.status==='open'||(row.status==='answered'&&row.understanding==='needs-help');
 const sending=()=>!!list.querySelector('form[data-sending=true]');
 const dirty=()=>[...list.querySelectorAll('textarea')].some(input=>!input.disabled&&input.value.trim());
 function controls(){
  const locked=busy||sending();
  for(const form of list.querySelectorAll('form')){
   const input=form.querySelector('textarea');if(input)input.readOnly=busy;
   const send=form.querySelector('button[type=submit]');if(send)send.disabled=locked||!!input?.disabled;
  }
  refresh.disabled=more.disabled=targetRetry.disabled=locked;
  for(const filter of filterButtons.values())filter.disabled=locked;
  more.hidden=!hasMore;
  if(!standalone)refresh.textContent=reflection?(loaded?'Refresh explanations':'Load explanations'):'Refresh questions';
 }
 function update(){
  const values=[...records.values()],count=values.filter(entry=>pending(entry.row)).length;
  const noun=reflection?(standalone?'review response':'explanation'):'question';
  state.textContent=standalone&&loaded&&!hasMore?''
   :!loaded?(standalone?'Refresh inbox to see the full list.':'Showing the selected item. Refresh to check the full inbox.')
   :count?`${count} ${noun}${count===1?' needs':'s need'} a reply${hasMore?' on the pages loaded so far. More records are available.':'.'}`
   :hasMore?`No ${noun}s on these pages need a reply. More records are available.`:standalone?'':`No ${noun}s need a reply.`;
  for(const entry of values)entry.card.hidden=selectedFilter==='pending'?!pending(entry.row):selectedFilter==='answered'?pending(entry.row):false;
  if(standalone){
   const counts={pending:count,answered:values.length-count,all:values.length};
   for(const [value,label] of filters){
    const control=filterButtons.get(value);
    const badge=control.querySelector('.classroom-support-filter-count');
    badge.hidden=false;
    badge.textContent=String(counts[value]);
    control.setAttribute('aria-label',`${label} (${counts[value]})`);
    control.setAttribute('aria-pressed',String(value===selectedFilter));
   }
  }
  let empty=list.querySelector('.teacher-inbox-empty');const visible=values.some(entry=>!entry.card.hidden);
  if(!visible&&(values.length||hasMore||(standalone&&loaded))){
   if(!empty)empty=node('p','',list,'teacher-note teacher-inbox-empty');
   empty.textContent=hasMore?'No matching messages on the pages loaded so far.':values.length
    ?(standalone?(selectedFilter==='pending'?'You’re caught up. No replies are needed.':'No replies sent yet.'):'Nothing matches this filter.')
    :reflection?'No review responses yet.':'No student questions yet.';
  }else empty?.remove();
  pageState.textContent=hasMore?`${pageCount} ${pageCount===1?'page':'pages'} loaded.`:'';
  pageState.hidden=!hasMore;
  controls();
 }
 function render(row){
  if(!allowed.has(row.userId)||row.classId!==classroom.id||records.has(row.id))return;
  const card=node('article','',list,'teacher-help-request');card.dataset.followupId=row.id;card.dataset.followupUserId=row.userId;records.set(row.id,{row,card});
  const header=standalone?node('header','',card,'classroom-followup-card-heading'):card;
  const identity=standalone?node('div','',header):header;
  const heading=node('h4',studentName(row.userId),identity);
  const activityId=reflection?row.reviewId:row.assignmentId;
  const lesson=activityTitle?.(activityId)||classroom.assignmentTitles?.[activityId];
  node('p',standalone?(lesson||(reflection?'Personal review':'Assigned activity')):reflection?(lesson||'Personal review'):(helpReasons[row.reason]||'Learning help'),identity,'teacher-note');
  const badge=standalone?node('span','',header,'classroom-followup-badge'):null;
  if(standalone){
   const stamp=(reflection?row.submittedAt:row.createdAt)?.toMillis?.();
   if(Number.isFinite(stamp)){
    const received=node('time',supportMessageDate.format(stamp),identity,'classroom-followup-date');
    received.dateTime=new Date(stamp).toISOString();
   }
  }
  function updateBadge(){
   if(!badge)return;
   badge.dataset.pending=String(pending(row));
   badge.textContent=pending(row)?(!reflection&&row.understanding==='needs-help'?'Still needs help':'Needs a reply')
    :!reflection&&row.understanding==='understood'?'Student understands':'Replied';
  }
  updateBadge();
  const message=standalone?node('div','',card,'classroom-followup-message'):card;
  if(standalone)node('span',reflection?'Student explanation':'Student question',message,'classroom-followup-author');
  if(reflection){node('strong',row.question,message);node('p',row.body,message,'class-feedback-body');}
  else{
   if(standalone)node('strong',helpReasons[row.reason]||'Learning help',message);
   else node('p','Assignment: '+(lesson||'Assigned mission'),message,'teacher-note');
   if(row.message)node('p',row.message,message,'class-feedback-body');
  }
  const savedReply=standalone?node('div','',card,'classroom-followup-saved'):card;
  const actions=standalone?node('div','',card,'classroom-followup-actions'):card;
  if(standalone)savedReply.hidden=!row.response;
  if(row.response){
   const replyLabel=standalone?(reflection?'Your guidance':'Your reply'):reflection?'Guidance sent':row.understanding==='understood'?'Student understands':row.understanding==='needs-help'?'Student still needs help':'Waiting for student response';
   node('strong',replyLabel,savedReply,standalone?'classroom-followup-author':'help-response-chip');
   node('p',row.response,savedReply,'class-feedback-body teacher-saved-help-response');
  }
  if(!pending(row))return;
  const disclosure=standalone?node('details','',card,'classroom-followup-reply'):card;
  if(standalone){
   node('summary',reflection?'Write guidance':'Write a reply',disclosure);
   card.append(actions);
  }
  const form=node('form','',disclosure),label=node('label',standalone?(reflection?'Private guidance':'Private reply'):reflection?'Acknowledge the idea or give one next step':'Give a helpful next step',form),reply=node('textarea','',label);reply.required=true;reply.maxLength=1500;reply.rows=3;
  if(standalone)reply.placeholder=reflection?'Acknowledge their explanation or suggest one next step.':'Suggest one next step for this student.';
  const send=node('button',reflection?'Send private guidance':'Send private reply',form,'text-button');send.type='submit';const notice=node('p','',form,'teacher-note');notice.setAttribute('role','status');
  if(standalone){
   const footer=node('div','',form,'classroom-followup-reply-footer');
   const count=node('span',`0 / ${reply.maxLength}`,footer,'classroom-followup-char-count');
   footer.append(send);
   reply.addEventListener('input',()=>{count.textContent=`${reply.value.length} / ${reply.maxLength}`;});
  }
  reply.addEventListener('input',()=>reply.setCustomValidity(''));
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(!current()||busy||sending())return;
   const replyText=reply.value.trim();
   if(!replyText){reply.setCustomValidity('Write a message before sending.');reply.reportValidity();return;}
   send.disabled=reply.disabled=true;form.dataset.sending='true';notice.textContent='Sending...';controls();
   try{
    const ref=doc(db,name,row.id);
    const sameRevision=saved=>saved?.classId===classroom.id&&saved.userId===row.userId&&saved.revision===row.revision;
    const sameAnswer=stamp=>{
     if(!stamp||!row.answeredAt)return !stamp&&!row.answeredAt;
     return stamp.isEqual?.(row.answeredAt)??(stamp.toMillis?.()===row.answeredAt.toMillis?.());
    };
    let recovered;
    try{
     await runTransaction(db,async tx=>{
      const saved=(await tx.get(ref)).data();
      if(!current()||!sameRevision(saved))throw Error('changed');
      if(reflection){
       if(saved.response)throw Error('changed');
       tx.update(ref,{response:replyText,respondedAt:serverTimestamp()});
      }else{
       if(!sameAnswer(saved.answeredAt)||(saved.status!=='open'&&saved.understanding!=='needs-help'))throw Error('changed');
       tx.update(ref,{status:'answered',response:replyText,answeredAt:serverTimestamp(),updatedAt:serverTimestamp(),understanding:'',understandingAt:null});
      }
     });
    }catch(error){
     if(!current())return;
     const saved=await getDocFromServer(ref).then(snapshot=>snapshot.data(),()=>null);
     const matchingReply=sameRevision(saved)&&saved.response===replyText&&(reflection
      ? Boolean(saved.respondedAt)
      : saved.status==='answered'&&Boolean(saved.answeredAt)&&!sameAnswer(saved.answeredAt));
     if(!matchingReply)throw error;
     recovered=saved;
    }
    if(!current())return;
    if(recovered)Object.assign(row,recovered);
    else{row.response=replyText;if(!reflection){row.status='answered';row.understanding='';}}
    let saved=savedReply.querySelector('.teacher-saved-help-response');
    if(standalone){
     savedReply.hidden=false;
     if(!saved){node('strong',reflection?'Your guidance':'Your reply',savedReply,'classroom-followup-author');saved=node('p','',savedReply,'class-feedback-body teacher-saved-help-response');}
     saved.textContent=replyText;
     updateBadge();
    }else{
     if(saved)saved.textContent=replyText;else node('p',replyText,card,'class-feedback-body teacher-saved-help-response');
     card.querySelector('.help-response-chip')?.remove();node('strong',reflection?'Guidance sent':'Waiting for student response',card,'help-response-chip');
     notice.textContent=reflection?'Guidance sent. The student can read it beside their explanation.':'Reply sent. The student can read it under this assignment in My Class.';
    }
    if(pending(row)){
     reply.value='';
     reply.disabled=false;
     reply.dispatchEvent(new Event('input'));
    }
    delete form.dataset.sending;update();host.dispatchEvent(new Event('followups:updated'));
    if(standalone){
     const hadFocus=disclosure.contains(document.activeElement)||document.activeElement===document.body;
     if(!pending(row))disclosure.remove();
     if(hadFocus){heading.tabIndex=-1;(card.hidden?filterButtons.get(selectedFilter):heading)?.focus({preventScroll:true});}
    }
   }catch{if(current()){notice.textContent=reflection?'Could not send. Your text is preserved. Reload if the explanation changed.':'Reply could not be sent. Your text is preserved; refresh if the request changed.';send.disabled=reply.disabled=false;}}
   finally{
    delete form.dataset.sending;
    if(current()){
     controls();
     if(pendingTarget){const next=pendingTarget;pendingTarget=null;void loadTarget(next);}
    }
   }
  });
 }
 function sort(){for(const entry of [...records.values()].sort((a,b)=>Number(!pending(a.row))-Number(!pending(b.row))||(b.row.updatedAt?.toMillis?.()||b.row.submittedAt?.toMillis?.()||0)-(a.row.updatedAt?.toMillis?.()||a.row.submittedAt?.toMillis?.()||0)))list.append(entry.card);}
 async function load(reset=true){
  if(busy||sending()||!current())return;
  if(reset&&dirty()&&!(await appConfirm(standalone?'Refreshing will clear your unsent replies. Saved replies will stay in the inbox.':'Refresh requests and discard your unsent guidance?',
   standalone?{title:'Refresh inbox?',confirmLabel:'Refresh inbox'}:{})))return;
  if(busy||sending()||!current())return;
  busy=true;controls();state.textContent=reset?'Loading '+(reflection?(standalone?'review responses':'explanations'):(standalone?'questions':'requests'))+'…':'Loading the next page…';
  try{
   const [snapshot,latestMembers]=await Promise.all([
    getDocsFromServer(query(collection(db,name),where('classId','==',classroom.id),orderBy(documentId()),...(!reset&&cursor?[startAfter(cursor)]:[]),limit(101))),
    reset&&loadMembers?loadMembers():null
   ]);if(!current())return;
   if(latestMembers)allowed=new Set(latestMembers.map(member=>member.userId));
   const docs=snapshot.docs.slice(0,100);if(reset){records.clear();list.replaceChildren();pageCount=0;}
   for(const document of docs)render({...document.data(),id:document.id});
   cursor=docs.at(-1)||null;hasMore=snapshot.docs.length>100;loaded=true;pageCount++;
   if(targetId&&!records.has(targetId))pendingTarget=targetId;
   sort();
   if(targetId&&records.has(targetId))showTarget();
   else{update();host.dataset.followupsLoaded='true';host.dispatchEvent(new Event('followups:loaded'));}
  }catch{if(current())state.textContent=(reflection?'Understanding checks':'Requests')+' could not load. '+(records.size?'Previously loaded records and unsent text are kept. ':'')+'Use '+(reset?'Refresh':'Load more')+' to try again. No automatic retry was sent.';}
  finally{busy=false;if(current()){controls();if(pendingTarget){const id=pendingTarget;pendingTarget=null;loadTarget(id);}}}
 }
 async function loadTarget(id){
  if(!current()||typeof id!=='string'||!id||id.includes('/')||id.length>1500)return;
  targetId=id;if(busy||sending()){pendingTarget=id;return;}if(records.has(id)){showTarget();return;}
  busy=true;controls();targetRetry.hidden=true;targetState.textContent='Finding the selected request in this classroom...';
  try{
   const [snapshot,latestMembers]=await Promise.all([
    getDocsFromServer(query(collection(db,name),where('classId','==',classroom.id),where(documentId(),'==',id),limit(1))),
    loadMembers?loadMembers():null
   ]);if(!current()||targetId!==id)return;
   if(latestMembers)allowed=new Set(latestMembers.map(member=>member.userId));
   for(const document of snapshot.docs)render({...document.data(),id:document.id});sort();
   if(records.has(id)){showTarget();return;}
   else targetState.textContent='This request is unavailable or no longer belongs to a current class member.';
   host.dataset.followupsLoaded='true';host.dispatchEvent(new Event('followups:loaded'));
  }catch{if(current()&&targetId===id){targetState.textContent='The selected request could not load. Your current records and text are kept.';targetRetry.hidden=false;}}
  finally{
   busy=false;
   if(current()){
    controls();
    if(pendingTarget){const next=pendingTarget;pendingTarget=null;void loadTarget(next);}
    else if(standalone&&!targetId&&!loaded)void load(true);
   }
  }
 }
 function showTarget(){
  selectedFilter='all';
  const select=filterButtons.get('select');
  if(select)select.value='all';
  targetState.textContent=standalone?'':'Selected request loaded directly; no need to load all earlier pages.';
  targetRetry.hidden=true;
  update();
  host.dataset.followupsLoaded='true';
  host.dispatchEvent(new Event('followups:loaded'));
 }
 refresh.addEventListener('click',async ()=>(await load(true)));more.addEventListener('click',async ()=>(await load(false)));targetRetry.addEventListener('click',()=>loadTarget(targetId));
 host.addEventListener('followups:target',event=>{
  const id=event.detail?.id;
  if(standalone&&!id){targetId=pendingTarget=null;targetState.textContent='';targetRetry.hidden=true;if(!loaded&&!busy)void load(true);return;}
  void loadTarget(id);
 });
 if(standalone)host.addEventListener('followups:reopen',()=>{if(!dirty()&&!sending()&&!busy)void load(true);});
 if (standalone) queueMicrotask(() => {if(!targetId)void load(true);});
 else {
  host.addEventListener('toggle',async ()=>{if(host.open&&!loaded&&!targetId)(await load(true));});
  if(!reflection)queueMicrotask(async ()=>(await load(true)));
 }
 return host;
}

export function renderTeacherReflectionQueue(parent,classroom,members,studentName,isCurrent,options){return renderTeacherFollowupInbox(parent,classroom,members,studentName,isCurrent,'explanation',options);}
function renderUnderstanding(parent,reference,request,current,reload){
 const panel=node('div','',parent,'help-understanding');node('strong','Did this explanation help?',panel);
 const notice=node('p',request.understanding==='understood'?'You told your teacher you understand.':request.understanding==='needs-help'?'Your teacher knows you still need help.':'Choose a response when you have read the guidance.',panel);notice.setAttribute('role','status');
 const actions=node('div','',panel,'class-feedback-actions');
 for(const [value,label] of [['understood','I understand'],['needs-help','I still need help']]){const button=node('button',label,actions,'text-button');button.type='button';button.setAttribute('aria-pressed',String(request.understanding===value));button.addEventListener('click',async()=>{if(!current())return;actions.querySelectorAll('button').forEach(b=>b.disabled=true);notice.textContent='Saving your response...';try{await runTransaction(db,async tx=>{const snapshot=await tx.get(reference);if(!current()||!snapshot.exists()||snapshot.data().revision!==request.revision||snapshot.data().answeredAt?.toMillis?.()!==request.answeredAt?.toMillis?.())throw Error('changed');tx.update(reference,{understanding:value,understandingAt:serverTimestamp()});});if(current()){parent.closest('.student-class-card')?.dispatchEvent(new CustomEvent('class-help-changed'));await reload();}}catch{if(current()){notice.textContent='Could not save your response. Refresh the request if your teacher replied again.';actions.querySelectorAll('button').forEach(b=>b.disabled=false);}}});}
}
export function renderClassReplyIndicator(card, classroom, isCurrent) {
 const user = auth.currentUser;
 const overview = card.querySelector('.class-overview-view');
 if (!user || !overview) return;

 const strip = node('section', '', overview, 'class-reply-indicator');
 overview.prepend(strip);
 strip.setAttribute('aria-label', 'Replies from your teacher');
 strip.hidden = true;
 let loading = false;
 const current = () => isCurrent() && auth.currentUser === user && card.isConnected;

 const load = async () => {
  if (loading) return;
  loading = true;
  try {
   const snapshot = await getDocsFromServer(query(collection(db, 'classHelpRequests'),
    where('classId', '==', classroom.id), where('userId', '==', user.uid), orderBy(documentId()), limit(100)));
   if (!current()) return;
   const requests = new Map(snapshot.docs.map(doc => {
    const request = doc.data();
    return [request.assignmentId, request];
   }));
   const replies = [];
   const waiting = [];
   for (const item of card.querySelectorAll('.class-assignment')) {
    const request = requests.get(item.dataset.assignmentId);
    item.dataset.waiting = String(request?.status === 'open' || request?.understanding === 'needs-help');
    if (request?.status === 'answered' && !request.understanding &&
        item.querySelector('.mission-help:not(.review-reflection)')) replies.push(item);
    if (item.dataset.ended !== 'true' &&
        (request?.status === 'open' || request?.understanding === 'needs-help')) waiting.push(item);
   }
   card.dispatchEvent(new CustomEvent('class-help-state'));
   strip.replaceChildren();
   strip.hidden = !replies.length && !waiting.length;
   if (strip.hidden) return;
   strip.dataset.state = replies.length ? 'reply' : 'waiting';
   node('h3', replies.length
    ? replies.length === 1 ? 'Your teacher replied' : `${replies.length} replies from your teacher`
    : 'Waiting for your teacher', strip);
   const list = node('ul', '', strip, 'class-reply-list');
   for (const item of [...replies, ...waiting]) {
    const hasReply = replies.includes(item);
    const row = node('li', '', list);
    const title = item.querySelector('h4')?.textContent || 'Assigned activity';
    node('strong', title, row);
    const button = node('button', hasReply ? 'Read reply' : 'View request', row, 'text-button');
    button.type = 'button';
    button.setAttribute('aria-label', `${hasReply ? 'Read teacher’s reply' : 'View help request'} for ${title}`);
    if (!hasReply) node('small', 'Waiting for a reply', row, 'class-reply-status');
    button.addEventListener('click', () => {
     if (!current()) return;
     card.dispatchEvent(new CustomEvent('class-open-activities', {
      detail: {assignmentId: item.dataset.assignmentId, activityType: item.dataset.assignmentType, help: true}
     }));
    });
   }
  } catch {
   if (current()) {
    strip.hidden = false;
    strip.dataset.state = 'unavailable';
    strip.replaceChildren();
    node('p', 'Teacher replies could not load. Open an activity to check its help request.', strip);
   }
  } finally {
   loading = false;
  }
 };
 card.addEventListener('class-help-changed', load);
 queueMicrotask(load);
}
export function renderMissionHelp(parent,classroom,assignment,isCurrent){
 const user=auth.currentUser;if(!user||classroom.status!=='active')return;
 const ended=['closed','withdrawn'].includes(assignment.status);const host=node('details','',parent,'mission-help');node('summary',ended?'Read help and teacher replies':'Ask your teacher for help',host);
 node('p','Only you and your teacher can read this request. You can keep learning while you wait.',host);
 const state=node('p','',host,'class-feedback-status');state.setAttribute('role','status');
 const history=node('div','',host,'mission-help-history'),form=node('form','',host,'mission-help-form');
 const reasonLabel=node('label','What do you need help with?',form),reason=node('select','',reasonLabel);for(const [value,label] of Object.entries(helpReasons))node('option',label,reason).value=value;
 const messageLabel=node('label','Tell your teacher more (optional)',form),message=node('textarea','',messageLabel);message.maxLength=500;message.rows=3;message.placeholder='Which idea or activity is confusing?';
 const send=node('button','Send help request',form,'text-button');send.type='submit';
 const retry=node('button','Refresh request',host,'text-button');retry.type='button';
 const reference=doc(db,'classHelpRequests',classroom.id+'_'+user.uid+'_'+assignment.id);
 let loaded=false,busy=false,refreshBeforeSend=false;
 const current=()=>isCurrent()&&auth.currentUser===user&&host.isConnected;
 const load=async ({confirmedWrite=false}={})=>{
  if(busy)return;
  busy=true;send.disabled=true;retry.disabled=true;
  state.textContent='Checking your request...';
  try{
   const snapshot=await getDocFromServer(reference);
   if(!current())return;
   const request=snapshot.exists()?snapshot.data():null;
   history.replaceChildren();
   loaded=true;
   refreshBeforeSend=false;
   form.hidden=ended||request?.status==='open';
   parent.dataset.waiting=String(request?.status==='open'||request?.understanding==='needs-help');
   parent.closest('.student-class-card')?.dispatchEvent(new CustomEvent('class-help-state'));
   if(!request){
    state.textContent=ended?'This activity has ended. New help requests are closed.':'Choose a reason and send your request.';
    return;
   }
   node('strong',helpReasons[request.reason]||'Help requested',history);
   if(request.message)node('p',request.message,history,'class-feedback-body');
   if(request.status==='answered'){
    node('h5','Your teacher replied',history);
    node('p',request.response,history,'class-feedback-body');
    renderUnderstanding(history,reference,request,current,()=>load());
    state.textContent='Tell your teacher whether this explanation helped. Your response does not complete the mission.';
    send.textContent='Ask a follow-up question';
   }else{
    state.textContent='Sent to your teacher. You do not need to send this again.';
   }
  }catch{
   if(current()){
    form.hidden=true;
    state.textContent=confirmedWrite?'Your request was sent. Use Refresh request to view it.':'Your request could not load. Refresh the request to try again.';
   }
  }finally{
   busy=false;
   if(current()){send.disabled=refreshBeforeSend;retry.disabled=false;}
  }
 };
 host.addEventListener('toggle',()=>{if(host.open&&!loaded)load();});retry.addEventListener('click',load);
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(ended||!current()||busy||form.hidden||refreshBeforeSend)return;
  busy=true;send.disabled=true;retry.disabled=true;
  message.readOnly=true;reason.disabled=true;
  const values={reason:reason.value,message:message.value.trim()};
  let intendedRevision, confirmed=false;
  state.textContent='Sending...';
  try{
   await runTransaction(db,async tx=>{
    intendedRevision=undefined;
    const snapshot=await tx.get(reference);
    if(!current())throw Error('Session changed');
    const old=snapshot.exists()?snapshot.data():null;
    if(old?.status==='open')throw Error('already-open');
    intendedRevision=(old?.revision||0)+1;
    tx.set(reference,{classId:classroom.id,userId:user.uid,assignmentId:assignment.id,
     assignmentKind:assignment.assignmentType==='targeted-review'?'targeted-review':'class-goal',
     chapterId:assignment.chapterId,missionId:assignment.missionId,...values,status:'open',response:'',
     answeredAt:null,understanding:'',understandingAt:null,createdAt:old?.createdAt||serverTimestamp(),
     updatedAt:serverTimestamp(),revision:intendedRevision});
   });
   confirmed=true;
  }catch(error){
   if(!current())return;
   if(intendedRevision!==undefined){
    const snapshot=await getDocFromServer(reference).catch(()=>null);
    const saved=snapshot?.exists()?snapshot.data():null;
    confirmed=saved?.revision===intendedRevision&&saved?.reason===values.reason&&saved?.message===values.message;
   }
   if(!current())return;
   if(!confirmed){
    refreshBeforeSend=true;
    state.textContent=error.message==='already-open'
     ? 'A request is already waiting for your teacher. Use Refresh request to see it.'
     : 'We couldn’t confirm the request. Your text is still here. Use Refresh request before sending again.';
   }
  }finally{
   busy=false;
   if(current()){send.disabled=refreshBeforeSend;retry.disabled=false;message.readOnly=false;reason.disabled=false;}
  }
  if(confirmed&&current()){
   message.value='';
   parent.closest('.student-class-card')?.dispatchEvent(new Event('class-help-changed'));
   await load({confirmedWrite:true});
  }
 });
}

export function renderTeacherHelp(parent,classroom,members,studentName,isCurrent,options){return renderTeacherFollowupInbox(parent,classroom,members,studentName,isCurrent,'help',options);}

export function renderClassmates(parent, classroom, isCurrent) {
    const user = auth.currentUser;
    if (!user) return;

    const section = node('section', '', parent, 'classmates-panel class-leaderboard');
    const header = node('header', '', section, 'classmates-intro');
    const heading = node('div', '', header, 'leaderboard-heading');
    const trophy = node('span', '', heading, 'leaderboard-trophy');
    // Decorative badge, independent of the student's rank.
    trophy.innerHTML = '<svg viewBox="0 0 64 64" width="56" height="56" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="M15 14H6c0 12 5 19 16 20m27-20h9c0 12-5 19-16 20" stroke="#efb451" stroke-width="4"/><path d="M29 35h6v12l9 4v4H20v-4l9-4z" fill="#efb451"/><path d="M15 10h34c0 21-7 30-17 30S15 31 15 10" fill="#ffda78"/><path d="M32 10h17c0 21-7 30-17 30z" fill="#f1b94d"/><path d="M14 10h36M19 55h26" stroke="#ffedaf" stroke-width="4"/><path d="m32 15 3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" fill="#885326"/></svg>';
    trophy.setAttribute('aria-hidden', 'true');
    const intro = node('div', '', heading);
    const title = node('h3', 'Class leaderboard', intro);
    title.id = 'class-directory-' + encodeURIComponent(classroom.id);
    section.setAttribute('aria-labelledby', title.id);
    const period = node('p', '', intro, 'leaderboard-period');
    const dateFormat = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });
    function showWeek(week) {
        period.textContent = 'This week: ' + dateFormat.formatRange(week.start, week.end - 1);
    }
    showWeek(leaderboardWeek());
    node('p', 'Each new mission you finish counts once. Equal scores share a rank.', intro, 'leaderboard-description');
    const layout = node('div', '', section, 'classmates-layout leaderboard-layout');
    const directory = node('div', '', layout, 'classmates-directory');
    const status = node('p', '', directory, 'classmates-status');
    status.setAttribute('role', 'status');
    const refresh = node('button', 'Try again', directory, 'text-button');
    refresh.type = 'button';
    refresh.hidden = true;
    const empty = node('div', '', directory, 'classmates-empty');
    empty.hidden = true;
    node('strong', 'No classmates on the board yet', empty);
    const standingsLabels = node('div', '', directory, 'leaderboard-labels');
    standingsLabels.setAttribute('aria-hidden', 'true');
    for (const label of ['Rank', 'Classmate', 'Missions finished']) node('span', label, standingsLabels);
    standingsLabels.hidden = true;
    const list = node('ul', '', directory, 'classmates-list leaderboard-standings');
    list.setAttribute('aria-label', 'Leaderboard rankings');
    list.setAttribute('role', 'list');
    const pager = node('div', '', directory, 'classmates-pager');
    pager.hidden = true;
    const previous = node('button', 'Previous', pager, 'text-button');
    previous.type = 'button';
    const pageLabel = node('span', '', pager);
    pageLabel.setAttribute('role', 'status');
    const next = node('button', 'Next', pager, 'text-button');
    next.type = 'button';
    const cap = node('p', '', directory, 'classmates-limit');

    const sidebar = node('section', '', layout, 'classmates-sharing leaderboard-summary');
    layout.prepend(sidebar);
    node('h4', 'Your progress this week', sidebar);
    const metrics = node('div', '', sidebar, 'leaderboard-metrics');
    sidebar.hidden = true;
    const rankMetric = node('div', '', metrics, 'leaderboard-metric');
    rankMetric.hidden = true;
    const sharingState = node('strong', '', rankMetric);
    node('span', 'Class rank', rankMetric);
    const missionMetric = node('div', '', metrics, 'leaderboard-metric');
    const personalProgress = node('strong', '', missionMetric);
    node('span', 'New missions this week', missionMetric);
    const nextStep = node('p', '', sidebar, 'leaderboard-next-step');
    nextStep.hidden = true;
    const journey = node('a', 'Go to My Journey', sidebar, 'lp-button lp-button-primary leaderboard-journey');
    journey.href = 'my-journey.html';
    journey.hidden = true;
    const findMe = node('button', 'Find my row', sidebar, 'text-button');
    findMe.type = 'button';
    findMe.hidden = true;
    node('p', 'A new week starts every Monday at midnight, Philippine time.', directory, 'leaderboard-rules');
    const pageSize = 12, readLimit = 100;
    const names = new Intl.Collator('en-PH', { sensitivity: 'base' });
    let entries = [], avatars = new Map(), page = 0, loadedWeek = null, busy = false;
    const current = () => isCurrent() && auth.currentUser === user && section.isConnected;

    function render() {
        const pages = Math.max(1, Math.ceil(entries.length / pageSize));
        page = Math.min(page, pages - 1);
        const start = page * pageSize;
        empty.hidden = entries.length > 0;
        standingsLabels.hidden = entries.length === 0;
        list.replaceChildren();
        for (const row of entries.slice(start, start + pageSize)) {
            const item = node('li', '', list);
            item.dataset.rank = String(row.rank);
            const rankCell = node('div', '', item, 'leaderboard-rank-cell');
            node('strong', '#' + row.rank, rankCell, 'classmate-rank');
            if (row.tied) node('small', 'Tied', rankCell, 'leaderboard-tie');
            const own = row.id === user.uid;
            if (own) {
                item.classList.add('is-current-student');
                item.setAttribute('aria-current', 'true');
            }
            const learner = node('div', '', item, 'leaderboard-learner');
            const avatar = node('span', '', learner, 'classmate-avatar');
            avatar.setAttribute('aria-hidden', 'true');
            renderAvatarPortrait(avatar, avatars.get(row.avatarId), Array.from(row.displayName)[0].toLocaleUpperCase());
            if (['none','bamboo','sunburst','guardian','compass','navigator'].includes(row.frameId)) {
                avatar.dataset.levelFrame = row.frameId;
            }
            const identity = node('div', '', learner, 'leaderboard-identity');
            const name = node('div', '', identity, 'leaderboard-name');
            node('strong', row.displayName, name).translate = false;
            if (own) node('span', 'You', name, 'classmate-membership');
            if (Number.isSafeInteger(row.level) && row.level > 0) node('span', 'Level ' + row.level, identity, 'leaderboard-level');
            const score = node('span', String(row.finishedMissions), item, 'classmate-mission-total');
            score.setAttribute('aria-label', row.finishedMissions + (row.finishedMissions === 1 ? ' mission finished this week' : ' missions finished this week'));
        }
        previous.disabled = page === 0;
        next.disabled = page >= pages - 1;
        pageLabel.textContent = 'Page ' + (page + 1) + ' of ' + pages;
        pager.hidden = pages === 1;
    }

    async function load({ refreshCatalog = false } = {}) {
        if (!current() || busy) return;
        busy = true;
        refresh.disabled = true;
        refresh.hidden = true;
        status.textContent = 'Loading leaderboard...';
        try {
            const week = leaderboardWeek();
            showWeek(week);
            if (loadedWeek !== week.key) {
                sidebar.hidden = true;
                cap.textContent = '';
                entries = [];
                page = 0;
                empty.hidden = true;
                list.replaceChildren();
                standingsLabels.hidden = pager.hidden = true;
                sharingState.textContent = personalProgress.textContent = '';
                findMe.hidden = rankMetric.hidden = nextStep.hidden = journey.hidden = true;
            }
            const state = await syncLeaderboardEntry(classroom.id, user.uid, week, classroom.status === 'active');
            if (!current()) return;
            const roster = collection(db, 'classes', classroom.id, 'classmates');
            const {docs} = await getDocsFromServer(query(roster, orderBy('verifiedRankingKey', 'desc'), startAt(week.key + weeklyRankingStride - 1), endAt(week.key), limit(readLimit + 1)));
            if (!current()) return;
            const capped = docs.length > readLimit;
            const readEntry = snapshot => {
                const {displayName, avatarId, frameId, verifiedRankingKey, level} = snapshot.data();
                return {id: snapshot.id, displayName: String(displayName || '').trim() || 'Classmate', avatarId, frameId, level, finishedMissions: verifiedRankingKey - week.key};
            };
            const rows = docs.map(readEntry).sort((a, b) =>
                b.finishedMissions - a.finishedMissions || names.compare(a.displayName, b.displayName) || a.id.localeCompare(b.id));
            let own = rows.find(row => row.id === user.uid);
            if (!own) {
                const ownEntry = await getDocFromServer(doc(db, 'classes', classroom.id, 'classmates', user.uid));
                if (!current()) return;
                const ownKey = ownEntry.data()?.verifiedRankingKey;
                if (ownKey >= week.key && ownKey < week.key + weeklyRankingStride) own = readEntry(ownEntry);
            }
            if (rows.some(row => row.avatarId)) {
                const catalog = await loadAvatarCatalog(refreshCatalog).catch(() => []);
                if (!current()) return;
                avatars = new Map(catalog.map(avatar => [avatar.id, avatar]));
            }

            loadedWeek = week.key;
            let rank = 0;
            entries = rows.slice(0, readLimit).map((row, index) => {
                const tiedAbove = row.finishedMissions === rows[index - 1]?.finishedMissions;
                if (!tiedAbove) rank = index + 1;
                const tied = tiedAbove || row.finishedMissions === rows[index + 1]?.finishedMissions;
                return { ...row, rank, tied };
            });
            const ranked = entries.find(row => row.id === user.uid);
            const hasPublicRank = Boolean(ranked);
            sidebar.hidden = false;
            rankMetric.hidden = !hasPublicRank;
            sharingState.textContent = hasPublicRank ? '#' + ranked.rank + (ranked.tied ? ' (tied)' : '') : '';
            nextStep.hidden = hasPublicRank;
            nextStep.textContent = state.total === 0
                ? 'Finish one new mission this week to get your first rank.'
                : own ? 'The board shows the top 100 classmates.' : 'Your rank will appear after your mission total is saved.';
            journey.hidden = state.total !== 0;
            personalProgress.textContent = String(state.total);
            findMe.hidden = !hasPublicRank;
            cap.textContent = capped ? 'Showing the top 100 entries.' : '';
            status.textContent = '';
            render();
        } catch {
            if (current()) {
                status.textContent = 'The leaderboard could not load.';
                refresh.hidden = false;
            }
        } finally {
            busy = false;
            if (current()) refresh.disabled = false;
        }
    }

    findMe.addEventListener('click', () => {
        const ownIndex = entries.findIndex(row => row.id === user.uid);
        if (ownIndex < 0) return;
        page = Math.floor(ownIndex / pageSize);
        render();
        const ownRow = list.querySelector('.is-current-student');
        if (ownRow) {
            ownRow.tabIndex = -1;
            ownRow.focus({preventScroll:true});
            ownRow.scrollIntoView({block:'center'});
        }
    });
    function changePage(delta) {
        page += delta;
        render();
        const first = list.firstElementChild;
        if (!first) return;
        first.tabIndex = -1;
        first.focus({preventScroll:true});
        standingsLabels.scrollIntoView({block:'start'});
    }
    previous.addEventListener('click', () => changePage(-1));
    next.addEventListener('click', () => changePage(1));
    refresh.addEventListener('click', () => load({refreshCatalog: true}));
    section.addEventListener('classmates:open', () => { void load(); });
}
