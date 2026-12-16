import {auth,db} from './firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js';
import {collection,getDocs,limit,query,where} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {instructionalSnapshot} from './instructional-snapshot.js';
import {loadEras} from './chapters.js';

const atlas=document.getElementById('expeditionAtlas'),cards=document.getElementById('eraList');
const dialog=document.getElementById('atlasPreview'),content=document.getElementById('atlasPreviewContent');
const node=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;};
const rows=snapshot=>snapshot.docs.map(doc=>({...doc.data(),id:doc.id}));
let generation=0,catalog=null,returnFocus=null;
const unlockNotice=node('p', '', 'atlas-unlock-notice');
unlockNotice.setAttribute('role', 'status');
unlockNotice.hidden=true;
atlas.before(unlockNotice);
// Each scene evokes a particular place and moment within a longer era.
const islandArtByEra = new Map([
 ['early-philippine-communities', 'floating-island-communities.png'],
 ['spanish-exploration-colonial-rule', 'floating-island-voyages.png'],
 ['colonial-economic-social-cultural-change', 'floating-island-colonial.png'],
 ['resistance-national-consciousness', 'floating-island-reform.png']
]);
function preview(era,chapters,trigger){
 returnFocus=trigger;
 const header=node('div','','unlock-banner');
 const art=trigger.querySelector('.atlas-island-art').cloneNode();
 art.className='unlock-art';
 const stage=trigger.querySelector('.atlas-island-stage').textContent;
 const title=node('h2',era.title||'Historical destination');
 title.id='atlasPreviewTitle';
 header.append(art,node('span',stage+' · Locked','unlock-label'),title);
 const body=node('div','','unlock-body');
 body.tabIndex=0;
 body.setAttribute('role','region');
 body.setAttribute('aria-label','How to unlock');
 const ids=[...new Set(Array.isArray(era.requiredChapterIds)?era.requiredChapterIds:[])];
 const remaining=ids.filter(id=>!catalog.completed.has(id));
 const next=catalog.chapters.find(chapter=>chapter.id===remaining[0]);
 const done=ids.length-remaining.length;
 body.append(node('h3','How to unlock this island'));
 if(remaining.length){
  const meter=node('progress','');
  meter.max=ids.length;meter.value=done;
  meter.setAttribute('aria-label','Required chapters finished');
  body.append(node('p',done+' of '+ids.length+' required chapters finished','unlock-count'),meter);
  if(next?.title){
   const step=node('div','','unlock-next');
   step.append(node('span','Next chapter'),node('strong',next.title));
   body.append(step);
  }
  const checklist=node('details','');
  const list=node('ol','','unlock-list');
  for(const id of ids){
   const item=node('li','');
   const finished=catalog.completed.has(id);
   item.dataset.done=String(finished);
   const mark=node('span',finished?'✓':String(list.children.length+1));
   if(finished)mark.setAttribute('aria-label','Finished');
   item.append(mark,node('span',catalog.chapters.find(c=>c.id===id)?.title||'Chapter information unavailable'));
   list.append(item);
  }
  checklist.append(node('summary','All required chapters ('+ids.length+')'),list);
  body.append(checklist);
 }else body.append(node('p',era.unlockMessage||'Finish the earlier chapters to open this island.'));
 const about=node('details','','unlock-about');
 about.append(node('summary','What’s on this island?'));
 if(era.dateRange)about.append(node('p',era.dateRange,'atlas-period'));
 if(era.description)about.append(node('p',era.description));
 const goals=Array.isArray(era.learningObjectives)?era.learningObjectives.filter(item=>typeof item==='string'&&item.trim()):[];
 for(const [label,items] of [['Chapters',chapters.map(c=>c.title||'Historical chapter')],['What you’ll learn',goals]]){
  if(!items.length)continue;
  const list=node('ul','');
  for(const item of items)list.append(node('li',item));
  about.append(node('strong',label),list);
 }
 if(about.children.length>1)body.append(about);
 const actions=node('div','','unlock-actions');
 const back=node('button','Back to map');
 back.type='button';back.onclick=()=>dialog.close();
 actions.append(back);
 const current=atlas.querySelector('a[aria-current="step"]');
 if(current){
  const go=node('a','Go to '+current.querySelector('.atlas-era-number').textContent+' →');
  go.href=current.href;
  actions.append(go);
 }
 content.replaceChildren(header,body,actions);
 if(!dialog.open)dialog.showModal();
}
function makeIslandGate() {
 const gate = node('span', '', 'atlas-island-gate');
 gate.setAttribute('aria-hidden', 'true');
 gate.append(node('span', '', 'atlas-island-lock'));
 return gate;
}

