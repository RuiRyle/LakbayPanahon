import {auth,db} from "./firebase-config.js";
import {collection,doc,getDoc,getDocs,query,where} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js";

export function evidenceDecisionCorrect(question,answer){
    return !!question.evidenceTask && answer?.gameType==='evidenceDecision' &&
        answer.evidenceId===question.evidenceTask.correctEvidenceId &&
        answer.conclusion===String(question.correctAnswer).trim().toUpperCase();
}

// Public assessment questions contain lesson references, never the private grading key.
export function validateEvidenceDisplayTask(question){
    const task=question.evidenceTask;
    if(!task || typeof task.instructions!=='string' || !Array.isArray(task.cards) || task.cards.length<2 ||
        new Set(task.cards.map(c=>c.id)).size!==task.cards.length ||
        !task.cards.every(c=>typeof c.id==='string'&&c.id&&typeof c.sceneId==='string'&&c.sceneId&&Number.isInteger(c.clueIndex)&&c.clueIndex>=0))throw Error('The evidence task needs valid lesson references.');
    return task;
}

export function validateEvidenceTask(question){
    const task=validateEvidenceDisplayTask(question);
    if(!task.cards.some(c=>c.id===task.correctEvidenceId))throw Error('The evidence task needs valid lesson references.');
    return task;
}

export async function renderEvidenceDecision({question,host,submitButton,initialAnswer=null,onChange,wrapSelect=select=>select}){
    const restoreFocus=host.contains(document.activeElement);
    const uid=auth.currentUser?.uid,token={};host.evidenceRequest=token;submitButton.disabled=true;
    const current=()=>host.evidenceRequest===token&&host.isConnected&&auth.currentUser?.uid===uid;
    host.replaceChildren();
    const add=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;host.append(n);return n;};
    add('h3','Find a clue, then choose your answer');
    const status=add('p','Loading lesson evidence...');status.setAttribute('role','status');
    try{
        const task=validateEvidenceDisplayTask(question);
        const ids=[...new Set(task.cards.map(c=>c.sceneId))];
        const scenes=await Promise.all(ids.map(id=>getDoc(doc(db,'storyScenes',id))));
        if(!current())return;
        const source=new Map(scenes.filter(d=>d.exists()).map(d=>[d.id,d.data()]));
        if(task.cards.some(c=>source.get(c.sceneId)?.status!=='active'||!source.get(c.sceneId)?.exploreItems?.[c.clueIndex]?.discovery))throw Error('Evidence source unavailable');
        add('p',task.instructions.startsWith('Read the three lesson clues. Choose the clue that directly answers this question,') ? 'Both parts must be right to earn the point.' : task.instructions);
        const journalStatus=add('p','You can use all the lesson clues below, even if you have not saved them.');
        const cards=document.createElement('div');cards.className='challenge-evidence-cards';host.append(cards);
        const cardNodes=new Map();
        for(const card of task.cards){const clue=source.get(card.sceneId).exploreItems[card.clueIndex],article=document.createElement('article');article.className='challenge-evidence-card';const title=document.createElement('h4');title.textContent=clue.title;const copy=document.createElement('p');copy.textContent=clue.discovery;article.append(title,copy);cards.append(article);cardNodes.set(card.id,article);}
        const field=(title,className,options)=>{const label=document.createElement('label');label.textContent=title;const select=document.createElement('select');select.className=className;select.add(new Option(className==='evidence-clue-select'?'Choose a clue':'Choose an answer',''));for(const [id,text]of options)select.add(new Option(text,id));label.append(wrapSelect(select));host.append(label);return select;};
        const evidence=field('1. Which clue helps you most?','evidence-clue-select',task.cards.map(c=>[c.id,source.get(c.sceneId).exploreItems[c.clueIndex].title]));
        const conclusion=field('2. What does your clue tell you?','evidence-conclusion-select','ABCD'.split('').map(k=>[k,question['option'+k]]));
        const updateStatus=()=>{
            for(const [id,node] of cardNodes) node.classList.toggle('is-picked',id===evidence.value);
            submitButton.disabled=!evidence.value||!conclusion.value;
            status.textContent=!evidence.value?'Pick a clue from the lesson.':!conclusion.value?'Now choose the answer that fits your clue.':'Both parts are ready. Check your choices before you confirm.';
        };
        const changed=()=>{updateStatus();onChange({gameType:'evidenceDecision',evidenceId:evidence.value,conclusion:conclusion.value});};
        evidence.addEventListener('change',changed);conclusion.addEventListener('change',changed);
        if(initialAnswer?.gameType==='evidenceDecision'){evidence.value=initialAnswer.evidenceId||'';conclusion.value=initialAnswer.conclusion||'';for(const field of [evidence,conclusion])field.dispatchEvent(new Event('input'));changed();}
        updateStatus();
        if(restoreFocus)evidence.focus();
        const journal=document.createElement('a');journal.href='my-journey.html#evidenceJournal';journal.target='_blank';journal.rel='noopener';journal.textContent='Open my journal (opens a new tab)';journal.className='text-button';host.append(journal);
        try{
            const saved=await getDocs(query(collection(db,'studentEvidenceJournal'),where('userId','==',uid)));
            if(!current())return;
            const records=saved.docs.map(d=>d.data());let marked=0;
            for(const card of task.cards)if(records.some(r=>r.userId===uid&&r.sceneId===card.sceneId&&r.clueIndex===card.clueIndex)){const badge=document.createElement('strong');badge.textContent='Saved in your journal';cardNodes.get(card.id).prepend(badge);marked++;}
            journalStatus.textContent=marked?'Your saved discoveries are marked. Other lesson clues are available too.':'You can use any of these clues.';
        }catch{if(current())journalStatus.textContent='Your saved-clue markers could not load. All lesson evidence is still available.';}
    }catch{
        if(!current())return;status.textContent='The lesson evidence could not load. Check your connection and try again; your challenge progress is kept.';
        const retry=add('button','Retry Evidence');retry.type='button';retry.className='text-button';retry.addEventListener('click',()=>renderEvidenceDecision({question,host,submitButton,initialAnswer,onChange,wrapSelect}));
        if(restoreFocus)retry.focus();
    }
}
