const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {pathToFileURL} = require('node:url');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'lakbay-guardian-'));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const catalog = require('../functions/audit-student-handoff.cjs').catalog().snapshot.collections;
const page = read('pages/chapter-challenge.html')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace('<head>', '<head><base href="' + pathToFileURL(path.join(root,'pages') + path.sep).href + '">')
    .replace('auth-checking','authenticated lakbay-reduce-motion');
const source = ['activity-policy','assessment-motion','chapter-artwork','evidence-decision','chapter-challenge']
    .map(name => read('js/'+name+'.js').replace(/import[\s\S]*?from\s+['"][^'"]+['"];/g,'').replace(/export /g,'')).join('\n');
const {publicQuestion} = require('../functions/student-assessment.js');
const sizes = [[320,568],[390,844],[740,360],[768,1024],[1366,768]];
const data = catalog.chapterChallenges.filter(c=>c.status==='active').map(challenge=>{
    const questions = catalog.chapterChallengeQuestions.filter(q=>q.challengeId===challenge.id && q.status==='active').sort((a,b)=>a.order-b.order);
    const ids = new Set(questions.flatMap(q=>q.evidenceTask?.cards.map(c=>c.sceneId)||[]));
    if(!questions.length)throw Error('Empty challenge '+challenge.id);
    return {challenge,questions:questions.map(q=>publicQuestion(q)),scenes:catalog.storyScenes.filter(s=>ids.has(s.id)).map(({id,status,exploreItems})=>({id,status,exploreItems}))};
});
if(data.length!==16)throw Error('Expected 16 challenge entrances');
function browserCheck(){
    const {challenge,questions,scenes}=parent.bank.find(c=>c.challenge.chapterId===chapterId);
    activeChallenge=challenge;
    securedChapter=true;
    chapterHearts={remaining:5,exhausted:false};
    challengeQuestions=questions;

    let errors;
    const check=(ok,why)=>{if(!ok)errors.push([chapterId,innerWidth,currentQuestionIndex,why].join(' '))};
    const el=id=>document.getElementById(id);
    const fit=(element,name)=>{
        const r=element.getBoundingClientRect();
        check(r.width>0 && r.left>=-1 && r.right<=innerWidth+1 && element.scrollWidth<=element.clientWidth+2,name+' overflow');
    };
    window.runLayout=async()=>{
        errors=[];
        let count=0,choices=0;
        document.querySelector('.chapter-challenge-intro').classList.remove('challenge-active');
        el('chapterChallengeQuiz')?.remove();
        challengeStarted=false;
        showGuardian(chapterId,{},challenge);
        updateChallengeInfo();
        beginChallengeButton.hidden=false;
        beginChallengeButton.disabled=false;
        fit(el('challengeChapterTitle'),'title');
        fit(beginChallengeButton,'enter');
        check(chapterGuardians.has(chapterId),'guardian');
        startChallenge(false);
        for(let i=0;i<questions.length;i++){
            currentQuestionIndex=i;
            displayCurrentQuestion();
            await new Promise(r=>setTimeout(r,0));
            const q=questions[i],button=el('submitChallengeAnswer'),host=el('challengeOptions');
            check(button.disabled,'enabled before selection');
            if(q.evidenceTask || q.gameType==='matching'){
                const selects=[...host.querySelectorAll('select')];
                check(selects.length===(q.evidenceTask?2:q.matchingLeft.length),'missing inputs');
                for(const [index,select] of selects.entries()){
                    select.selectedIndex=q.evidenceTask?1:index+1;
                    select.dispatchEvent(new Event('change',{bubbles:true}));
                    fit(select,'select');
                    const label=select.nextElementSibling;
                    fit(label,'selected answer');
                    check(label.textContent===select.selectedOptions[0].textContent,'stale selection');
                    check(label.scrollHeight<=label.clientHeight+1,'clipped answer');
                    choices++;
                }
            }else if(q.gameType==='tradeSimulation')host.querySelectorAll('.trade-quantity-button')[1].click();
            else host.querySelector('.challenge-option').click();
            check(!button.disabled,'selection blocked');
            check(document.documentElement.scrollWidth<=innerWidth+1,'page overflow');
            for(const id of ['challengeQuestionText','challengeQuestionProgress','challengeOptions','submitChallengeAnswer'])fit(el(id),id);
            check(document.querySelector('.guardian-arena').classList.contains('final-question')===(i===questions.length-1),'final marker');
            count++;
        }
        return {count,choices,errors};
    };
    window.sceneList=scenes;
}
const mocks=`
const auth={currentUser:{uid:'test'}},db={},onAuthStateChanged=()=>{},draftStatus=()=>document.createElement('p'),restartControl=()=>document.createElement('button');
const doc=(_,name,id)=>id,collection=()=>null,query=()=>null,where=()=>null,getDocs=async()=>({docs:[]});
const getDoc=async id=>({id,exists:()=>true,data:()=>window.sceneList.find(s=>s.id===id)});
`;
fs.writeFileSync(path.join(temp,'challenge.html'),page.replace('</body>',()=>'<script type="module">'+mocks+'\n'+source+'\n('+browserCheck+')();</script></body>'));
const main=`<!doctype html><output>RUNNING</output><script>
window.bank=${JSON.stringify(data).replaceAll('<','\\u003c')};
(async()=>{
const out=document.querySelector('output'),errors=[];
let count=0,choices=0;
for(const {challenge} of bank){
 const frame=document.createElement('iframe');
 const loaded=new Promise(r=>frame.onload=r);
 frame.src='challenge.html?chapter='+challenge.chapterId;
 document.body.append(frame);await loaded;
 for(const [w,h] of ${JSON.stringify(sizes)}){
  frame.width=w;frame.height=h;void frame.offsetWidth;
  if(frame.contentWindow.innerWidth!==w || frame.contentWindow.innerHeight!==h)throw Error('Incorrect viewport size');
  const result=await frame.contentWindow.runLayout();
  errors.push(...result.errors);count+=result.count;
  choices+=result.choices;
 }
 frame.remove();
}
out.textContent=JSON.stringify({count,choices,errors:[...new Set(errors)].slice(0,16),failures:errors.length});
})().catch(e=>document.querySelector('output').textContent='FAIL '+e.stack);
</script>`;
const index=path.join(temp,'index.html');
fs.writeFileSync(index,main);
const chrome=process.env.CHROME_BIN||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const run=spawnSync(chrome,['--headless','--disable-gpu','--allow-file-access-from-files','--user-data-dir='+path.join(temp,'browser'),'--dump-dom','--virtual-time-budget=80000',pathToFileURL(index).href],{encoding:'utf8',windowsHide:true,timeout:90000,maxBuffer:16*1024*1024});
if(run.error)throw run.error;
const report=run.stdout.match(/<output>([^<]+)<\/output>/)?.[1];
console.log(report||run.stderr.slice(-500));
const expected=data.reduce((sum,row)=>sum+row.questions.length,0)*sizes.length;
if(run.status!==0 || !report?.startsWith('{') || JSON.parse(report).failures!==0 || JSON.parse(report).count!==expected)process.exitCode=1;