const svgNode = name => document.createElementNS('http://www.w3.org/2000/svg', name);
let routeObserver, mapPositionEvents, shownCurrentEra;
function stopMapLayout() {
 routeObserver?.disconnect();
 mapPositionEvents?.abort();
}

function markSeaCheckpoint(layer, point) {
 const mark = svgNode('path');
 mark.setAttribute('class', 'atlas-sea-checkpoint');
 mark.setAttribute('d', 'M-5 -5 L5 5 M5 -5 L-5 5');
 mark.setAttribute('transform', 'translate(' + point.x + ' ' + point.y + ')');
 layer.append(mark);
}

function windingSeaLane(start, end, horizontal, index) {
 const dx = end.x - start.x;
 const dy = end.y - start.y;
 const turns = Math.hypot(dx, dy) >= 180 ? 4 : 3;
 const amplitude = Math.min(horizontal ? 25 : 32, Math.hypot(dx, dy) / 5);
 const commands = ['M', start.x, start.y];
 const point = (progress, offset) => [
  start.x + dx * progress + (horizontal ? 0 : offset),
  start.y + dy * progress + (horizontal ? offset : 0)
 ];
 for (let turn = 0; turn < turns; turn++) {
  const swell = (turn + index) % 2 ? amplitude : -amplitude;
  commands.push('C',
   ...point((turn + 1 / 3) / turns, swell),
   ...point((turn + 2 / 3) / turns, swell),
   ...point((turn + 1) / turns, 0));
 }
 return commands.join(' ');
}

function drawSeaRoutes(layer, islands) {
 layer.replaceChildren();
 const bounds = atlas.getBoundingClientRect();
 if (!bounds.width || !bounds.height) return [];
 layer.setAttribute('viewBox', '0 0 ' + atlas.clientWidth + ' ' + atlas.clientHeight);

 return islands.slice(0, -1).map(({island}, index) => {
  const next = islands[index + 1].island;
  const from = island.getBoundingClientRect();
  const to = next.getBoundingClientRect();
  const originX = bounds.left + atlas.clientLeft;
  const originY = bounds.top + atlas.clientTop;
  const horizontal = from.right + 24 < to.left || to.right + 24 < from.left;
  const east = from.left < to.left;
  const start = horizontal
   ? {x: (east ? from.right : from.left) - originX + (east ? 10 : -10), y: from.top + from.height * .42 - originY}
   : {x: from.left + from.width / 2 - originX, y: from.bottom - originY + 7};
  const end = horizontal
   ? {x: (east ? to.left : to.right) - originX + (east ? -12 : 12), y: to.top + to.height * .42 - originY}
   : {x: to.left + to.width / 2 - originX, y: to.top - originY - 10};
  const path = svgNode('path');
  path.setAttribute('d', windingSeaLane(start, end, horizontal, index));
  path.setAttribute('class', island.hasAttribute('aria-current') ? 'atlas-sea-route is-current' : 'atlas-sea-route');
  layer.append(path);
  if (index === 0) markSeaCheckpoint(layer, start);
  markSeaCheckpoint(layer, end);
  return {path, facing: horizontal && !east ? -1 : 1};
 });
}

function boatPosition(point, facing) {
 return 'translate(' + point.x + 'px, ' + point.y + 'px) translate(-50%, -50%) scaleX(' + facing + ')';
}

