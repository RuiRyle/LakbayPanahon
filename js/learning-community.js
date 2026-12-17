const communityMilestones=[
 ['Welcome shelter',0],
 ['Story pavilion',.25],
 ['Clue workshop',.5],
 ['Exchange corner',.75],
 ['History archive',1]
];
export function learningCommunityState(groups,progress,userId){
 const available=groups.flatMap(era=>era.chapters.filter(c=>c.ready).flatMap(c=>c.missions.map(m=>({id:m.id,chapterId:c.id,title:m.title}))));
 const owned=progress.filter(row=>row.userId===userId&&row.completed===true),completed=available.filter(m=>owned.some(row=>row.missionId===m.id&&row.chapterId===m.chapterId));
 const total=available.length,count=completed.length;
 const stations=communityMilestones.map(([title,share])=>{
  const required=total?Math.max(1,Math.ceil(total*share)):null;
  return {title,required,unlocked:required!==null&&count>=required};
 });
 return {total,count,completed,stations};
}
export function renderLearningCommunity(host, state, journey, nextAction) {
    host.replaceChildren();
    const node = (tag, value, className) => {
        const element = document.createElement(tag);
        if (value) element.textContent = value;
        if (className) element.className = className;
        return element;
    };
    if (!state.total) {
        host.append(node('p', 'Your village will open when missions are available.'));
        return;
    }

    const unlocked = state.stations.filter(station => station.unlocked);
    const next = state.stations.find(station => !station.unlocked);
    const highlight = node('div', '', 'history-village-highlight');
    if (next) {
        const remaining = next.required - state.count;
        const label = node('p', '', 'history-village-label');
        const lock = node('span', '', 'interface-icon interface-icon--lock');
        lock.setAttribute('aria-hidden', 'true');
        label.append(lock, 'Next place to unlock');
        const canContinue = nextAction && (journey?.kind === 'mission' || journey?.kind === 'challenge');
        const action = node('a', canContinue ? nextAction.textContent : 'See my next step', 'history-village-action');
        action.href = canContinue ? nextAction.getAttribute('href') : '#nextStepTitle';
        highlight.append(label,
            node('h3', next.title),
            node('p', state.count===0 ? 'Finish your first mission to unlock this place.' :
                `Finish ${remaining} more ${remaining === 1 ? 'mission' : 'missions'} to unlock this place.`));
        if (journey?.mission?.title) {
            const mission = node('p', '', 'history-village-next-mission');
            mission.append(node('strong', 'Next mission: '), journey.mission.title);
            highlight.append(mission);
        } else if (journey?.kind === 'challenge') {
            highlight.append(node('p', 'Next step: Chapter challenge', 'history-village-next-mission'));
        }
        highlight.append(action);
    } else {
        highlight.append(node('h3', 'Village complete'), node('p', 'You unlocked every place in your village.'));
    }

    const figure = node('figure', '', 'history-village-map');
    const scene = node('div', '', 'community-scene');
    const blueprint = document.createElement('img');
    blueprint.src = '../assets/discovery/then-community.svg';
    blueprint.alt = '';
    blueprint.width = 520;
    blueprint.height = 320;
    blueprint.className = 'community-blueprint';
    const revealed = blueprint.cloneNode();
    revealed.className = 'community-revealed';
    const revealedPercent = unlocked.length / state.stations.length * 100;
    revealed.style.clipPath = `inset(0 ${100 - revealedPercent}% 0 0)`;
    scene.append(blueprint, revealed);
    const caption = node('figcaption', '', 'history-village-caption');
    caption.append(node('strong', `${unlocked.length} of ${state.stations.length} places unlocked`),
        node('small', 'Illustration of an imagined village'));
    figure.append(scene, caption);
    const overview = node('div', '', 'history-village-overview');
    overview.append(highlight, figure);
    host.append(overview);

    const places = node('section', '', 'history-village-places');
    const list = node('ol');
    list.setAttribute('role', 'list');
    for (const station of state.stations) {
        const item = node('li');
        item.dataset.state = station.unlocked ? 'unlocked' : station === next ? 'next' : 'locked';
        const latest = station.unlocked && station.required === unlocked[unlocked.length - 1].required;
        if (latest) item.dataset.latest = 'true';
        const status = latest ? 'Latest unlock' : station.unlocked ? 'Unlocked' : station === next ? 'Next unlock' : 'Locked';
        const target = station.required === 1 ? '1 finished mission' : `${station.required} finished missions`;
        item.append(node('strong', station.title), node('p', `${status} · ${target}`, 'history-village-milestone-status'));
        if (station.unlocked) {
            const mission = state.completed[station.required - 1];
            if (mission) {
                const link = node('a', 'Review: ' + (mission.title || 'completed mission'));
                link.href = 'story.html?' + new URLSearchParams({chapter: mission.chapterId, mission: mission.id});
                item.append(link);
            }
        }
        list.append(item);
    }
    places.append(node('h3', 'Village milestones'), list);
    host.append(places);
}
