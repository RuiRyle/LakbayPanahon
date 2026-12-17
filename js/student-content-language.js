// Look up only the passage currently supplied by the lesson or assessment.
// Never read an answer key or change the record used for scoring and saving.
const encoder = new TextEncoder();
const digest = bytes => crypto.subtle.digest('SHA-256',bytes);
const normalizePassage = value => value.replace(/\s+/g,' ').trim();

export async function readFilipinoPassage(catalog, text) {
    const material = await digest(encoder.encode('lp-fil-1:'+normalizePassage(text)));
    const id = Array.from(new Uint8Array(await digest(material),0,12),n=>n.toString(16).padStart(2,'0')).join('');
    const entry = catalog[id];
    if (!entry) return null;
    const bytes = Uint8Array.from(atob(entry.slice(1)),c=>c.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw',material,'AES-GCM',false,['decrypt']);
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12)},key,bytes.subarray(12));
    return {text:new TextDecoder().decode(plain),reviewed:entry[0]==='r'};
}

const excluded = [
    'script','style','svg','textarea','input','[contenteditable]','.topbar','.sidebar',
    '.student-notifications','.notice-reader','.student-profile-dialog','.name-fix-dialog',
    '.class-feedback-body','.class-announcement','.class-assignment-guidance','.student-class-card',
    '.leaderboard-name','.bayani-message','#studentFirstName','#topStudentName','[data-student-avatar]',
    '#profilePageName','#profilePageFirstName','#profilePageMiddleName','#profilePageLastName','#profilePageSuffix','#profilePageEmail','.student-saved-name','.student-login','.class-teacher-name','.class-description','.class-student-name','.class-announcement-body','.class-teacher-feedback','.class-select','.class-task-note','.profile-identity-card','.profile-details','.home-task','.learning-language-tools',
    '.student-loading-shell','option:not([value])','option[value=""]'
].join(',');
const splitLabel = /^(?:[A-D][.)]\s+|(?:Key idea|Remember|Correct answer|Your answer|Why|Hint|Clue|Example|Question|Meaning):\s+)/i;
const prefixes = {'Key idea':'Pangunahing ideya',Remember:'Tandaan','Correct answer':'Tamang sagot','Your answer':'Sagot mo',Why:'Bakit',Hint:'Pahiwatig',Clue:'Pahiwatig',Example:'Halimbawa',Question:'Tanong',Meaning:'Kahulugan'};

