// Presentation only: preserve authored text and existing lesson completion rules.
(() => {
    const host=document.getElementById('storyText');if(!host)return;
    const toolbar=document.createElement('div');toolbar.className='story-beat-toolbar';toolbar.setAttribute('aria-label','Reading controls');
    const audioStatus=document.createElement('span');audioStatus.setAttribute('role','status');audioStatus.hidden=true;
    const back=document.createElement('button'),next=document.createElement('button'),full=document.createElement('button'),listen=document.createElement('button');
    for(const button of [back,next,full,listen])button.type='button';
    back.textContent='← Previous part';next.textContent='Next';full.textContent='Read full scene';listen.textContent='Listen';
    full.className='story-full-text-toggle';
    toolbar.append(audioStatus,back,next,listen,full);host.after(toolbar);
    const character=window.LakbayBayaniNarration;character?.decorate(listen);
    let index=0,expanded=false,paragraphs=[],speaking=false,playbackVersion=0,checkpoint;
    const speech=window.speechSynthesis;
    function renderNarration(){const reason=window.LakbayNarrator?.enabled===false?'off':listen.disabled?'unavailable':'';if(character)character.update(listen,{speaking,reason});else listen.textContent=reason==='off'?'Narration off':reason?'Audio unavailable':speaking?'Stop story':'Hear the story';}
    function stop(){playbackVersion++;if(speaking){if(window.LakbayNarrator)window.LakbayNarrator.stop();else speech?.cancel();}speaking=false;renderNarration();}
    function update(){
        paragraphs.forEach(paragraph=>paragraph.classList.remove('story-read-along'));
        paragraphs.forEach((paragraph,i)=>{paragraph.hidden=!expanded&&i!==index;});
        toolbar.hidden=paragraphs.length===0;
        audioStatus.textContent='';
        audioStatus.hidden=true;
        back.disabled=expanded||index===0;next.disabled=expanded||index===paragraphs.length-1;
        back.hidden=next.hidden=paragraphs.length<2;
        full.hidden=paragraphs.length<2;full.textContent=expanded?'Read in short parts':'Read full scene';full.setAttribute('aria-pressed',String(expanded));
        listen.disabled=!(window.LakbayNarrator||speech&&window.SpeechSynthesisUtterance)||window.LakbayNarrator?.enabled===false;
        renderNarration();
        document.dispatchEvent(new CustomEvent('mission-reading-state',{detail:{index,total:paragraphs.length,expanded}}));
    }
    function reset(){
        stop();
        paragraphs=[...host.children].filter(element=>element.tagName==='P');
        index=Math.max(0, Math.min(checkpoint?.index ?? 0, paragraphs.length-1));
        expanded=checkpoint?.expanded===true;
        checkpoint=null;
        update();
    }
    document.addEventListener('mission-scene-start',event=>{checkpoint=event.detail?.reading;});
    back.addEventListener('click',()=>{stop();if(index>0)index--;update();});next.addEventListener('click',()=>{stop();if(index<paragraphs.length-1)index++;update();});
    full.addEventListener('click',()=>{stop();expanded=!expanded;update();});
    listen.addEventListener('click',()=>{
        if(speaking){stop();return;}if(listen.disabled)return;
        const passages=(expanded?paragraphs:[paragraphs[index]]).filter(element=>element?.textContent.trim());
        const languages=passages.map(p=>p.lang||'en');
        const parts=passages.map(element=>element.textContent);
        const version=++playbackVersion;
        const highlight=part=>{if(speaking&&version===playbackVersion)paragraphs.forEach(paragraph=>paragraph.classList.toggle('story-read-along',paragraph===passages[part]));};
        const failed=reason=>{stop();audioStatus.hidden=false;audioStatus.textContent=reason==='no-fil-voice'?'Walang boses na Filipino sa device na ito. Basahin muna ang salin.':'Audio unavailable. Read the explanation below.';};
        speaking=true;renderNarration();
        if(window.LakbayNarrator)window.LakbayNarrator.play(parts,{languages,onend:stop,onerror:failed,onpart:highlight});
        else {
            const readPart=part=>{
                if(!speaking||version!==playbackVersion)return;
                if(part>=parts.length){stop();return;}
                const utterance=new SpeechSynthesisUtterance(parts[part]);
                utterance.lang=languages[part]==='fil'?'fil-PH':'en-PH';
                utterance.onstart=()=>highlight(part);
                utterance.onend=()=>readPart(part+1);
                utterance.onerror=()=>{if(version===playbackVersion)failed();};
                speech.speak(utterance);
            };
            readPart(0);
        }
    });
    new MutationObserver(reset).observe(host,{childList:true});window.addEventListener('pagehide',stop);reset();
    document.addEventListener('mission-reading-stop',stop);
    document.addEventListener('lakbay:narration-preference',()=>{stop();update();});
    document.addEventListener('lakbay:narration-state',event=>{speaking=Boolean(event.detail?.active);renderNarration();});
    document.addEventListener('mission-reading-command',event=>{
        stop();expanded=false;
        if(event.detail==='next'&&index<paragraphs.length-1)index++;
        if(event.detail==='back'&&index>0)index--;
        update();
    });
})();
