const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const read=name=>require('node:fs').readFileSync(require.resolve('../js/'+name+'.js'),'utf8');
const story=read('story');
const quest=read('mission-quest');
function between(source,a,b) {
    const start=source.indexOf(a), end=source.indexOf(b,start+1);
    assert(start>=0 && end>start);
    return source.slice(start,end);
}
const env={
    clean:value=>String(value||'').trim(),
    getExploredItemsForScene:s=>s.found,
    isStoryDecisionComplete:s=>!s.pendingDecision,
    isSceneClueHuntComplete:s=>!s.pendingHunt,
    sceneHasQuickCheck:s=>s.quiz,
    completedQuickChecks:new Set()
};
vm.runInNewContext(between(story,'function getExploreItems(','function getClueHunt(')+
    between(story,'function isSceneExploreComplete(','function displayStoryClueHunt('),env);
test('old and malformed clue indexes cannot complete exploration',()=>{
    const scene={exploreItems:[{title:'A',discovery:'a'},{title:'B',discovery:'b'}]};
    for(const values of [null,{},'01',[0,0,5,-1,1.5,'1']]){
        scene.found=env.savedClueIndexes(scene,values);
        assert.equal(env.isSceneExploreComplete(scene),false);
    }
    scene.found=new Set([0,99]);
    assert.equal(env.isSceneExploreComplete(scene),false);
    scene.found=env.savedClueIndexes(scene,[1,0]);
    assert.equal(env.isSceneExploreComplete(scene),true);
});
test('resume stops at the first missing requirement, never at optional practice',()=>{
    const scenes=[{id:'a'},{id:'b'},{id:'c',optional:false},{}];
    for(const prop of ['quiz','pendingHunt','pendingDecision']){
        scenes[1][prop]=true;
        assert.equal(env.resumeSceneIndex(scenes,3),1);
        assert.equal(env.resumeSceneIndex(scenes,0),0);
        delete scenes[1][prop];
    }
    assert.equal(env.resumeSceneIndex(scenes,3),3);
});
test('double clicks and disabled controls cannot skip story pages',()=>{
    const calls=[];
    const control=()=>({addEventListener(type,fn){this.click=fn}});
    const context={next:control(),back:control(),activeId:'lessonUnderstanding',
        available:()=>['storyText','lessonUnderstanding','storyExplore'],move:id=>calls.push(id)};
    vm.runInNewContext(between(quest,"next.addEventListener('click',event=>","document.addEventListener('mission-quest-update'"),context);
    for(const button of [context.next,context.back]){
        button.click({detail:1});
        button.click({detail:2});
        button.disabled=true;
        button.click({detail:0});
    }
    assert.deepEqual(calls,['storyExplore','storyText']);
});
test('saved pages cannot jump over unfinished work or reopen a hidden section',()=>{
    const source=between(quest,'if (savedPage && ids.includes','savedPage = null;');
    const ids=['storyText','lessonUnderstanding','storyExplore','storyDecision','storyQuickCheck'];
    for(const [section,expected] of [['storyQuickCheck','storyExplore'],['lessonUnderstanding','lessonUnderstanding'],['storyDecision','storyText']]){
        const context={savedPage:{section},activeId:'storyText',ids,available:()=>ids.filter(id=>id!=='storyDecision'),state:{completed:{storyExplore:false}}};
        vm.runInNewContext(source,context);
        assert.equal(context.activeId,expected);
    }
});