function moorBoat(boat, routes, islands) {
 const index = islands.findIndex(({island}) => island.hasAttribute('aria-current'));
 boat.hidden = index < 0;
 if (index < 0) return;
 const route = routes[index];
 if (route) {
  const distance = Math.min(32, route.path.getTotalLength() / 3);
  boat.style.transform = boatPosition(route.path.getPointAtLength(distance), route.facing);
  return;
 }
 const dock = islands[index].terrain.getBoundingClientRect();
 const bounds = atlas.getBoundingClientRect();
 boat.style.transform = boatPosition({x: dock.left - bounds.left + dock.width * .2, y: dock.bottom - bounds.top - 8}, 1);
}

function celebrateUnlockedEra(islands, routes, boat) {
 const key = 'lakbay-atlas-eras:' + catalog.uid;
 const currentLocks = Object.fromEntries(islands.map(({era, locked}) => [era.id, locked]));
 let previousLocks;
 try {
  previousLocks = JSON.parse(localStorage.getItem(key));
  localStorage.setItem(key, JSON.stringify(currentLocks));
 } catch { return null; }
 const index = islands.findIndex(({era, locked}) => !locked && previousLocks?.[era.id] === true);
 if (index < 0) return null;
 const {era, island, terrain} = islands[index];
 unlockNotice.textContent = 'New era unlocked: ' + (era.title || 'Your next era');
 unlockNotice.hidden = false;
 island.classList.add('atlas-island-discovered');
 const route = routes[index - 1];
 if (!route || matchMedia('(prefers-reduced-motion: reduce)').matches ||
     document.body.classList.contains('lakbay-reduce-motion') || typeof boat.animate !== 'function') return null;

 const gate = makeIslandGate();
 terrain.append(gate);
 island.classList.add('atlas-island-arriving');
 boat.hidden = false;
 const length = route.path.getTotalLength();
 const departure = Math.min(32, length / 3);
 const frames = Array.from({length: 41}, (_, i) => ({
  transform: boatPosition(route.path.getPointAtLength(departure + (length - departure) * i / 40), route.facing)
 }));
 route.path.scrollIntoView({block: 'center', behavior: 'instant'});
 const sailing = boat.animate(frames, {duration: 1600, easing: 'ease-in-out', fill: 'forwards'});
 return sailing.finished.then(() => {
  if (!island.isConnected) return;
  island.classList.remove('atlas-island-arriving');
  return gate.animate([{opacity: 1}, {opacity: 0, transform: 'scale(1.12)'}],
   {duration: 380, easing: 'ease-out', fill: 'forwards'}).finished;
 }).catch(() => {}).finally(() => {
  sailing.cancel();
  gate.remove();
  island.classList.remove('atlas-island-arriving');
 });
}

