// Browser-provided voices; shared by the mission and the practice preview.
(() => {
    const speech = window.speechSynthesis;
    const key = 'lakbay.narrator-voice';
    let preferred = '';
    try { preferred = localStorage.getItem(key) || ''; } catch {}
    const read=(name,fallback)=>{try{return localStorage.getItem(name)??fallback;}catch{return fallback;}};
    const save=(name,value)=>{try{localStorage.setItem(name,String(value));}catch{}};
    let enabled=read('lakbay.narration-enabled','on')!=='off';
    let volume=Number(read('lakbay.narration-volume','80'));if(!Number.isFinite(volume))volume=80;volume=Math.min(100,Math.max(0,volume));
    let playback=null,version=0;
    const notify=active=>document.dispatchEvent(new CustomEvent('lakbay:narration-state',{detail:{active}}));
    function stopPlayback(){
        version++;
        if(playback?.audio){playback.audio.pause();playback.audio.removeAttribute('src');}
        if(playback?.utterance)speech?.cancel();
        playback=null;notify(false);
    }
    function recordedClip(text){
        const normal=value=>value.replace(/\s+/g,' ').trim();
        const clips=Array.isArray(window.LakbayBayaniVoiceClips)?window.LakbayBayaniVoiceClips:[];
        const clip=clips.find(item=>item&&typeof item.text==='string'&&normal(item.text)===normal(text));
        if(!clip||typeof clip.src!=='string')return null;
        try{
            const base=new URL('../assets/audio/bayani/',document.baseURI),url=new URL(clip.src,document.baseURI);
            return url.href.startsWith(base.href)&&/\.(mp3|wav|ogg|m4a)$/i.test(url.pathname)?url.href:null;
        }catch{return null;}
    }
    const voices = (lang) => (speech?.getVoices() || []).filter(voice => (lang==='fil'?/^(fil|tl)(?:-|_|$)/i:/^en(?:-|_|$)/i).test(voice.lang));
    function selectedVoice(lang) {
        const list = voices(lang);
        return list.find(voice => voice.voiceURI === preferred)
            || list.find(voice => /^en[-_]PH$/i.test(voice.lang))
            || list.find(voice => /natural|premium|enhanced/i.test(voice.name))
            || list.find(voice => voice.default)
            || list[0];
    }
    window.LakbayNarrator = {
        get enabled(){return enabled;},
        stop:stopPlayback,
        play(text,{languages=[],onend=()=>{},onerror=()=>{},onpart=()=>{}}={}){
            stopPlayback();if(!enabled||volume===0){onend();return;}
            const parts=(Array.isArray(text)?text:[text]).filter(part=>typeof part==='string'&&part.trim());
            if(!parts.length){onend();return;}
            const token=++version;
            const finish=error=>{if(token!==version)return;version++;playback=null;notify(false);if(error)onerror(error);else onend();};
            function deviceVoice(part,next,started,lang){
                if(lang==='fil' && !voices(lang).length){finish('no-fil-voice');return;}
                if(token!==version)return;
                if(!speech||!window.SpeechSynthesisUtterance){finish(true);return;}
                const utterance=window.LakbayNarrator.create(part,lang);playback={utterance};
                utterance.onstart=started;
                utterance.onend=next;utterance.onerror=()=>finish(true);
                try{speech.speak(utterance);}catch{finish(true);}
            }
            notify(true);
            function next(index){
                if(token!==version)return;
                if(index>=parts.length){finish(false);return;}
                const part=parts[index],advance=()=>next(index+1),lang=languages[index],clip=lang==='fil'?null:recordedClip(part);
                const started=()=>{if(token===version)onpart(index);};
                if(clip){
                    const audio=new Audio(clip);audio.volume=volume/100;playback={audio};let failed=false;
                    const fallback=()=>{if(failed||token!==version)return;failed=true;audio.pause();deviceVoice(part,advance,started,lang);};
                    audio.onplaying=()=>{if(!failed)started();};
                    audio.onended=advance;audio.onerror=fallback;audio.play().catch(fallback);
                }else deviceVoice(part,advance,started,lang);
            }
            next(0);
        },
        create(text,lang) {
            const utterance = new SpeechSynthesisUtterance(text);
            const voice = selectedVoice(lang);
            if (voice) utterance.voice = voice;
            utterance.lang = voice?.lang || (lang==='fil'?'fil-PH':'en-PH');
            // A slightly brighter delivery while keeping explanations unhurried.
            utterance.rate = .96;
            utterance.pitch = 1.12;
            utterance.volume=volume/100;
            return utterance;
        }
    };
    const quickSettings = document.getElementById('lessonAudioSettings');
    const host = quickSettings || document.querySelector('.lesson-options') || document.querySelector('.lab-full');
    if (!host || !speech || !window.SpeechSynthesisUtterance) return;
    const panel = document.createElement('div');panel.className = 'narrator-options';
    const label = document.createElement('label');label.textContent = 'Narrator voice';
    const select = document.createElement('select');label.append(select);
    const sample = document.createElement('button');sample.type='button';sample.textContent='Try voice';
    const note = document.createElement('p');note.textContent='Choose a voice you enjoy. Voices depend on this device.';
    const status = document.createElement('p');status.setAttribute('role','status');
    const narrationLabel=document.createElement('label'),toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=enabled;
    narrationLabel.append(toggle,document.createTextNode('Narration'));
    const volumeLabel=document.createElement('label');volumeLabel.textContent='Voice volume';const volumeControl=document.createElement('input');volumeControl.type='range';volumeControl.min='0';volumeControl.max='100';volumeControl.value=String(volume);volumeLabel.append(volumeControl);
    panel.append(narrationLabel,label,volumeLabel,sample,note,status);host.append(panel);
    function refresh() {
        const list = voices(document.documentElement.lang);select.replaceChildren();
        const automatic = document.createElement('option');automatic.value='';automatic.textContent='Automatic · adventure guide';select.append(automatic);
        for(const voice of list){const option=document.createElement('option');option.value=voice.voiceURI;option.textContent=`${voice.name} (${voice.lang})`;select.append(option);}
        select.value=list.some(voice=>voice.voiceURI===preferred)?preferred:'';
        note.textContent=document.documentElement.lang==='fil' ? (list.length?'Ang mga boses ay mula sa iyong device.':'Walang boses na Filipino sa device na ito.') : window.LakbayBayaniVoiceClips?.length
            ? 'Try voice plays Bayani’s recorded greeting. Other lesson text uses the selected voice until its recording is added.'
            : list.length?'A bright, clear delivery. Voices depend on this device.':'Using the device voice while the voice list loads.';
    }
    const stop = () => {
        document.dispatchEvent(new CustomEvent('mission-reading-stop'));
        document.getElementById('labStop')?.click();
        speech.cancel();
        stopPlayback();
    };
    select.addEventListener('change',()=>{
        stop();preferred=select.value;
        try { localStorage.setItem(key,preferred); } catch {}
        status.textContent='Voice selected. Tap Try voice or Listen to hear it.';
    });
    toggle.addEventListener('change',()=>{enabled=toggle.checked;save('lakbay.narration-enabled',enabled?'on':'off');stop();document.dispatchEvent(new CustomEvent('lakbay:narration-preference'));});
    const quickLabel=document.querySelector('[data-quick-voice]');
    const quickVolume=quickLabel?.querySelector('input');
    const quickPreview=document.querySelector('[data-quick-voice-preview]');
    const quickStatus=document.querySelector('[data-quick-voice-status]');
    const quickLevel=quickLabel?.querySelector('[data-quick-voice-level]');
    const volumeControls=[volumeControl,quickVolume].filter(Boolean);
    for(const control of volumeControls){
        control.value=String(volume);
        control.addEventListener('input',()=>{
            volume=Number(control.value);
            save('lakbay.narration-volume',volume);
            for(const slider of volumeControls)slider.value=String(volume);
            if(quickLevel)quickLevel.textContent=volume+'%';
            if(volume===0)stop();
            else if(playback?.audio)playback.audio.volume=volume/100;
        });
    }
    function playSample(status){
        stop();
        if(!enabled){status.textContent='Turn on Narration to try a voice.';return;}
        if(volume===0){status.textContent='Raise the voice volume to hear a sample.';return;}
        status.textContent='Playing voice sample…';
        const fil=document.documentElement.lang==='fil';
        window.LakbayNarrator.play(fil?'Kumusta! Ako si Bayani. Handa ka na bang tuklasin ang kasaysayan ng Pilipinas?':"Kumusta, explorer! I'm Bayani. Ready to discover Philippine history? Let's look closely at our first clue. Take your time—we'll figure it out together!",{
            languages:[fil?'fil':'en'],
            onend:()=>{status.textContent=fil?'Tapos na ang halimbawa.':'Voice sample finished. Lesson narration uses a recording when one is available.';},
            onerror:()=>{status.textContent='Audio could not play. Try another available voice.';}
        });
    }
    sample.addEventListener('click',()=>playSample(status));
    if(quickLabel&&quickPreview&&quickStatus){
        volumeLabel.hidden=true;
        sample.hidden=true;
        if(quickLevel)quickLevel.textContent=volume+'%';
        quickLabel.hidden=false;
        quickPreview.hidden=false;
        quickPreview.addEventListener('click',()=>playSample(quickStatus));
    }
    speech.addEventListener('voiceschanged',refresh);
    new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    window.addEventListener('pagehide',stopPlayback);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
    refresh();
})();
