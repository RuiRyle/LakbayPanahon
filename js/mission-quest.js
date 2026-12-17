// One authored activity at a time. Grading and persistence remain in story.js.
(() => {
    const card = document.getElementById('storyReadingCard');
    const tip = document.getElementById('missionBayaniTip');
    const oldNav = document.getElementById('missionQuestSteps');
    const sceneHeading = document.getElementById('sceneTitle');
    const sceneHeader = sceneHeading?.closest('.lesson-scene-header');
    if (!card || !tip || !sceneHeading) return;
    document.body.classList.add('simple-lesson');
    card.classList.add('lesson-expedition');
    oldNav.hidden = true;
    const flow = document.createElement('nav');
    flow.className = 'lesson-flow';
    flow.setAttribute('aria-label', 'Scene navigation');
    const status = document.createElement('div');
    status.className = 'lesson-scene-step';
    const counter = document.createElement('p');
    counter.className = 'lesson-step-count';
    counter.setAttribute('role','status');
    counter.setAttribute('aria-atomic','true');
    const stepName = document.createElement('strong');
    stepName.className = 'lesson-step-name';
    counter.append(stepName);
    const sceneProgress = document.createElement('progress');
    sceneProgress.className = 'lesson-scene-step-progress';
    sceneProgress.setAttribute('aria-label', 'Current scene progress');
    status.append(counter, sceneProgress);
    if (sceneHeader) sceneHeading.after(status);
    else card.before(status);
    const goal=document.createElement('section');goal.className='lesson-goal';goal.hidden=true;
    document.getElementById('storyText').before(goal);
    const pilot=document.createElement('div');
    pilot.className='lesson-island-pilot';pilot.hidden=true;
    document.getElementById('storyText').before(pilot);
    const readingHelp = document.createElement('div');
    readingHelp.className = 'lesson-reading-help';
    (document.querySelector('.story-beat-toolbar') || document.getElementById('storyText')).after(readingHelp);
    const scenePrompts = [
        ['Can you help a new explorer find the Philippines?', 'Start with the green islands. Look for a nearby place and the line marking the Equator.'],
        ['Which city is farther south, Cebu City or Davao City?', 'Find the north arrow first, then compare the two labelled dots.'],
        ['Find the north arrow. Which island group is farthest north?', 'Use the north arrow to compare the labels from top to bottom.'],
        ['How might living near water shape the work people do?', 'Look at the water around the islands. Think about the skills and tools people would need.'],
        ['What can this map tell you about the two cities?', 'Read the legend and compare the dots. Think about what the map leaves out.'],
        ['What can the map tell you about the islands, and what can it leave out?', 'Separate what you can see on the map from what you learned about people and their choices.']
    ];
    const islandGroups = [
        ['Luzon','Luzon is generally north of the Visayas.','47.5%','31.3%'],
        ['Visayas','The Visayas lie between Luzon and Mindanao.','52.5%','52.4%'],
        ['Mindanao','Mindanao is generally south of the Visayas.','57.6%','68.7%']
    ];
    const islandSceneNumber = id => Number(/^prologue-mission1-scene([1-6])$/.exec(id || '')?.[1] || 0);
    const mapFrame = document.createElement('div');
    mapFrame.className = 'lesson-island-map-frame';
    const mapImage = document.getElementById('storySceneImage');
    mapImage.before(mapFrame);
    mapFrame.append(mapImage);
    const locatorPrompt = document.createElement('p');
    locatorPrompt.className = 'lesson-locator-prompt';
    locatorPrompt.textContent = 'Find the Philippines. Tap the green islands on the map.';
    locatorPrompt.hidden = true;
    mapFrame.closest('figure').before(locatorPrompt);
    const locatorFeedback = document.createElement('p');
    locatorFeedback.className = 'lesson-locator-feedback';
    locatorFeedback.setAttribute('role', 'status');
    const locatorPin = document.createElement('button');
    locatorPin.type = 'button';
    locatorPin.className = 'lesson-locator-pin';
    locatorPin.setAttribute('aria-label', 'Find the Philippines on the map');
    locatorPin.hidden = true;
    mapFrame.append(locatorPin);
    mapFrame.after(locatorFeedback);
    locatorPin.addEventListener('click', () => {
        locatorPin.classList.add('is-found');
        locatorPin.setAttribute('aria-label','Philippines found');
        locatorFeedback.textContent = 'You found it! The Philippines is east of Vietnam and south of Taiwan.';
    });

    function renderMapEvidence(guidance) {
        const panel = document.createElement('section');
        panel.className = 'lesson-island-hint lesson-map-evidence';
        const body = document.createElement('div');
        const briefing = document.createElement('header');
        briefing.className = 'lesson-map-briefing';
        const portrait = document.createElement('img');
        portrait.src = '../assets/brand/bayani-explorer-still.svg';
        portrait.alt = '';
        portrait.width = 52;
        portrait.height = 55;
        const title = document.createElement('h3');
        title.className = 'lesson-island-question';
        panel.setAttribute('aria-labelledby', 'bayani-map-question');
        briefing.append(portrait, title);
        const choices = document.createElement('div');
        choices.className = 'lesson-map-answers';
        choices.setAttribute('role', 'group');
        title.id = 'bayani-map-question';
        title.textContent = 'Look at the map. Which island group is farthest north?';
        choices.setAttribute('aria-labelledby', title.id);
        const feedback = document.createElement('p');
        feedback.className = 'lesson-map-coaching';
        feedback.setAttribute('role', 'status');
        const replay = document.createElement('button');
        replay.type = 'button';
        replay.className = 'text-button lesson-map-replay';
        replay.textContent = 'Replay map highlight';
        replay.hidden = true;
        const reveal = (correct) => {
            mapFrame.classList.remove('is-evidence-revealed', 'is-evidence-hint');
            void mapFrame.offsetWidth;
            mapFrame.classList.add(correct ? 'is-evidence-revealed' : 'is-evidence-hint');
            mapFrame.scrollIntoView({block:'nearest', behavior:'instant'});
        };
        replay.addEventListener('click', () => reveal(true));
        for (const [label] of islandGroups) {
            const answer = document.createElement('button');
            answer.type = 'button';
            answer.textContent = label;
            answer.setAttribute('aria-pressed', 'false');
            answer.addEventListener('click', () => {
                for (const choice of choices.children) {
                    choice.setAttribute('aria-pressed', String(choice === answer));
                }
                feedback.textContent = label === 'Luzon'
                    ? 'You got it! The north arrow points up. Luzon is above the Visayas and Mindanao.'
                    : 'Try again. Find the north arrow. It points up. Which label is highest on the map?';
                replay.hidden = label !== 'Luzon';
                reveal(label === 'Luzon');
            });
            choices.append(answer);
        }
        const hint = document.createElement('details');
        const hintLabel = document.createElement('summary');
        hintLabel.textContent = 'Ask Bayani for a clue';
        const hintText = document.createElement('p');
        hintText.textContent = guidance;
        hint.append(hintLabel, hintText);
        body.append(briefing, choices, hint, feedback, replay);
        panel.append(body);
        return panel;
    }

    function renderIslandPilot(id) {
        pilot.replaceChildren();
        mapFrame.classList.remove('is-evidence-revealed', 'is-evidence-hint');
        for (const pin of mapFrame.querySelectorAll('button:not(.lesson-locator-pin)')) pin.remove();
        locatorPin.classList.remove('is-found');
        locatorPin.setAttribute('aria-label','Find the Philippines on the map');
        locatorFeedback.textContent = '';
        const number = islandSceneNumber(id);
        mapFrame.classList.toggle('is-interactive-map', number === 3);
        if (!number) return;
        const [prompt, guidance] = scenePrompts[number-1];
        const question = document.createElement('p');
        question.className = 'lesson-island-question';
        question.textContent = prompt;
        if (number !== 1 && number !== 3) pilot.append(question);
        if (number === 3) {
            const choices = document.createElement('div');
            choices.className = 'lesson-island-choices';
            choices.setAttribute('role','group');
            choices.setAttribute('aria-label','Explore the island groups');
            const clue = document.createElement('p');
            const revealedDetails = new Set();
            clue.className = 'lesson-island-clue';
            clue.setAttribute('role','status');
            clue.textContent = 'Choose an island group to see a clue.';
            function selection(label, copy) {
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = label;
                button.setAttribute('aria-pressed','false');
                button.addEventListener('click',()=>{
                    clue.textContent = copy;
                    if (!revealedDetails.has(label)) {
                        revealedDetails.add(label);
                        window.LakbayLessonAudio?.play('map');
                    }
                    mapFrame.classList.remove('is-evidence-revealed');
                    mapFrame.classList.toggle('is-evidence-hint', label === 'North arrow');
                    for (const option of choices.children) option.setAttribute('aria-pressed',String(option === button));
                    for (const pin of mapFrame.querySelectorAll('button')) pin.setAttribute('aria-pressed',String(pin.getAttribute('aria-label') === label));
                });
                return button;
            }
            for (const [label, copy, x, y] of islandGroups) {
                const button = selection(label, copy);
                const pin = document.createElement('button');
                pin.type = 'button';
                pin.setAttribute('aria-label',label);
                pin.setAttribute('aria-pressed','false');
                pin.style.left = x;
                pin.style.top = y;
                pin.addEventListener('click',()=>button.click());
                choices.append(button);
                mapFrame.append(pin);
            }
            const north = selection('North arrow', 'The north arrow points up. Use it to compare which label is farthest north.');
            choices.children[0].after(north);
            pilot.append(choices,clue,renderMapEvidence(guidance));
            return;
        }
        const hint = document.createElement('details');
        hint.className = 'lesson-island-hint';
        const summary = document.createElement('summary');
        summary.textContent = 'Need a hint?';
        const hintText = document.createElement('p');
        hintText.textContent = guidance;
        hint.append(summary,hintText);
        readingHelp.replaceChildren(hint);
    }
    const understanding=document.createElement('section');understanding.id='lessonUnderstanding';understanding.hidden=true;
    const storyText=document.getElementById('storyText');
    storyText.after(understanding);
    const supporting=['storyDiscovery','storyKeyTerm','historicalInsight'].map(id=>document.getElementById(id)).filter(Boolean);
    const sceneImage=document.getElementById('storySceneImage');
    const storyVisual=document.getElementById('storyVisual');
    const artworkFrame = storyVisual.querySelector('.story-artwork-frame');
    const enlarge=document.createElement('button');enlarge.type='button';enlarge.className='lesson-image-open';enlarge.textContent='Enlarge image';enlarge.hidden=true;
    (artworkFrame || storyVisual).append(enlarge);
    const viewer=window.LakbayImageViewer?.create({getImage:()=>sceneImage,getCaption:()=>document.getElementById('storyVisualCaption').textContent});
    enlarge.setAttribute('aria-haspopup','dialog');
    enlarge.addEventListener('click',()=>viewer?.open(enlarge));
    sceneImage.addEventListener('click',()=>viewer?.open(enlarge));
    const review=document.createElement('details');review.className='lesson-field-notes';review.hidden=true;
    const back = document.createElement('button');
    const next = document.createElement('button');
    const guidance = document.createElement('span');
    guidance.className = 'lesson-next-hint';
    guidance.setAttribute('aria-hidden','true');
    back.type = next.type = 'button';
    back.className = 'text-button';
    next.className = 'begin-mission-button';
    back.textContent = 'Back';
    flow.append(back,guidance,next);
    const footer = document.createElement('footer');
    footer.className = 'lesson-scene-footer';
    footer.append(tip.closest('.mission-bayani'), flow);
    card.querySelector('.story-reading-content').append(review);
    card.append(footer);
    const ids = ['storyText','lessonUnderstanding','storyExplore',
        'storyClueHunt','storyTradeActivity','storyRouteActivity','storyExhibitActivity','storyDecision','storyQuickCheck'];
    function block(title,text) {
        const section=document.createElement('section');section.className='lesson-explanation';
        const heading=document.createElement('h3');heading.textContent=title;
        const paragraph=document.createElement('p');paragraph.textContent=text;section.append(heading,paragraph);return section;
    }
    function mountOptionalTask(host,teaching) {
        if (teaching.sceneNumber!==3) return null;
        try {
            const task=window.LakbayFieldTasks?.create?.(teaching.missionId,teaching.sceneNumber);
            if (!task) return null;
            const title=task.querySelector('#field-task-title')?.textContent?.trim();
            host.append(task);
            if (title) host.dataset.nextLabel=title;
            return task;
        } catch (error) {
            console.warn('Optional story activity unavailable',error);
            return null;
        }
    }
    function prepareTeaching(teaching={}) {
        readingHelp.after(goal);
        goal.replaceChildren();const goalText=teaching.goal||teaching.goals?.[0];goal.hidden=!goalText;
        if(!goal.hidden){
            const goals = [...new Set([goalText, ...(teaching.goals || [])].filter(Boolean))];
            const disclosure = document.createElement('details');
            disclosure.className = 'lesson-goal-details';
            const summary = document.createElement('summary');
            summary.textContent = 'What will I learn?';
            const list = document.createElement('ul');
            for (const item of goals) {
                const entry = document.createElement('li');
                entry.textContent = item;
                list.append(entry);
            }
            disclosure.append(summary, list);
            goal.append(disclosure);
        }
        understanding.replaceChildren();
        const help=teaching.help;
        const addExplanation=(parent,title,copy,kind)=>{
            const section=block(title,copy);
            section.classList.add(kind);
            parent.append(section);
        };
        const overview=document.createElement('div');
        overview.className='lesson-idea-overview';
        const hasIdea = typeof help?.explanation === 'string' && Boolean(help.explanation.trim());
        if (hasIdea) addExplanation(overview,'The key idea',help.explanation,'lesson-key-idea');
        if(typeof help?.example==='string'&&help.example.trim())addExplanation(overview,'See it in an example',help.example,'lesson-example');
        if(overview.childElementCount)understanding.append(overview);
        understanding.dataset.nextLabel = hasIdea ? 'The key idea' : overview.childElementCount ? 'Example' : 'Scene notes';
        const task = mountOptionalTask(understanding,teaching);
        const companion = document.createElement('details');
        companion.className = 'lesson-bayani-help';
        const companionTitle = document.createElement('summary');
        const portrait = document.createElement('img');
        portrait.src = '../assets/brand/bayani-explorer-still.svg';
        portrait.alt = '';
        portrait.width = 40;
        portrait.height = 42;
        companion.append(companionTitle);
        if(Array.isArray(help?.vocabulary)){
            const glossary=document.createElement('section');
            glossary.className='lesson-glossary';
            const heading=document.createElement('h3');
            heading.textContent='What these words mean';
            const definitions=document.createElement('dl');
            for(const word of help.vocabulary){
                if(typeof word?.term!=='string'||!word.term.trim()||typeof word.definition!=='string'||!word.definition.trim())continue;
                const term=document.createElement('dt');
                term.textContent=word.term;
                const definition=document.createElement('dd');
                definition.textContent=word.definition;
                const entry=document.createElement('div');
                entry.append(term,definition);
                definitions.append(entry);
            }
            if(definitions.childElementCount){glossary.append(heading,definitions);companion.append(glossary);}
        }
        if (typeof help?.guidingQuestion === 'string' && help.guidingQuestion.trim()) {
            const clue = block('A clue to look for', help.guidingQuestion.trim());
            clue.className = 'lesson-bayani-clue';
            companion.append(clue);
        }
        if (companion.children.length > 1) {
            const words = companion.querySelectorAll('dt').length;
            const hasHint = Boolean(companion.querySelector('.lesson-bayani-clue'));
            const detail = document.createElement('span');
            detail.className = 'bayani-help-label';
            const preview = document.createElement('small');
            preview.textContent = [words ? words + (words === 1 ? ' word explained' : ' words explained') : '', hasHint ? 'A clue to look for' : ''].filter(Boolean).join(' · ');
            detail.append('Help from Bayani',preview);
            companionTitle.replaceChildren(portrait,detail);
            understanding.append(companion);
        }
        // Keep authored discoveries, terms and insights together instead of separate pages.
        const notes=document.createElement('details');notes.className='lesson-review';const notesLabel=document.createElement('summary');notesLabel.textContent='Read the scene notes';notes.append(notesLabel);
        for(const node of supporting){node.classList.remove('lesson-shelved');(hasIdea?notes:understanding).append(node);}
        if(hasIdea&&supporting.some(node=>!node.hidden))understanding.append(notes);
        understanding.hidden=!task && !overview.childElementCount && !supporting.some(node=>!node.hidden);
        review.replaceChildren();review.open=false;
        const summary=document.createElement('summary');
        const icon=document.createElement('span');
        icon.className='interface-icon interface-icon--book-open';
        icon.setAttribute('aria-hidden','true');
        const title=document.createElement('span');
        title.textContent='Review the lesson notes';
        summary.append(icon,title);
        const pages=document.createElement('div');
        pages.className='lesson-field-pages';
        if(hasIdea)addExplanation(pages,'The key idea',help.explanation,'lesson-field-key');
        if(typeof help?.example==='string'&&help.example.trim())addExplanation(pages,'Worked example',help.example,'lesson-field-example');
        if(teaching.content)addExplanation(pages,'Story notes',teaching.content,'lesson-field-story');
        for (const page of pages.children) page.classList.replace('lesson-explanation', 'lesson-field-page');
        const storyNotes = pages.querySelector('.lesson-field-story');
        if (storyNotes) {
            const paragraph = storyNotes.querySelector('p');
            const paragraphs = paragraph.textContent.trim().split(/\r?\n\s*\r?\n/).map(text => {
                const part = document.createElement('p');
                part.textContent = text;
                return part;
            });
            paragraph.replaceWith(...paragraphs);
        }
        review.append(summary,pages);
        if(document.getElementById('storyDecisionChoices')){
            const retry=document.createElement('button');
            retry.type='button';
            retry.className='text-button lesson-return-choice';
            retry.textContent='Back to my choices';
            retry.addEventListener('click',()=>{
                const choice=document.querySelector('#storyDecisionChoices button:not(:disabled)');
                if(!choice)return;
                review.open=false;
                choice.focus();
            });
            review.append(retry);
        }
    }
    let state = {}, sceneId, activeId = 'storyText', reading = {index:0,total:1}, queued = false;
    let savedPage, readingReady = false;
    let displayedStep;
    const arrivals = new WeakMap();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function animateArrival(element) {
        if (!element?.animate || reducedMotion.matches || document.querySelector('.lakbay-reduce-motion')) return;
        arrivals.get(element)?.cancel();
        arrivals.set(element, element.animate(
            [{opacity:.8, transform:'translateX(8px)'}, {opacity:1, transform:'translateX(0)'}],
            {duration:220, easing:'ease-out'}
        ));
    }
    const available = () => ids.filter(id => {
        const node = document.getElementById(id);
        return node && !node.hidden && node.textContent.trim();
    });
    function render() {
        queued = false;
        const units = available();
        if (!units.includes(activeId)) activeId = units[0];
        const index = units.indexOf(activeId);
        for (const id of ids) document.getElementById(id)?.classList.toggle('lesson-shelved',id !== activeId);
        const isRead = activeId === 'storyText';
        const showLocator = isRead && islandSceneNumber(sceneId) === 1 && !mapImage.hidden &&
            mapImage.getAttribute('src')?.endsWith('/prologue-region-map.svg') && mapImage.naturalWidth > 0;
        if (locatorPrompt.hidden === Boolean(showLocator)) locatorPrompt.hidden = !showLocator;
        if (locatorPin.hidden === Boolean(showLocator)) locatorPin.hidden = !showLocator;
        if (locatorFeedback.hidden === Boolean(showLocator)) locatorFeedback.hidden = !showLocator;
        card.classList.toggle('lesson-field-desk', isRead || ['lessonUnderstanding','storyExplore','storyDecision'].includes(activeId));
        const investigatingMap = islandSceneNumber(sceneId) === 3 && activeId === 'lessonUnderstanding';
        const hidePilot=(!isRead && !investigatingMap)||!pilot.childElementCount;
        if(pilot.hidden!==hidePilot)pilot.hidden=hidePilot;
        goal.classList.toggle('lesson-shelved',!isRead);
        const hideReadingHelp = !isRead || !readingHelp.childElementCount;
        if (readingHelp.hidden !== hideReadingHelp) readingHelp.hidden = hideReadingHelp;
        const hideReview=isRead||activeId==='lessonUnderstanding'||card.hidden||!review.querySelector('.lesson-field-page');
        if(review.hidden!==hideReview)review.hidden=hideReview;
        card.classList.toggle('lesson-reading',isRead);
        card.classList.toggle('lesson-understanding',activeId==='lessonUnderstanding');
        const artworkState=storyVisual.dataset.artworkState;
        const hideEnlarge=!viewer||typeof viewer.dialog.showModal!=='function'||!['loading','ready','unavailable'].includes(artworkState);
        const enlargeHost = storyVisual;
        if (enlarge.parentElement !== enlargeHost) enlargeHost.append(enlarge);
        if(enlarge.hidden!==hideEnlarge)enlarge.hidden=hideEnlarge;
        if(enlarge.disabled!==sceneImage.hidden)enlarge.disabled=sceneImage.hidden;
        card.querySelector('.story-beat-toolbar')?.classList.toggle('lesson-shelved',!isRead);
        card.querySelector('.story-ai-assistance')?.classList.toggle('lesson-shelved',!isRead);
        const saver=document.getElementById('sceneEvidenceSaver');
        if(saver && !saver.parentElement.classList.contains('lesson-journal-options')){
            document.querySelector('.lesson-journal-options')?.remove();
            const details=document.createElement('details');details.className='lesson-journal-options';
            const summary=document.createElement('summary');summary.textContent='Keep these clues (optional)';
            saver.before(details);details.append(summary,saver);
        }
        saver?.parentElement.classList.toggle('lesson-shelved',activeId !== 'storyExplore');
        const hideFlow = card.hidden || !units.length;
        if (status.hidden !== hideFlow) status.hidden = hideFlow;
        flow.hidden = hideFlow;
        const readingParts = Math.max(1, reading.total);
        const hasReading = units.includes('storyText');
        const totalSteps = units.length + (hasReading ? readingParts - 1 : 0);
        const currentStep = isRead ? (reading.expanded ? readingParts : reading.index + 1)
            : index + 1 + (hasReading ? readingParts - 1 : 0);
        const stepLabel = `Page ${currentStep} of ${totalSteps}`;
        // The visible counter can be translated. Only page changes should redraw it.
        if (stepName.dataset.step !== stepLabel) {
            stepName.dataset.step = stepLabel;
            stepName.textContent = stepLabel;
        }
        sceneProgress.max = Math.max(1, totalSteps);
        sceneProgress.value = Math.max(0, currentStep);
        sceneProgress.setAttribute('aria-valuetext', stepLabel);
        if (!hideFlow && sceneId && (!hasReading || readingReady)) {
            document.dispatchEvent(new CustomEvent('mission-page-state', {
                detail: { sceneId, section: activeId, number: currentStep, total: totalSteps }
            }));
        }
        const pending = state.completed?.[activeId] === false;
        document.querySelector('.mission-bayani').classList.toggle('is-ready',!pending && !isRead);
        next.disabled = pending;
        const moreReading = isRead && !reading.expanded && reading.index < reading.total-1;
        const nextId=units[index+1];
        const nextLabel = moreReading || nextId ? 'Next page' : state.lastScene ? 'Finish lesson' : 'Next scene';
        next.textContent = nextLabel;
        const destinations = {lessonUnderstanding:understanding.dataset.nextLabel, storyExplore:'Explore clues',
            storyClueHunt:'Clue hunt', storyTradeActivity:'Trade activity', storyRouteActivity:'Route activity',
            storyExhibitActivity:'Exhibit', storyDecision:'Make a choice', storyQuickCheck:'Quick check'};
        const hint = !pending && !moreReading && destinations[nextId];
        if (guidance.hidden !== !hint) guidance.hidden = !hint;
        if (hint && guidance.textContent !== 'Up next · ' + hint) guidance.textContent = 'Up next · ' + hint;
        if (hint) next.setAttribute('aria-label',nextLabel + ' · ' + hint);
        else next.removeAttribute('aria-label');
        if (pending) next.setAttribute('aria-describedby', 'missionBayaniTip');
        else next.removeAttribute('aria-describedby');
        const firstStep = index <= 0 && (!isRead || reading.expanded || reading.index === 0);
        const hideBack = firstStep && document.getElementById('previousStoryButton').disabled;
        if (back.hidden !== hideBack) back.hidden = hideBack;
        back.disabled = hideBack;
        back.textContent = firstStep ? 'Previous scene' : 'Back';
        const nextTip = card.hidden ? 'Well done! Review what you learned, then try the mission quiz.'
            : pending ? (activeId === state.targetId ? state.tip : 'Complete this activity to continue.')
            : '';
        const bayani = tip.closest('.mission-bayani');
        if (bayani.hidden !== !nextTip) bayani.hidden = !nextTip;
        if (tip.textContent !== nextTip) {
            tip.textContent = nextTip;
            const portrait = tip.closest('.mission-bayani')?.querySelector('img');
            if (!card.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
                !document.body.classList.contains('lakbay-reduce-motion')) {
                portrait?.animate([{ translate: '0 0' }, { translate: '0 -3px' }, { translate: '0 0' }],
                    { duration: 260, easing: 'ease-out' });
            }
        }
        if (!card.hidden && sceneId && activeId) {
            const step = JSON.stringify([sceneId, activeId, isRead && reading.index, isRead && Boolean(reading.expanded)]);
            if (displayedStep && displayedStep !== step) {
                animateArrival(document.getElementById(activeId));
            }
            displayedStep = step;
        }
    }
    function schedule() { if (!queued) { queued=true;queueMicrotask(render); } }
    function move(id) {
        document.dispatchEvent(new CustomEvent('mission-reading-stop'));
        activeId = id;render();
        const target = document.getElementById(activeId);
        if (!target) return;
        const heading = [...target.querySelectorAll('h3, h4')].find(element => element.getClientRects().length) || target;
        heading.tabIndex = -1;
        heading.focus({preventScroll:true});
        target.scrollIntoView({block:'start',behavior:'instant'});
    }
    function moveReading(direction) {
        document.dispatchEvent(new CustomEvent('mission-reading-command',{detail:direction}));
        storyText.tabIndex = -1;
        storyText.focus({preventScroll:true});
        storyText.scrollIntoView({block:'nearest',behavior:'instant'});
    }
    next.addEventListener('click',event=>{
        if(next.disabled || event.detail > 1)return;
        if(activeId==='storyText' && !reading.expanded && reading.index<reading.total-1){
            moveReading('next');return;
        }
        const units=available(),index=units.indexOf(activeId);
        if(index<units.length-1)move(units[index+1]);
        else if(!document.getElementById('continueStoryButton').disabled)document.getElementById('continueStoryButton').click();
        else if(state.targetId)move(state.targetId);
    });
    back.addEventListener('click',event=>{
        if(back.disabled || event.detail > 1)return;
        if(activeId==='storyText'&&!reading.expanded&&reading.index>0){
            moveReading('back');return;
        }
        const units=available(),index=units.indexOf(activeId);
        if(index>0)move(units[index-1]);
        else document.getElementById('previousStoryButton').click();
    });
    document.addEventListener('mission-quest-update',event=>{
        const previous=state;
        state=event.detail;
        if(sceneId===state.sceneId&&Object.entries(state.completed||{}).some(([id,complete])=>complete&&previous.completed?.[id]===false))window.LakbayLessonAudio?.play('success');
        if (sceneId !== state.sceneId) {
            sceneId = state.sceneId;
            reading = {index:0,total:1};
            prepareTeaching(state.teaching);
            renderIslandPilot(sceneId);
            activeId = state.startAtEvidence && !understanding.hidden ? 'lessonUnderstanding' : 'storyText';
            if (savedPage && ids.includes(savedPage.section)) {
                const pages = available();
                const requested = pages.indexOf(savedPage.section);
                const pending = pages.findIndex(id => state.completed?.[id] === false);
                if (requested >= 0) activeId = pages[pending >= 0 && pending < requested ? pending : requested];
            }
            savedPage = null;
            card.querySelector('.lesson-review-bookmark')?.remove();
            if (state.reviewBookmark) {
                const bookmark = document.createElement('p');
                bookmark.className = 'lesson-review-bookmark';
                bookmark.textContent = 'Start your review here';
                document.getElementById('sceneTitle').before(bookmark);
            }
            if (activeId === 'lessonUnderstanding') {
                const help = understanding.querySelector('.lesson-bayani-help');
                if (help) help.open = true;
            }
            render();
        }
        schedule();
    });
    document.addEventListener('mission-scene-start',event=>{
        sceneId=undefined;activeId='storyText';readingReady=false;savedPage=event.detail?.page;
        readingHelp.replaceChildren();viewer?.close();
    });
    document.addEventListener('mission-reading-state',event=>{reading=event.detail;readingReady=true;schedule();});
    mapImage.addEventListener('load', schedule);
    card.addEventListener('toggle',event=>{
        if (event.target instanceof HTMLDetailsElement && event.target.open) {
            for (const child of event.target.children) {
                if (child.tagName !== 'SUMMARY') animateArrival(child);
            }
        }
    },true);
    const feedbackSelector = '#storyAiExplainResponse, #storyClueHuntFeedback, #storyDecisionFeedback, #quickCheckFeedback, .lesson-map-coaching, .trade-plan-feedback';
    new MutationObserver(records=>{
        if(records.some(record=>!record.target.closest('.lesson-flow, .story-beat-toolbar, .mission-bayani, .field-task')))schedule();
        const feedback = new Set(records.map(record=>record.target.closest(feedbackSelector)));
        for (const panel of feedback) {
            if (panel && !panel.closest('[hidden]') && panel.textContent.trim()) animateArrival(panel);
        }
    }).observe(card,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-artwork-state']});
    new MutationObserver(()=>{
        if(document.getElementById('storyContent').hidden){
            viewer?.close();
        }
    }).observe(document.getElementById('storyContent'),{attributes:true,attributeFilter:['hidden']});
    const completion = document.getElementById('storyCompleteSection');
    if (completion) {
        new MutationObserver(()=>{
            if (!completion.hidden) animateArrival(completion);
        }).observe(completion,{attributes:true,attributeFilter:['hidden']});
    }
    render();
})();
