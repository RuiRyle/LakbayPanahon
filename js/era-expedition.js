import {auth,db} from './firebase-config.js';
import {collection,getDocs,query,where} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {chapterArtworkFor} from './chapter-artwork.js';

const artNames={
 'early-philippine-communities':'maritime',
 'spanish-exploration-colonial-rule':'navigation',
 'colonial-economic-social-cultural-change':'archive',
 'resistance-national-consciousness':'voices'
};
// Scroll only after a learner opens a section, leaving its close control in reach.
for(const fold of document.querySelectorAll('.era-fold')){
 fold.addEventListener('toggle',()=>{
  if(!fold.open||fold.hidden||fold.dataset.error)return;
  const summary=fold.querySelector('summary');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||document.body.classList.contains('lakbay-reduce-motion');
  const start=window.scrollY;
  const reveal=()=>{
   if(!fold.open||fold.hidden||window.scrollY!==start)return;
   const top=(document.querySelector('.topbar')?.getBoundingClientRect().bottom||0)+12;
   const bounds=summary.getBoundingClientRect();
   if(bounds.top>top && bounds.bottom+240>innerHeight){
    window.scrollBy({top:bounds.top-top,behavior:reduced?'instant':'smooth'});
   }
  };
  // Wait for the expanding panel to create enough scrollable space.
  if(!reduced && CSS.supports('interpolate-size:allow-keywords'))setTimeout(reveal,310);
  else reveal();
 });
}
let renderVersion=0;
const text=(tag,value,cls)=>{const node=document.createElement(tag);node.textContent=value;if(cls)node.className=cls;return node;};
document.addEventListener('lakbay:era-rendered',async event=>{
 const version=++renderVersion,uid=auth.currentUser?.uid;
 const {era,destinations}=event.detail;
 const art=document.getElementById('eraOverviewArt');art.replaceChildren();
 const image=document.createElement('img');
 const scene=era.id==='early-philippine-communities'?'../assets/story/chapter3-mission1-scene1.png':null;
 image.src=scene||'../assets/atlas/'+(artNames[era.id]||'navigation')+'.svg';image.alt='';image.decoding='async';
 art.dataset.artwork=scene?'historical':'symbolic';
 image.addEventListener('error',()=>{image.src='../assets/atlas/'+(artNames[era.id]||'navigation')+'.svg';art.dataset.artwork='symbolic';art.querySelector('.era-art-caption').textContent='Symbolic editorial illustration';},{once:true});
 art.append(image,text('span',scene?'Maritime trade':'Era illustration','era-art-caption'));
 const percent=destinations.length?Math.round(destinations.filter(row=>row.isCompleted).length/destinations.length*100):0;
 document.getElementById('eraCompletionPercent').textContent=percent+'%';
 const cards=[...document.querySelectorAll('#chapterList .chapter-card')];
 let currentMarked=false;
 for(const [index,card]of cards.entries()){
  const destination=destinations[index];if(!destination)continue;
  const available=destination.isUnlocked&&destination.isContentReady;
  card.dataset.expeditionState=destination.isCompleted?'completed':available&&!currentMarked?'current':available?'available':'locked';
  if(available&&!destination.isCompleted&&!currentMarked)currentMarked=true;
  const button=card.querySelector('.chapter-button');
  button.classList.add('lp-button',button.disabled?'lp-button-secondary':'lp-button-primary');
  if(available)button.textContent=destination.isCompleted?'Review Chapter':'Open chapter';
  if(!available){
   const hint=text('p',destination.lockedReason || 'This chapter is unavailable.','era-chapter-requirement');
   card.querySelector('.chapter-content').append(hint);
   button.hidden = true;
  }
  const progress=text('p','Checking saved mission progress…','era-mission-progress');card.querySelector('.chapter-content').insertBefore(progress,button);
  const side=text('div','','era-chapter-actions');
  const status=card.querySelector('.chapter-label');
  if(status){
   const label=destination.chapter.displayLabel||'Chapter '+(destination.chapter.order??index+1);
   const state=!destination.isContentReady?'Coming soon':!available?'Locked':destination.isCompleted?'Complete':card.dataset.expeditionState==='current'?'You are here':'Ready';
   status.textContent=state;
   card.querySelector('.chapter-content').prepend(text('span',label,'era-chapter-index'));
   side.append(status);
  }
  side.append(button);
  const requirement=card.querySelector('.era-chapter-requirement');if(requirement)side.append(requirement);
  card.append(side);
  const milestone=card.querySelector('.chapter-number');const visual=text('div','','era-chapter-visual');

  const chapterArtwork=chapterArtworkFor(destination.chapter.id);
  if(chapterArtwork){const thumb=document.createElement('img');thumb.src=chapterArtwork.src;thumb.alt='';thumb.loading='lazy';thumb.decoding='async';thumb.addEventListener('error',()=>thumb.remove(),{once:true});visual.append(thumb);}
  if(milestone){
   if(chapterArtwork)milestone.remove();
   else visual.append(milestone);
  }
  card.prepend(visual);
  if(!available)progress.hidden=true;
  if(card.dataset.expeditionState==='current')card.setAttribute('aria-current','step');
  if(available){
   const description=card.querySelector('.chapter-content > p:not(.era-mission-progress)');
   if(description?.textContent.trim()){
    const summary=text('summary','What’s in this chapter?');
    const preview=text('details','','era-chapter-about');
    description.before(preview);
    preview.append(summary,description);
   }
  }
  if (available && chapterArtwork) button.addEventListener('click', () => {
   if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('lakbay-reduce-motion')) return;
   const image = visual.querySelector('img');
   if (!image?.naturalWidth) return;
   const {x,y,width,height} = image.getBoundingClientRect();
   if (width < 1 || height < 1 || y >= innerHeight || y + height <= 0) return;
   try {
    sessionStorage.setItem('lakbay-chapter-art-handoff', JSON.stringify({
     chapter:destination.chapter.id, x,y,width,height, at:Date.now()
    }));
   } catch {}
  }, {capture:true});
 }
 // The existing objectives remain intact; icons are purely decorative.
 for(const item of document.querySelectorAll('#eraDiscoveryList li'))item.classList.add('era-discovery-tile');
 if(!uid)return;
 try{
  const [missions,progress,drafts]=await Promise.all([
   getDocs(query(collection(db,'missions'),where('status','==','active'))),
   getDocs(query(collection(db,'studentProgress'),where('userId','==',uid))),
   getDocs(query(collection(db,'studentLearningDrafts'),where('userId','==',uid))).catch(()=>null)
  ]);
  if(version!==renderVersion||auth.currentUser?.uid!==uid)return;
  const catalog=missions.docs.map(row=>({...row.data(),id:row.id}));
  const chaptersByMission=new Map(catalog.map(row=>[row.id,row.chapterId]));
  const owned=new Set(progress.docs.map(row=>row.data()).filter(row=>row.userId===uid&&row.completed===true&&
   (row.chapterId==null||row.chapterId===chaptersByMission.get(row.missionId))).map(row=>row.missionId));
  const current=destinations.find(row=>row.isUnlocked&&row.isContentReady&&!row.isCompleted);
  if(current){
   const started=catalog.some(row=>row.chapterId===current.chapter.id&&owned.has(row.id))||
    drafts?.docs.some(doc=>doc.data().userId===uid&&doc.data().chapterId===current.chapter.id);
   const action=document.getElementById('eraContinue');
   const verb=started?'Continue':drafts?'Start':'Open';
   action.textContent=verb+' chapter';
   action.setAttribute('aria-label',verb+' chapter: '+current.chapter.title);
  }
  cards.forEach((card,index)=>{const destination=destinations[index];if(!destination)return;const rows=catalog.filter(row=>row.chapterId===destination.chapter.id);const done=rows.filter(row=>owned.has(row.id)).length;const label=card.querySelector('.era-mission-progress');if(label.hidden)return;label.textContent=rows.length?done+' / '+rows.length+' missions complete':'No missions published yet';
   if(rows.length){const meter=document.createElement('progress');meter.max=rows.length;meter.value=done;meter.setAttribute('aria-label','Mission progress: '+destination.chapter.title);label.append(meter);}
  });
 }catch{if(version===renderVersion&&auth.currentUser?.uid===uid)for(const card of cards)card.querySelector('.era-mission-progress').textContent='Mission progress unavailable. Chapter access is unchanged.';}
});
window.addEventListener('pagehide',()=>{renderVersion++;});