function mountSeaRoutes(islands) {
 const layer = svgNode('svg');
 layer.classList.add('atlas-sea-routes');
 layer.setAttribute('aria-hidden', 'true');
 const boat = node('span', '', 'atlas-unlock-boat');
 boat.setAttribute('aria-hidden', 'true');
 atlas.append(layer, boat);
 let sailing = false;
 const redraw = () => {
  if (!layer.isConnected || sailing) return;
  moorBoat(boat, drawSeaRoutes(layer, islands), islands);
 };
 const routes = drawSeaRoutes(layer, islands);
 const animation = celebrateUnlockedEra(islands, routes, boat);
 sailing = Boolean(animation);
 const current = islands.find(({island}) => island.hasAttribute('aria-current'));
 const currentKey = current ? catalog.uid + ':' + current.era.id : null;
 const bar = document.querySelector('.topbar');
 const events = new AbortController();
 mapPositionEvents = events;
 const {signal} = events;
 const showCurrent = () => {
  if (signal.aborted || sailing || !current?.island.isConnected || dialog.open) return;
  const box = current.island.getBoundingClientRect();
  if (!box.height) return;
  const top = Math.max(0, bar?.getBoundingClientRect().bottom || 0) + 16;
  const room = window.innerHeight - top - 16;
  // Center in the space below the sticky header. On short screens keep the action visible.
  const target = top + Math.min((room - box.height) / 2, room - box.height);
  const offset = box.top - target;
  if (Math.abs(offset) > 1) window.scrollBy({top:offset,behavior:'instant'});
  shownCurrentEra = currentKey;
 };
 if (!current || currentKey === shownCurrentEra) events.abort();
 // Once the learner takes control, resizing must not pull them away from another island.
 const release = () => events.abort();
 for (const type of ['wheel','touchmove','pointerdown']) {
  window.addEventListener(type,release,{signal,passive:true});
 }
 window.addEventListener('keydown',event => {
  if (['Tab','ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) release();
 },{signal});
 window.addEventListener('resize',showCurrent,{signal});
 if (animation) animation.finally(() => { sailing = false; redraw(); showCurrent(); });
 else requestAnimationFrame(showCurrent);
 routeObserver = new ResizeObserver(() => { redraw(); showCurrent(); });
 routeObserver.observe(atlas);
 if (bar) routeObserver.observe(bar);
 if (current) routeObserver.observe(current.island);
}

function currentAction(started) {
 return started === null ? 'Explore' : started ? 'Continue' : 'Start Exploring';
}

// An unfinished first chapter may already contain saved lessons or quiz attempts.
// Keep these optional reads separate so the map can still open if they fail.
async function checkFirstVisit(snapshot) {
 const history = await Promise.allSettled(['studentProgress','studentLearningDrafts','studentQuizAttempts']
  .map(name => getDocs(query(collection(db,name),where('userId','==',snapshot.uid),limit(1)))));
 if (catalog !== snapshot || auth.currentUser?.uid !== snapshot.uid) return;
 if (history.some(result => result.status === 'fulfilled' && !result.value.empty)) snapshot.started = true;
 else if (history.every(result => result.status === 'fulfilled' && !result.value.metadata.fromCache)) snapshot.started = false;
 const action = atlas.querySelector('[aria-current="step"] .atlas-island-status');
 if (action) action.textContent = currentAction(snapshot.started);
}

function enhance() {
 if (!catalog || auth.currentUser?.uid !== catalog.uid) return;
 stopMapLayout();
 atlas.replaceChildren();
 const eras = catalog.eras.filter(era => era.status === 'active')
  .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
 const eraCards = new Map([...cards.querySelectorAll('.era-card')].map(card => [card.dataset.eraId, card]));
 const islands = [];
 let currentMarked = false;
 for (const [index, era] of eras.entries()) {
  const card = eraCards.get(era.id);
  const action = card?.querySelector('.era-button');
  if (!action) continue;
  const chapters = catalog.chapters.filter(chapter => chapter.status === 'active' && chapter.eraId === era.id && chapter.contentReady !== false)
   .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  const finished = chapters.filter(chapter => catalog.completed.has(chapter.id)).length;
  const locked = card.dataset.locked === 'true';
  const complete = chapters.length > 0 && finished === chapters.length;
  const current = !locked && !complete && chapters.length > 0 && !currentMarked;
  if (current) currentMarked = true;
  const island = node(locked ? 'button' : 'a', '', 'atlas-island');
  if (locked) {
   island.type = 'button';
   island.setAttribute('aria-haspopup', 'dialog');
   island.addEventListener('click', () => preview(era, chapters, island));
  } else island.href = action.href;
  if (current) island.setAttribute('aria-current', 'step');
  island.dataset.state = locked ? 'locked' : complete ? 'complete' : 'open';

  const image = node('img', '', 'atlas-island-art');
  const fallback = '../assets/brand/expedition-atlas.svg';
  const artwork = islandArtByEra.get(era.id);
  image.src = artwork ? '../assets/atlas/' + artwork : fallback;
  image.alt = '';
  image.addEventListener('error', () => { image.src = fallback; }, {once: true});
  const terrain = node('span', '', 'atlas-island-terrain');
  terrain.append(image);
  const stage = node('span', '', 'atlas-island-stage');
  stage.append(node('span','Era ' + (index + 1),'atlas-era-number'));
  if (current || (complete && !locked)) {
   stage.append(node('span', current ? 'You are here' : 'Complete', 'atlas-island-marker'));
  }
  terrain.append(stage);
  if (locked) terrain.append(makeIslandGate());

  const label = node('span', '', 'atlas-island-label');
  const requirements = Array.isArray(era.requiredChapterIds) ? era.requiredChapterIds : [];
  const left = requirements.filter(id => !catalog.completed.has(id)).length;
  const detail = locked
   ? left ? left + (left === 1 ? ' chapter left to unlock' : ' chapters left to unlock') : 'Earlier chapters required'
   : finished + ' of ' + chapters.length + ' chapters finished';
  const status = locked ? 'How to unlock' : complete ? 'Revisit' : current ? currentAction(catalog.started) : 'Explore';
  label.append(node('strong', era.title || 'Historical era'),
   node('span', detail, 'atlas-island-count'),
   node('span', status, 'atlas-island-status'));
  if (!locked && chapters.length) {
   const meter = node('progress','','atlas-chapter-meter');
   meter.max = chapters.length;
   meter.value = finished;
   // The chapter count directly above already names the exact progress.
   meter.setAttribute('aria-hidden','true');
   label.lastElementChild.before(meter);
  }
  island.append(terrain, label);
  atlas.append(island);
  islands.push({era, locked, island, terrain});
 }
 const ready = eras.length > 0 && atlas.childElementCount === eras.length;
 cards.toggleAttribute('inert', ready);
 atlas.toggleAttribute('data-island-map', ready);
 atlas.toggleAttribute('data-four-islands', ready && eras.length === 4);
 if (ready) mountSeaRoutes(islands);
}
function resetAtlas() {
 stopMapLayout();
 atlas.replaceChildren();
 atlas.removeAttribute('data-island-map');
 atlas.removeAttribute('data-four-islands');
 cards.removeAttribute('inert');
 unlockNotice.hidden=true;
}
let queued=false;
const observer=new MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;enhance();});});
// Watch card insertion only; changes inside an enhanced card must not trigger a loop.
observer.observe(cards,{childList:true});
async function loadAtlas(user){
 const request=++generation;catalog=null;resetAtlas();if(dialog.open)dialog.close();if(!user)return;
 try{const [eras,chapters,progress]=await Promise.all([
  instructionalSnapshot('eras',()=>getDocs(collection(db,'eras'))),instructionalSnapshot('chapters',()=>getDocs(collection(db,'chapters'))),
  getDocs(query(collection(db,'studentChapterProgress'),where('userId','==',user.uid)))
 ]);if(request!==generation||auth.currentUser?.uid!==user.uid)return;
 const completed = new Set(rows(progress).filter(row=>row.userId===user.uid&&row.completed===true).map(row=>row.chapterId));
 catalog={uid:user.uid,eras:rows(eras),chapters:rows(chapters),completed,started:completed.size ? true : null};
 enhance();
 if (!completed.size) void checkFirstVisit(catalog);
 }catch{
  if(request!==generation||auth.currentUser?.uid!==user.uid)return;
  const notice=node('p',cards.querySelector('.era-card')
   ? 'Could not load your map progress. You can still use the destination list.'
   : 'Could not load your map. Try again, or return to your journey.','lp-status-panel');
  notice.dataset.state='error';
  notice.setAttribute('role','status');
  const retry=node('button','Retry Map Progress','lp-button lp-button-secondary');
  retry.type='button';
  retry.addEventListener('click',async()=>{
   retry.disabled=true;
   await Promise.all([loadAtlas(user),cards.querySelector('.era-card') ? null : loadEras()]);
   if(document.activeElement===document.body&&auth.currentUser?.uid===user.uid){
    atlas.querySelector('a, button')?.focus();
   }
  });
  const back=node('a','Back to Journey','lp-button lp-button-secondary');
  back.href='my-journey.html';
  const actions=node('div','','lp-recovery-actions');
  actions.append(retry,back);
  atlas.append(notice,actions);
 }
}
onAuthStateChanged(auth,loadAtlas);
window.addEventListener('pageshow',event=>{if(event.persisted)loadAtlas(auth.currentUser);});
document.getElementById('closeAtlasPreview').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>returnFocus?.isConnected&&returnFocus.focus({preventScroll:true}));
window.addEventListener('pagehide',()=>{generation++;catalog=null;resetAtlas();if(dialog.open)dialog.close();});