export function mountLearningLanguage(host,catalog,language='fil') {
    const home=!!host.closest('.student-home-page');
    const titlesOnly=!!host.closest('.classroom-refined-page,.explorer-profile-page')||!!host.querySelector('.journey-finale-content');
    const cache = new Map(), records = new Map(), pending = new WeakMap(), previousLang = new Map();
    let stopped=false, mode=language==='en'?'en':'reviewed', queued=false, comparing=false;
    const tools=document.createElement('div');
    tools.setAttribute('role','group');
    tools.setAttribute('aria-label','Wika ng aralin');
    tools.className='learning-language-tools';
    tools.translate=false;
    tools.lang='fil';
    const note=document.createElement('span'), button=document.createElement('button');
    button.type='button';
    const assessment=!!host.closest('.mission-quiz-web,.challenge-web-page');
    let englishButton;
    if(assessment){
        tools.classList.add('assessment-language');
        tools.lang=language;
        const heading=language==='en'?'Quiz language':'Wika ng pagsusulit';
        tools.setAttribute('aria-label',heading);
        const caption=document.createElement('div'), title=document.createElement('strong');
        title.textContent=heading;
        caption.append(title,note);
        const choices=document.createElement('div');
        choices.className='assessment-language-options';
        englishButton=document.createElement('button');
        englishButton.type='button';
        englishButton.lang='en';
        englishButton.textContent='English';
        button.lang='fil';
        button.textContent='Filipino';
        choices.append(englishButton,button);
        tools.append(caption,choices);
    }else tools.append(note,button);
    const read = text => {
        if (!cache.has(text)) cache.set(text,readFilipinoPassage(catalog,text).catch(()=>null));
        return cache.get(text);
    };
    function original(node,attr) { return attr ? node.getAttribute(attr) : node.data; }
    function paint(item) {
        const {node,attr,english,fil,parent,reviewed}=item;
        if (!host.contains(parent) || (!attr && node.parentElement!==parent)) return;
        const before=original(node,attr);
        if (before!==english && before!==fil) return;
        const show=mode==='all'||(mode==='reviewed' && reviewed);
        const value=show?fil:english;
        if(value!==before) {
            if(attr) node.setAttribute(attr,value);
            else node.data=value;
        }
        if (!attr && parent.childElementCount===0) {
            if(!previousLang.has(parent)) previousLang.set(parent,parent.getAttribute('lang'));
            parent.lang=show?'fil':'en';
        }
    }
    function refreshTools(){
        queued=false;
        if(stopped)return;
        let draft=false, reviewed=false, any=false;
        for(const [node,fields] of records){
            if(!host.contains(node)){records.delete(node);continue;}
            for(const item of fields.values()){
                if(item.attr||item.parent.closest('[hidden],dialog:not([open])')||!(item.parent.closest("select")||item.parent).getClientRects().length)continue;
                any=true;
                if(!item.reviewed)draft=true;
                else reviewed=true;
            }
        }
        for(const el of previousLang.keys())if(!host.contains(el))previousLang.delete(el);
        const anchor=[...host.querySelectorAll('#dailyChallengeQuestion,#challengeQuestionText,#questionText,#practiceQuestion,#storyText')].find(el=>el.getClientRects().length) ||
            host.querySelector(':scope > .topbar,:scope > .activity-view-bar');
        if(!any){tools.remove();return;}
        if(anchor && anchor.previousElementSibling!==tools && anchor.nextElementSibling!==tools){
            if(anchor.matches('.topbar,.activity-view-bar'))anchor.after(tools);
            else anchor.before(tools);
        }else if(!anchor && tools.parentElement!==host)host.prepend(tools);
        comparing=mode==='all'||(mode==='reviewed'&&!draft);
        if(assessment){
            const mixed=mode==='reviewed'&&draft&&reviewed;
            const hint=language==='en'?(draft?'Some Filipino translations are automatic.':''):
                mixed?'Pumili ng wika. May awtomatikong salin.':
                draft?'May mga bahaging awtomatikong isinalin.':'';
            if(note.textContent!==hint)note.textContent=hint;
            button.setAttribute('aria-pressed',String(comparing));
            englishButton.setAttribute('aria-pressed',String(!mixed&&!comparing));
            return;
        }
        const message=draft?'May awtomatikong salin. Ihambing sa Ingles kung may hindi malinaw.':'Wika ng aralin';
        const action=comparing?'Tingnan sa Ingles':'Basahin sa Filipino';
        if(note.textContent!==message)note.textContent=message;
        if(button.textContent!==action)button.textContent=action;
    }
    function schedule(){
        if(!queued){queued=true;requestAnimationFrame(refreshTools);}
    }
    async function inspect(node,attr=''){
        const parent=attr?node:node.parentElement;
        if(stopped||!parent||parent.closest(excluded))return;
        if(home&&!parent.closest('#dailyChallengeModal,.hq-chapter-description,#homeLearningTrail h3,.home-lesson-preview,.hq-token-name,.return-recall-prompt,.return-recall-options,.learning-application-choice'))return;
        const english=original(node,attr);
        const fields=records.get(node);
        const existing=fields?.get(attr);
        if(existing && (english===existing.fil||english===existing.english)){paint(existing);return;}
        if(existing && !attr && previousLang.has(parent)){
            const lang=previousLang.get(parent);
            if(lang===null)parent.removeAttribute('lang');else parent.lang=lang;
            previousLang.delete(parent);
        }
        fields?.delete(attr);
        if(!english||!/[a-z]{2}/i.test(english)||english.length>6000)return;
        const text=normalizePassage(english);
        let jobs=pending.get(node);
        if(!jobs){jobs=new Map();pending.set(node,jobs);}
        if(jobs.get(attr)===english)return;
        jobs.set(attr,english);
        let passage=await read(text),prefix='';
        if(!passage){
            prefix=text.match(splitLabel)?.[0]||'';
            if(prefix)passage=await read(text.slice(prefix.length));
        }
        if(jobs.get(attr)!==english)return;
        jobs.delete(attr);
        if(!passage||(titlesOnly&&!passage.reviewed)||stopped||!host.contains(node)||original(node,attr)!==english)return;
        prefix=prefix.replace(/^([^:]+):/,(_,label)=>(prefixes[label]||label)+':');
        const fil=english.replace(/\S[\s\S]*\S|\S/,()=>prefix+passage.text);
        const item={node,attr,parent,english,fil,reviewed:passage.reviewed};
        if(!records.has(node))records.set(node,new Map());
        records.get(node).set(attr,item);
        paint(item);
        schedule();
    }
    const attrs=['alt','aria-label','title'];
    function scan(root){
        if(root.nodeType===3){void inspect(root);return;}
        if(root.nodeType!==1||root.closest(excluded))return;
        const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,
            {acceptNode:n=>n.nodeType===1&&n.matches(excluded)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
        do{
            const node=walker.currentNode;
            if(node.nodeType===3)void inspect(node);
            else for(const attr of attrs)if(node.hasAttribute(attr))void inspect(node,attr);
        }while(walker.nextNode());
    }
    const observer=new MutationObserver(changes=>{
        for(const change of changes){
            if(change.type==='characterData')void inspect(change.target);
            else if(change.type==='attributes'){
                if(attrs.includes(change.attributeName))void inspect(change.target,change.attributeName);
            }else for(const node of change.addedNodes)scan(node);
        }
        schedule();
    });
    function switchLanguage(next){
        if(mode===next)return;
        document.dispatchEvent(new Event('mission-reading-stop'));
        mode=next;
        for(const fields of records.values())for(const item of fields.values())paint(item);
        refreshTools();
    }
    button.addEventListener('click',()=>switchLanguage(assessment||!comparing?'all':'en'));
    englishButton?.addEventListener('click',()=>switchLanguage('en'));
    observer.observe(host,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:[...attrs,'hidden','open']});
    scan(host);
    return ()=>{
        stopped=true;
        document.dispatchEvent(new Event('mission-reading-stop'));
        observer.disconnect();
        tools.remove();
        mode='en';
        for(const fields of records.values())for(const item of fields.values())paint(item);
        for(const [el,lang] of previousLang)if(lang===null)el.removeAttribute('lang');else el.lang=lang;
        records.clear();cache.clear();
    };
}
