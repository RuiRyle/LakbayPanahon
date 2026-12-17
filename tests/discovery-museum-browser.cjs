// Real Achievements markup/styles/modules. Isolated synthetic owned collections; no Firebase.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url'),{runFixture}=require('./student-missing-features-browser.cjs');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-museum-layout-'));
const source=file=>fs.readFileSync('js/'+file,'utf8').replace(/import[\s\S]*?from\s+['"][^'"]+['"];/g,'').replace(/export /g,'');
async function main(){const onboarding=process.argv.includes('--onboarding');for(const width of onboarding?[390]:[1440,768,390])for(const modal of onboarding?['empty','badge','unowned','search']: [false,true]){
 const original=fs.readFileSync('pages/achievements.html','utf8'),names=[...original.matchAll(/href=["']\.\.\/css\/([^"']+)["']/g)].map(m=>m[1]);let html=original.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
 const css=names.map(n=>fs.readFileSync('css/'+n,'utf8').replace(/@import[^;]+;/g,'')).join('\n');
 const script=`
 const tick=()=>new Promise(r=>setTimeout(r,35)),check=(ok,message)=>{if(!ok)throw Error(message);};
 const auth={currentUser:{uid:'owner'}},db={};let authListener;
 const onAuthStateChanged=(_,fn)=>{authListener=fn;queueMicrotask(()=>fn(auth.currentUser));};
 const collection=(_,name)=>({name}),where=(field,op,value)=>({field,value}),query=(ref,...filters)=>({...ref,filters}),doc=(_,name,id)=>({name,id});
 const getDocs=async ref=>({forEach:fn=>(${modal==='empty'}?[]:ref.name==='studentBadges'?['badge']:['one','chapter4-mission2-artifact','three',...(${modal==='search'}?['four','five','six']:[])]).forEach(id=>fn({data:()=>({userId:'owner',[ref.name==='studentBadges'?'badgeId':'artifactId']:id,chapterId:'chapter-1',missionId:'mission-2',earnedAt:{toDate:()=>new Date('2026-10-30T04:00:00Z')}})}))});
 const getDoc=async ref=>({exists:()=>true,data:()=>({status:'active',learningImage:'prologue-island-map.svg',name:ref.id==='one'?'Trade and Livelihood Token':ref.id==='two'?'Community Traditions and Shared Responsibilities':'Boatbuilding Discovery',icon:ref.id==='one'?'ðŸº':'â›µ',description:ref.id==='two'?'Remember the different ways people worked together and shared knowledge in early communities.':'A keepsake of the ideas and evidence explored in your history mission.',learningDetails:{represents:'A learning token from your mission.',lessonConnection:'People exchanged goods and ideas. Evidence helps us investigate those connections. '.repeat(8),reflectionQuestion:'Which clue helps you explain this discovery?',collectibleNote:'A learning symbol, not an original historical object.'}})});
 window.matchMedia=()=>({matches:true});
 ${source('student-status.js')}
 ${source('discovery-pins.js')}
 ${source('discovery-cases.js')}
 const loadDiscoveryCase=async()=>null;
 ${source('artifact-lesson-art.js')}
 ${source('museum-exhibits.js')}
 ${source('chapter-artwork.js')}
${source('achievements.js')}
 (async()=>{
 document.body.classList.add('authenticated');document.body.classList.remove('auth-checking');await tick();
 const result=document.getElementById('fixtureResult');
 if (${modal==='empty'}) {
  check(!document.getElementById('artifacts').hidden&&!document.getElementById('artifactEmpty').hidden,'Empty accounts need the Museum preview immediately');
  check(document.querySelector('#artifactEmpty img')&&document.querySelector('#artifactEmpty a').getAttribute('href')==='story.html?chapter=era1-prologue&mission=prologue-mission1','First artifact preview needs art and an earn route');
  check(getComputedStyle(document.querySelector('.museum-gallery-tools')).display==='none'&&document.querySelectorAll('#artifactEmpty a').length===1,'The empty gallery should present one starter action');
  result.textContent='PASS: first Museum keepsake preview and lesson route';return;
 }
 if (${modal==='search'}) {
  const search=document.querySelector('#artifacts input[type=search]');
  const find=value=>{search.value=value;search.dispatchEvent(new Event('input'));};
  find(' MANUNGGUL ');
  const visible=()=>[...document.querySelectorAll('#artifactGrid article')].filter(card=>getComputedStyle(card).display!=='none');
  check(visible().length===1&&visible()[0].textContent.includes('Manunggul'),'Filter by title');
  find('NoSuchArtifact');
  check(!visible().length&&document.querySelector('.museum-search [role=status]').textContent.includes('No matches'),'No search match');
  document.querySelector('.museum-search button').click();
  check(visible().length===6&&document.activeElement===search,'Clear search');
  check(document.documentElement.scrollWidth<=innerWidth+1,'Search overflow');
  result.textContent='PASS: artifact search, no results, clear and focus';return;
 }
 if (${modal==='badge'}) {
  check(!document.getElementById('badges').hidden&&document.activeElement.matches('.achievement-badge-card.museum-requested-reward'),'Earned badge route must select and focus the badge');
  result.textContent='PASS: exact owned badge deep link';return;
 }
 if (${modal==='unowned'}) {
  check(!document.getElementById('badges').hidden&&!document.querySelector('.museum-requested-reward')&&document.getElementById('achievementStatus').textContent.includes('unavailable'),'An unowned route must not highlight another badge');
  result.textContent='PASS: unowned badge keeps the collection scoped';return;
 }
 check(!document.getElementById('artifacts').hidden,'Artifacts should open by default');await tick();
 const placeholder = createArtifactArtwork({id:'unknown-museum-item',name:'New keepsake'},'achievement-artifact-icon');
 check(placeholder.dataset.artworkState==='unavailable'&&!placeholder.querySelector('.artifact-image-status').hidden&&!placeholder.querySelector('img'),'Unknown artwork should get a stable labelled fallback');
 await new Promise(r=>setTimeout(r,350));
 check(document.getElementById('artifactCount').textContent==='3','Artifact count changed');
 document.getElementById('toggleBadges').click();await tick();check(!document.getElementById('badges').hidden&&document.querySelector('.achievement-badge-card'),'Badge selector failed');document.getElementById('toggleBadges').click();await tick();check(!document.getElementById('badges').hidden,'Active collection should stay open');document.getElementById('toggleArtifacts').click();await tick();
 const cards=[...document.querySelectorAll('.artifact-card')];check(cards.length===3,'Owned gallery missing');for(const card of cards){check(card.querySelectorAll('button').length===2&&!card.querySelector('details')&&!card.querySelector('a'),'Repeated card controls remain');check([...card.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44),'Small action target');}
 const artFrame=cards[0].querySelector('.achievement-artifact-icon');
 const artImage=artFrame.querySelector('img');
 const artFallback=artFrame.querySelector('.artifact-image-status');
 check(artImage&&!artImage.hidden,'Gallery illustration fixture must load');
 const actionTop=cards[0].querySelector('.artifact-view-button').getBoundingClientRect().top;
 artImage.hidden=true;artFallback.hidden=false;
 check(Math.abs(cards[0].querySelector('.artifact-view-button').getBoundingClientRect().top-actionTop)<=1,'The illustration placeholder preserves the card’s action position');
 artImage.hidden=false;artFallback.hidden=true;
 const pin=cards[0].querySelector('.discovery-pin-button');pin.click();check(pin.getAttribute('aria-pressed')==='true','Pin failed');pin.click();check(pin.getAttribute('aria-pressed')==='false','Unpin failed');
 for(const item of [cards[0],cards[2]]){item.querySelector('.artifact-view-button').click();check(document.querySelector('.museum-exhibit h2').textContent===item.querySelector('h3').textContent,'Artifact identity changed');closeMuseumExhibit();}
 check(document.querySelectorAll('.museum-wall-link').length===1,'Wall link repeated');check(document.querySelector('.journey-finale-entry').compareDocumentPosition(document.getElementById('artifacts'))&Node.DOCUMENT_POSITION_PRECEDING,'Finale still interrupts collections');
 const trigger=cards.find(card=>card.querySelector('h3').textContent==='Manunggul Jar').querySelector('.artifact-view-button');trigger.focus();const scrollBefore=scrollY;trigger.click();let dialog=document.querySelector('.museum-exhibit');
 function centered(){const r=dialog.getBoundingClientRect();check(Math.abs(r.left+r.width/2-innerWidth/2)<2&&Math.abs(r.top+r.height/2-innerHeight/2)<2,'Exhibit is not centred '+JSON.stringify({rect:r.toJSON(),w:innerWidth,h:innerHeight,margin:getComputedStyle(dialog).margin,inset:getComputedStyle(dialog).inset}));check(r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,'Exhibit exceeds viewport');check(dialog.scrollWidth<=dialog.clientWidth+1,'Exhibit overflows horizontally');}
 check(dialog.querySelector('h2').textContent==='Manunggul Jar','Fixture must open the named historical exhibit');
 check(dialog.querySelector('.museum-exhibit-kind').textContent==='Historical artifact'&&dialog.querySelector('.museum-exhibit-details').textContent.includes('Palawan'),'Historical exhibits need an object record');
 check(dialog.querySelectorAll('.museum-sources a').length===2,'Historical exhibit sources are missing');
 const zoom=dialog.querySelector('.museum-artwork-toggle');
 check(zoom,'Artwork needs a zoom control');
 const frame=dialog.querySelector('.museum-exhibit-visual');
 const illustration=frame.querySelector('img');
 await illustration.decode();
 const frameBounds=frame.getBoundingClientRect(),artBounds=illustration.getBoundingClientRect();
 check(artBounds.width>0&&artBounds.height>0&&artBounds.top>=frameBounds.top&&artBounds.bottom<=frameBounds.bottom,'The entire illustration should fit the display');
 zoom.click();
 check(zoom.getAttribute('aria-expanded')==='true'&&dialog.querySelector('.museum-display-enlarged'),'Artwork should expand');
 zoom.click();
 check(zoom.getAttribute('aria-expanded')==='false'&&!dialog.querySelector('.museum-display-enlarged'),'Artwork should return to its original size');
 check(!dialog.querySelector('.museum-exhibit-visual').textContent.includes('Look closely') && dialog.querySelector('.museum-exhibit-body').textContent.includes('Look closely'),'Inspection guidance belongs in the exhibit text');
 check(dialog.getBoundingClientRect().height<Math.min(760,innerHeight-20),'Exhibit still oversized');
 check(dialog.open&&document.documentElement.style.overflow==='hidden','Modal does not lock background scroll');centered();
 for(const b of dialog.querySelectorAll('.museum-exhibit-views button')){b.click();centered();}
 dialog.close();await tick();check(document.activeElement===trigger&&Math.abs(scrollY-scrollBefore)<2&&document.documentElement.style.overflow!=='hidden','Closing lost focus, scroll position or scroll unlock');
 const animatedArt=cards.find(card=>card.querySelector('.artifact-card-illustration')?.naturalWidth);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  check(animatedArt,'Fixture artwork did not load');
  const art=animatedArt.querySelector('.artifact-card-illustration');
  art.scrollIntoView({block:'center'});
  const action=animatedArt.querySelector('.artifact-view-button');
  action.click();
  const animatedDialog=document.querySelector('.museum-exhibit');
  for(let i=0;i<30&&!animatedDialog.querySelector('.museum-art-flight');i++)await new Promise(r=>setTimeout(r,15));
  check(animatedDialog.querySelector('.museum-art-flight'),'Artwork did not animate in');
  animatedDialog.querySelector('.museum-exhibit-close').click();
  check(animatedDialog.querySelector('.museum-art-flight'),'Artwork did not animate back');
  await new Promise(r=>setTimeout(r,350));
  check(!animatedDialog.isConnected&&document.activeElement===action,'Animated close did not restore focus');
 }
 trigger.click();auth.currentUser=null;authListener(null);await tick();check(!document.querySelector('.museum-exhibit')&&document.documentElement.style.overflow!=='hidden','Sign-out left modal or locked scroll');
 auth.currentUser={uid:'owner'};authListener(auth.currentUser);await tick();document.getElementById('toggleArtifacts').click();await tick();
 if(${modal===true}){
  const restoredCard=[...document.querySelectorAll('.artifact-card')].find(card=>card.querySelector('h3').textContent==='Manunggul Jar');
  restoredCard.querySelector('.artifact-view-button').click();
  dialog=document.querySelector('.museum-exhibit');
  centered();
 }else document.getElementById('artifacts').scrollIntoView({block:'start'});
 check(innerWidth===${width}&&document.documentElement.scrollWidth<=innerWidth+1,'Gallery overflows viewport');await new Promise(r=>setTimeout(r,300));document.getElementById('fixtureResult').textContent='PASS: gallery actions, centred exhibit, view changes, focus, scroll and account cleanup ${width}px ${modal?'exhibit':'gallery'}';
 })().catch(e=>document.getElementById('fixtureResult').textContent='FAIL: '+e.message);
 `;
 html=html.replace('<head>','<head><base href="'+pathToFileURL(path.resolve('pages')).href+'/">').replace('</head>','<style>'+css+'</style></head>').replace('</body>','<output id="fixtureResult">RUNNING</output><script type="module">'+script+'</script></body>');const file=path.join(out,(onboarding?modal:modal?'exhibit':'gallery')+'-'+width+'.html');fs.writeFileSync(file,html);const query=modal==='badge'?'?badge=badge':modal==='unowned'?'?badge=other':undefined;const result=await runFixture(file,width,{query});console.log(result);if(!result?.startsWith('PASS:'))process.exitCode=1;
 }console.log('Captures: '+out);}
main().catch(error=>{console.error(error);process.exitCode=1;});
