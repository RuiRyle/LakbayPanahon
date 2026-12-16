// Scene 3 companion activities. Examples with invented quantities are explicitly marked.
(() => {
'use strict';
const activities = new Map();
function add(id, kind, title, prompt, items, takeaway) {
    if (activities.has(id)) throw new Error('Duplicate activity: '+id);
    activities.set(id, {kind, title, prompt, items, takeaway});
}
const pair = (id,...args) => add(id,'match',...args);
const order = (id,...args) => add(id,'route',...args);
const sort = (id,...args) => add(id,'sort',...args);
const find = (id,...args) => add(id,'evidence',...args);
const budget = (id,...args) => add(id,'balance',...args);
const spot = (id,...args) => add(id,'diagram',...args);

// Prologue and community life. The first mission already has a live island map.
add('prologue-mission2','sea','Reveal the shallow shelf','Lower the water in this model. Can you uncover the shelf while the deep channel stays underwater?',
    ['Shallow shelf','Deep channel'],'A drop in sea level can expose shallow land while deeper water still separates islands.');
pair('prologue-mission3','Label the cave finds','Help a museum put each label in the right place.',
    [['Callao Cave','Cagayan'],['Tabon Caves','Palawan'],['Ancient teeth and bones','Evidence of human presence']],
    'The place where a find was discovered helps us understand the evidence.');
spot('prologue-mission4','Cross the island chain','Trace a possible journey south from Taiwan. This is a practice diagram.',
    [['Taiwan',62,18],['Batanes',50,50],['Northern Luzon',37,82]],
    'Batanes lies between Taiwan and Luzon. A possible route alone cannot tell us who travelled it.');
sort('mission-1','A day at the barangay council','Who might help with each problem in this example?',
    [['Two families need help settling a disagreement.','Datu'],['A child wants to learn a family story.','Family elder'],['A visitor asks who can speak for the community.','Datu']],
    'A leader could settle disputes, while other community members shared knowledge.');
budget('mission-2','Pack the trading baskets','Practice trade: your village has 8 baskets of rice. Keep 5 and trade the rest for fish.',
    ['Rice baskets',8,5,'Fish baskets'],'A good exchange considers what each community needs to keep.');
pair('chapter2-mission1','Build a family knowledge tree','Connect each person in this imagined family to what a child could learn.',
    [['Grandmother tells a family story','Family history'],['Aunt demonstrates weaving','Craft skills'],['Cousin shows a fishing spot','Local knowledge']],
    'Relatives can pass on different kinds of knowledge, even across households.');
order('chapter2-mission2','Arrange the harvest gathering','In this example families bring crops, give thanks together, then share food. Put the scenes in order.',
    ['Bring the harvest','Give thanks','Share the meal'],'This is one example. Communities can celebrate in different ways.');
pair('chapter2-mission3','Prepare a respectful visitor guide','Match the words your guide will explain.',
    [['Islam','A religion'],['Muslim','A person who follows Islam'],['Qur’an','The holy book of Islam']],
    'Using the right words helps us describe beliefs respectfully.');

// Maritime exchange and early cultural evidence.
pair('chapter3-mission1','Rebuild the balangay','Choose the boat part that does each job.',
    [['Join two plank edges','Wooden dowel'],['Support the boat from inside','Frame'],['Tie a frame to a lug','Binding']],
    'Builders used different joins for different parts of the boat.');
budget('chapter3-mission2','Load the coastal canoe','Practice exchange: keep 4 of your 9 fish bundles. Swap each spare bundle for one bag of grain.',
    ['Fish bundles',9,4,'Grain bags'],'Trading a surplus can help two communities meet different needs.');
order('chapter3-mission3','Follow a travelling pattern','Trace how a visiting weaver’s pattern might change as it travels.',
    ['See the visitor’s pattern','Try it with local fibres','Teach the adapted pattern to a neighbour'],
    'People can adapt an idea instead of copying it exactly.');
pair('chapter3-mission4','Bring a port to life','Assign each task before the trading boat leaves.',
    [['Repair a leaking boat','Boatbuilder'],['Gather rice for the voyage','Food producer'],['Make storage jars','Potter']],
    'Many people support trade even when they stay on land.');
sort('chapter4-mission1','Sort the writing samples','Separate an ancient record from a modern lesson aid.',
    [['A metal inscription dated to 900 CE','Laguna Copperplate'],['A modern chart showing Baybayin signs','Teaching card'],['Writing associated with Kawi','Laguna Copperplate'],['A practice sheet made for pupils','Teaching card']],
    'A modern practice chart and an ancient inscription answer different questions.');
order('chapter4-mission2','Shape a clay pot','Put the potter’s work in a useful order.',
    ['Prepare the clay','Shape the vessel','Dry the vessel','Fire the dried pot'],
    'Technology includes the skill of knowing what to do and when.');
find('chapter4-mission3','Record a living tradition','An Ifugao community shares a Hudhud chant. Which TWO details would help you document this performance?',
    [['When and why the chant is performed',true],['The price of a nearby building',false],['How the singers share the verses',true],['The number of seats on your bus',false]],
    'A chant carries knowledge through words, voices and the setting in which it is performed.');
find('chapter4-mission4','Curate a two-source display','Choose TWO exhibits that show different kinds of practical knowledge.',
    [['A Butuan boat joint',true],['An empty display case',false],['A demonstration of weaving',true],['A guess about every household',false]],
    'Boatbuilding and weaving give two different examples of skills developed in early communities.');

// Voyages, encounters and government.
order('chapter5-mission1','Plot the ocean crossing','Put the route cards in order, starting in Spain.',
    ['Spanish port','Atlantic Ocean','Strait near southern South America','Pacific Ocean'],
    'The strait connected the Atlantic part of the route to the Pacific crossing.');
order('chapter5-mission2','Pass a message at Limasawa','Rebuild this example of a conversation across languages.',
    ['A visitor asks a question','An interpreter translates the question','The listener gives a reply','The interpreter translates the reply'],
    'An interpreter helps people understand each other. Understanding a request does not mean accepting it.');
sort('chapter5-mission3','Read the Mactan shoreline','Separate details in the account from guesses about the encounter.',
    [['Coral was near the shore.','Reported detail'],['Everyone saw the encounter the same way.','Guess'],['Low tide made it hard for boats to come close.','Reported detail'],['The tide explains the entire outcome.','Guess']],
    'The shoreline helps explain movement, but one detail cannot explain the whole encounter.');
pair('chapter5-mission4','Check an expedition log','Match each entry in this imagined log to its purpose.',
    [['Reach a trading port','Aim'],['Fresh water for the crew','Need'],['The ship returned without reaching port','Result']],
    'What a voyage set out to do can differ from what it achieved.');
find('chapter6-mission1','Check a Cebu exhibit','Choose TWO details that belong together in a careful account of 1565.',
    [['The expedition faced opposition.',true],['All communities agreed freely.',false],['Tupas and Legazpi made an agreement.',true],['One agreement ended all disagreements.',false]],
    'Opposition and an agreement can both appear in the history of Cebu.');
spot('chapter6-mission2','Walk through a busy port','Trace a sample shipment from the boat to a buyer. Follow the stops in order.',
    [['Boat',20,70],['Landing place',49,48],['Market',77,22]],
    'People at the landing place and market connected sea routes to work on shore.');
sort('chapter6-mission3','Listen at the council','Classify each imagined response to a new demand.',
    [['Can we discuss different terms?','Negotiation'],['We changed our work schedule.','Adaptation'],['We refuse this demand.','Resistance'],['Let us meet to discuss a lower payment.','Negotiation']],
    'The same community could respond in different ways over time.');
sort('chapter6-mission4','Decode the colonial plan','Decide whether each note describes a goal, an action or a result.',
    [['Seek control of a port','Aim'],['Set up a new office','Method'],['Local work routines changed','Effect'],['Negotiate an agreement','Method']],
    'Ask what was wanted, what was done and what changed.');
order('chapter7-mission1','Track an order from Manila','Rebuild a possible paper trail from the central office to a town.',
    ['An official issues an order','A messenger delivers it','A town officer reports what was done'],
    'A copy of an order alone does not prove the town carried it out.');
sort('chapter7-mission2','Compare two town records','An influential family helped lead before and after a new office opened. Sort the details.',
    [['The family still had influence.','Continued'],['The office gained a new title.','Changed'],['The leader now filed a colonial report.','Changed']],
    'Local influence could continue even as the structure of government changed.');
pair('chapter7-mission3','Inspect the tribute folder','Choose what each document can actually help you check.',
    [['List of duties','What was required'],['Receipt for goods','What was collected'],['A resident’s account','What one person experienced']],
    'A written duty to provide protection is different from evidence that people received it.');
spot('chapter7-mission4','Explore a town plan','Visit the homes, the open plaza and the church on this imagined town plan.',
    [['Homes',21,76],['Plaza',50,50],['Church',76,21]],
    'A plan shows an intended layout. You need other evidence to learn where people actually lived.');

// Religion and colonial economies.
order('chapter8-mission1','Prepare a local-language lesson','Arrange a careful way to share a new term with a community.',
    ['Ask how local speakers express the idea','Draft a translation','Check its meaning with local speakers','Use the checked wording in a lesson'],
    'Local speakers helped shape communication across languages.');
sort('chapter8-mission2','Trace the limits of royal power','Does each claim fit what royal patronage could do?',
    [['The Crown could present candidates for certain church offices.','Fits the role'],['The Crown decided what every person believed.','Goes too far'],['Royal officials could influence church administration.','Fits the role']],
    'Influence over appointments did not give the Crown control over every belief.');
pair('chapter8-mission3','Visit the makers’ workshop','Match each clue on a religious object to a craft process.',
    [['Brush strokes','Painting'],['Chisel marks in wood','Carving'],['Interlaced threads','Weaving']],
    'Objects can reveal the skilled work of the people who made them.');
pair('chapter8-mission4','Restore the Bohol label','Put the details of Tamblot’s uprising back under the correct museum headings.',
    [['Leader','Tamblot'],['Place','Bohol'],['Year','1621']],
    'One named case helps us study a local response without speaking for every community.');
budget('chapter9-mission1','Balance a household harvest','Practice numbers: a household gathers 12 sacks. Set aside 3 for a required payment.',
    ['Sacks at home',12,9,'Sacks for tribute'],'A household has fewer goods left after a payment. These numbers are only an example.');
sort('chapter9-mission2','Separate goods from labor','Read the sample demands. Decide what each requires.',
    [['Supply baskets of rice to the government','Bandala'],['Report for required work on a road','Polo y servicios'],['Deliver a required share of crops','Bandala']],
    'Bandala involved produce. Polo y servicios involved labor.');
find('chapter9-mission3','Spot the monopoly rules','Pick TWO examples of government control over tobacco production or sale.',
    [['Officials specify how much tobacco to grow.',true],['A farmer chooses any buyer.',false],['Growers must sell to one authorized buyer.',true],['A family freely chooses its crops.',false]],
    'A monopoly can limit both what people grow and where they sell it.');
pair('chapter9-mission4','Meet the galleon workers','Connect each part of the Manila–Acapulco trade to the people doing the work.',
    [['Make goods for shipment','Craft workers'],['Prepare food for the voyage','Provisioners'],['Handle the ship at sea','Crew']],
    'The galleon trade depended on labor at sea and on shore.');
budget('chapter9-mission5','Plan a grower’s fields','Practice farm: there are 10 plots. A rule reserves 6 for a required crop. How many remain for food?',
    ['Food plots',10,4,'Required crop plots'],'Rules about production can reduce the land available for other crops.');

// Daily life and communities with different experiences of colonial rule.
add('chapter10-mission1','house','Let the breeze in','Open the shutters on both sides of the room to make a path for air.',
    ['Left window','Right window'],'Openings on opposite sides can help air move through a home.');
pair('chapter10-mission2','Find a way to communicate','Choose the best support for each classroom visitor.',
    [['Two people speak different languages','An interpreter'],['A reader meets an unfamiliar word','A glossary'],['A learner wants to hear a word','A spoken example']],
    'A language used in school or worship could affect who understood the message.');
sort('chapter10-mission3','Look past a social label','A register gives a person’s name and social category. Sort the claims about that person.',
    [['The register lists a category.','Shown'],['We know the person’s feelings.','Needs more clues'],['We know how every neighbour treated them.','Needs more clues'],['The name appears in the register.','Shown']],
    'A category may have affected treatment. It cannot tell a whole life story.');
find('chapter10-mission4','Inspect a church design','Select TWO clues showing how builders adapted a design to its setting.',
    [['Local building materials',true],['The price of a modern postcard',false],['Decorative details made by local craftspeople',true],['A visitor’s arrival time',false]],
    'The design reflects contributions from craftspeople who adapted materials and decoration.');
pair('chapter10-mission5','Build a before-and-after display','Choose the source that best answers each question.',
    [['What was supposed to change?','A new rule'],['What happened in one home?','A family account'],['What stayed the same?','Two records from different years']],
    'Compare the rule with evidence from daily life to see what actually changed.');
sort('chapter11-mission1','Mark the limits of a claim','Decide which kind of evidence each record provides.',
    [['Merchants met at a port.','Contact'],['An official collected tribute regularly.','Local administration'],['Two leaders exchanged gifts.','Contact'],['A local office enforced orders over time.','Local administration']],
    'Contact alone cannot establish lasting control over a community.');
spot('chapter11-mission2','Follow a Sulu trade connection','Follow a sample product from a maker to a port and then a trading partner.',
    [['Maker',23,26],['Port',49,66],['Partner',78,35]],
    'Communities in Mindanao and Sulu participated in regional trade through many kinds of work.');
order('chapter11-mission3','Read the terrace layers','In this undisturbed sample, trace the layers from oldest to newest.',
    ['Bottom soil layer','Middle layer with signs of work','Top layer with recent repairs'],
    'Different layers can reveal change. Layer order alone does not give an exact date.');
sort('chapter11-mission4','Choose a council response','Identify the response in each council message.',
    [['Send a delegation to discuss terms.','Diplomacy'],['Change the trading schedule to keep the market open.','Adaptation'],['Decline to follow the demand.','Resistance']],
    'People could resist without fighting, and discussion remained another option.');

// Causes, participation and consequences.
sort('chapter12-mission1','Read the petition box','Separate what people complained about from what they did.',
    [['The required payment is too high.','Grievance'],['Residents send a written request.','Petition'],['The work demand takes people away from home.','Grievance'],['Families sign an appeal.','Petition']],
    'A grievance is the concern. A petition is one way to seek change.');
pair('chapter12-mission2','Locate the Sumuroy account','Connect each detail to its place in the historical record.',
    [['Starting place','Palapag, Samar'],['Starting year','1649'],['Reported concern','Forced labor and abuses']],
    'A place, a time and a stated concern help identify a specific uprising.');
pair('chapter12-mission3','Reconstruct a Lucban marker','Connect each name with what it identifies.',
    [['Hermano Puli','Apolinario de la Cruz'],['Cofradía de San José','A religious association'],['Religious freedom','A concern remembered by the marker']],
    'A historical marker can connect a person, an association and a public concern.');
find('chapter12-mission4','Check the participation map','A marker says an uprising spread from Palapag. Pick TWO claims this supports.',
    [['Palapag was a starting point.',true],['Every family joined.',false],['The uprising reached other places.',true],['All participants had the same reason.',false]],
    'Spread describes reach. It does not count everyone who joined.');
pair('chapter12-mission5','Open the aftermath archive','Choose a record to investigate each consequence.',
    [['Did families move?','Household lists from before and after'],['How did one survivor remember events?','Personal account'],['Was a rule replaced?','Later government order']],
    'Looking at several sources helps us study life after an uprising.');
order('chapter13-mission1','Set the Manila timeline','Put the cards in time order around the British occupation.',
    ['1761 · Before the occupation','1762 · Occupation begins','1764 · Occupation ends','1765 · After the occupation'],
    'The change in control of Manila was temporary. It did not cover the whole archipelago.');
sort('chapter13-mission2','Compare two sides of a reform','Who would be most directly concerned with each effect of the monopoly?',
    [['Income for the colonial treasury','Government'],['Less freedom to choose crops','Grower'],['The cost of enforcing rules','Government'],['Fewer buyers for your crops','Grower']],
    'Revenue for officials and burdens on growers could occur at the same time.');
order('chapter13-mission3','Bridge two centuries','Place the Cádiz Constitution among the events you have studied.',
    ['1762 · British occupation begins in Manila','1782 · Tobacco monopoly established','1801 · Nineteenth century begins','1812 · Cádiz Constitution'],
    'The year 1812 belongs to the nineteenth century.');
order('chapter13-mission4','Trace a complaint to its cause','Build a possible chain from a production rule to a public request.',
    ['Officials require a particular crop','A household has less land for food','The household raises a concern','Neighbours submit a joint request'],
    'This is one possible explanation. A real complaint needs supporting records.');
pair('chapter14-mission1','Restore the missing leader','Match each part of the Ilocos account to the correct label.',
    [['Earlier leadership','Diego Silang'],['Continued the uprising','Gabriela Silang'],['Region of the uprising','Ilocos']],
    'Stopping the story with Diego would leave out Gabriela’s leadership.');
find('chapter14-mission2','Test a claim about reach','Which TWO records could help check whether people from several regions participated?',
    [['A dated list of participants and their home towns',true],['A modern map with no participation data',false],['Local accounts describing who joined',true],['A slogan saying everyone joined',false]],
    'Compare regional accounts before making a claim about participation.');
sort('chapter14-mission3','Check whose voice is missing','A visitor describes meeting an Indigenous community. Sort these statements.',
    [['A meeting is described.','In the account'],['Everyone accepted outside authority.','Not established'],['We know every woman’s opinion.','Not established'],['The visitor gives one perspective.','In the account']],
    'Look for accounts of people’s own actions and voices before describing their choices.');
pair('chapter14-mission4','Weave layers of belonging','Match each example of belonging with its scale.',
    [['Helping neighbours on one street','Local community'],['Sharing a tradition across an area','Region'],['Working for a goal across the Philippines','Nation']],
    'A person can belong to a local community, a region and a nation at once.');
sort('chapter14-mission5','Separate an event from its memory','Sort these sources by when they were made.',
    [['A letter written during an uprising','At the time'],['A marker installed a century later','Later remembrance'],['A report sent that same day','At the time'],['A modern commemorative speech','Later remembrance']],
    'Later memories can shape identity, but they are different from records made during an event.');
budget('chapter15-mission1','Plan a family study fund','Practice budget: a family has 12 tokens. Keep 8 for daily needs and put the rest toward school travel.',
    ['Daily needs',12,8,'Study fund'],'Families with different resources did not have equal opportunities to travel and study.');
order('chapter15-mission2','Publish a regional newspaper','Run an imagined issue inspired by El Ilocano. Follow it from the first report to the reader.',
    ['Gather local reports','Edit the stories','Print the issue','Distribute copies to readers'],
    'A regional newspaper connected writing, production and public discussion.');
pair('chapter15-mission3','Assemble the parish reform file','Match the details in the account of Pedro Peláez.',
    [['Advocate','Pedro Peláez'],['People whose rights he defended','Filipino clergy'],['Issue','Fair treatment in parish assignments']],
    'The parish reform debate involved access to responsibilities and fair treatment.');
sort('chapter15-mission4','Edit a careful headline','An account says the priests were accused. Which wording respects that evidence?',
    [['Authorities made an accusation.','Careful wording'],['An accusation alone proves guilt.','Unsupported claim'],['Their involvement was alleged.','Careful wording'],['All accounts agree on guilt.','Unsupported claim']],
    'When reading about Cavite and GOMBURZA, distinguish an accusation from proof.');
pair('chapter15-mission5','Staff the reform newspaper','Match each contributor to a role in La Solidaridad.',
    [['First editor','Graciano López Jaena'],['Later editor','Marcelo H. del Pilar'],['Wrote The Philippines a Century Hence','José Rizal']],
    'Editors and contributors worked in different ways to bring reform ideas to readers.');

// No progress writes. These short investigations are replayable alongside the lesson.
function shuffled(items) {
    const result = items.slice();
    for (let i=result.length-1;i>0;i--) {
        const j = Math.floor(Math.random()*(i+1));
        [result[i],result[j]] = [result[j],result[i]];
    }
    if (result.length>1 && result.every((value,index)=>value===items[index])) result.push(result.shift());
    return result;
}
function node(tag, cls, text) {
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    if (text) el.textContent=text;
    return el;
}
const tools = {
    match:['Match the labels','amphora','gallery'], sort:['Sort the clues','scale','gallery'],
    route:['Put in order','compass','expedition'], evidence:['Find the evidence','search','starlit'],
    diagram:['Trace the route','compass','passage'], balance:['Balance the supplies','scale','boatbuilding'],
    sea:['Try a model','compass','river'], house:['Try a model','house','sunrise']
};
function create(missionId,sceneNumber) {
    const game=activities.get(missionId);
    if (!game || sceneNumber!==3) return null;
    const {kind,title,prompt,items,takeaway}=game;
    const [label,icon,art]=tools[kind];
    const root=node('section','field-task');
    root.dataset.kind=kind;
    root.setAttribute('aria-labelledby','field-task-title');
    const head=node('header','field-heading');
    root.style.setProperty('--field-art',"url('../assets/atlas/reward-covers/banner-"+art+".jpg')");
    const tag=node('span','field-tag',label);
    tag.prepend(node('span','interface-icon interface-icon--'+icon));
    const heading=node('h3','',title);
    heading.id='field-task-title';
    const optional=node('span','field-optional','Optional');
    const ribbon=node('div','field-ribbon');
    ribbon.append(tag,optional);
    head.append(ribbon,heading);
    const body=node('div','field-body');
    const instruction=node('p','field-prompt',prompt);
    const board=node('div','field-board');
    const note=node('p','field-note');
    note.setAttribute('role','status');
    note.setAttribute('aria-atomic','true');
    const footer=node('div','field-actions');
    const count=node('span','field-count');
    const reset=button('Start over',()=>{start();focusFirst();},'field-reset');

    const meter=node('div','field-meter');
    const fill=node('span','field-fill');
    meter.setAttribute('aria-hidden','true');
    meter.append(fill);
    const status=node('div','field-status');
    status.append(count,meter);
    const log=node('ol','field-log');
    footer.append(status,reset);
    body.append(instruction,footer,board,note,log);
    root.append(head,body);
    let finished=false;
    function button(text,run,cls='field-option') {
        const b=node('button',cls,text);
        b.type='button';
        b.addEventListener('click',()=>{
            if (b.disabled || (cls!=='field-reset' && (finished || !board.contains(b)))) return;
            if (cls!=='field-reset') reset.disabled=false;
            run(b);
        });
        return b;
    }
    function focusFirst() {
        const first=board.querySelector('button:not(:disabled),input:not(:disabled)') || reset;
        first.focus({preventScroll:true});
        first.scrollIntoView?.({block:'nearest',behavior:'instant'});
    }
    function say(text,state='') {
        note.dataset.state=state;
        note.textContent=text;
    }
    function progress(n,total) {
        count.textContent=n+' of '+total+(kind==='house'?' open':kind==='evidence'?' selected':' done');
        meter.hidden=false;
        fill.style.width=(100*n/total)+'%';
    }
    function win() {
        if (finished) return;
        finished=true;
        root.dataset.complete='true';
        count.textContent='✓ Activity complete';
        meter.hidden=false;
        fill.style.width='100%';
        reset.disabled=false;
        reset.textContent='Play again';
        for (const control of board.querySelectorAll('button,input')) control.disabled=true;
        say(takeaway,'win');
        note.tabIndex=-1;
        note.focus({preventScroll:true});
        note.scrollIntoView?.({block:'nearest',behavior:'instant'});
        window.LakbayLessonAudio?.play?.('success');
    }
    function start() {
        log.replaceChildren();
        board.replaceChildren();
        finished=false;
        root.dataset.complete='false';
        reset.disabled=true;
        reset.textContent='Start over';
        count.textContent='';
        meter.hidden=true;
        fill.style.width='0%';
        say('');
        if (kind==='sea') return sea();
        if (kind==='house') return house();
        if (kind==='balance') return balance();
        if (kind==='diagram') return diagram();
        if (kind==='evidence') return evidence();
        if (kind==='route') return route();
        classify();
    }
    function classify() {
        const queue=shuffled(items);
        const labels=shuffled([...new Set(items.map(row=>row[1]))]);
        const target=node('p','field-target');
        const answers=node('div','field-options');
        let round=0;
        board.append(target,answers);
        function draw() {
            progress(round,items.length);
            target.textContent=queue[round][0];
            answers.replaceChildren();
            for (const option of labels) answers.append(button(option,b=>{
                if (option!==queue[round][1]) {
                    b.dataset.retry='true';
                    say('Try another label for “'+target.textContent+'”.','retry');
                    return;
                }
                log.append(node('li','',target.textContent+' → '+option));
                if (kind==='match') labels.splice(labels.indexOf(option),1);
                round++;
                if (round===items.length) { target.remove();answers.remove();win();return; }
                draw();
                say('Good match!','good');
                focusFirst();
            }));
        }
        draw();
    }
    function route() {
        let step=0;
        const options=node('div','field-options');
        board.append(options);
        progress(0,items.length);
        say('Choose the first step.');
        for (const entry of shuffled(items)) options.append(button(entry,b=>{
            if (entry!==items[step]) {
                say('Something comes before that. Look for the step that makes it possible.','retry');
                return;
            }
            b.remove();
            log.append(node('li','',entry));
            progress(++step,items.length);
            if (step===items.length) {win();return;}
            say('What comes next?','good');
            focusFirst();
        }));
    }
    function evidence() {
        const options=node('div','field-options');
        const selected=new Set();
        const total=items.filter(row=>row[1]).length;
        const check=button('Check my clues',()=>{
            if (selected.size===total && [...selected].every(row=>row[1])) {win();return;}
            say('One or more clues do not support the claim. Tap a selected clue to replace it.','retry');
        },'field-check');
        function update() {
            check.disabled=selected.size!==total;
            progress(selected.size,total);
        }
        for (const row of shuffled(items)) {
            const pick=button(row[0],b=>{
                if (selected.has(row)) selected.delete(row);
                else if (selected.size<total) selected.add(row);
                else {say('Tap a selected clue first to make room.','retry');return;}
                b.setAttribute('aria-pressed',String(selected.has(row)));
                say('');
                update();
            });
            pick.setAttribute('aria-pressed','false');
            options.append(pick);
        }
        update();
        board.append(options,check);
    }
    function diagram() {
        const map=node('div','field-diagram');
        const stepText=node('p','field-target');
        const line=node('div','field-path');
        map.append(line);
        let step=0;
        function update() {
            progress(step,items.length);
            stepText.textContent=(step?'Next stop: ':'Start at ')+items[step][0];
        }
        update();
        for (const [name,x,y] of items) {
            const pin=button(name,b=>{
                if (name!==items[step][0]) {say('Look for '+items[step][0]+' first.','retry');return;}
                b.dataset.found='true';b.disabled=true;
                if (step) {
                    const [,a,c]=items[step-1];
                    const link=node('span','field-link');
                    link.style.clipPath='polygon('+a+'% '+(c-1)+'%,'+x+'% '+(y-1)+'%,'+x+'% '+(y+1)+'%,'+a+'% '+(c+1)+'%)';
                    line.append(link);
                }
                step++;
                if (step===items.length) {stepText.textContent='Route traced!';win();return;}
                update();say('You found it!','good');focusFirst();
            },'field-pin');
            pin.style.left=x+'%';pin.style.top=y+'%';
            map.append(pin);
        }
        board.append(stepText,map,node('small','field-caption','Practice diagram · Not to scale'));
        map.setAttribute('aria-label','Practice diagram');
    }
    function balance() {
        const [left,total,goal,right]=items;
        const tokens=node('div','field-tokens');
        const output=node('p','field-target');
        const controls=node('div','field-controls');
        let moved=0;
        const less=button('− Return one',()=>{moved--;draw();});
        const more=button('+ Move one',()=>{moved++;draw();});
        const check=button('Check my plan',()=>{
            if (total-moved===goal) win();
            else say(total-moved>goal?'Move a little more. Check the amount to keep.':'Return some to the first group. Check your numbers.','retry');
        },'field-check');
        controls.append(less,more);
        board.append(output,tokens,controls,check);
        tokens.setAttribute('aria-hidden','true');
        function draw() {
            say('');
            output.textContent=left+': '+(total-moved)+' · '+right+': '+moved;
            tokens.replaceChildren();
            for(let i=0;i<total;i++) tokens.append(node('span',i<total-moved?'kept':'moved'));
            less.disabled=!moved;more.disabled=moved===total;
            count.textContent=total+' in all';
        }
        output.setAttribute('aria-live','polite');
        draw();
    }
    function sea() {
        const model=node('div','field-sea');
        const level=node('input');
        level.type='range';level.min='0';level.max='5';level.value='5';
        level.setAttribute('aria-label','Water level');
        const water=node('div','field-water');
        const captions=node('div','field-controls');
        captions.append(...items.map(text=>node('span','',text)));
        model.append(water);
        board.append(model,captions,level);
        const check=button('Check the shoreline',()=>{
            if (+level.value<=2) win();
            else say('Lower the water until the flat shelf is above it.','retry');
        },'field-check');
        board.append(check);
        function draw() {
            const value=+level.value;
            water.style.height=(22+value*13)+'%';
            count.textContent='Water level '+value;
            say(value<=2?'The shelf is dry. The channel still holds water.':'Water covers the shelf. Slide left to lower it.');
        }
        level.addEventListener('input',()=>{
            if (finished || !board.contains(level)) return;
            reset.disabled=false;
            draw();
        });
        draw();
    }
    function house() {
        const room=node('div','field-room');
        const air=node('span','field-air','→ → →');
        let open=0;
        for(const name of items) {
            const shutter=button(name,b=>{
                const active=b.getAttribute('aria-pressed')==='true';
                b.setAttribute('aria-pressed',String(!active));
                open+=active?-1:1;
                progress(open,2);
                if (open===2) win();
                else say(open?'One side is open. Where can the air leave?':'Try opening a window.');
            },'field-window');
            shutter.setAttribute('aria-pressed','false');
            room.append(shutter);
        }
        room.firstChild.after(air);
        board.append(room);
        progress(0,2);
        say('Tap each shutter to open it.');
    }
    start();
    return root;
}
window.LakbayFieldTasks = Object.freeze({create});
})();
