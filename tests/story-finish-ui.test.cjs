const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../js/story.js'),'utf8');
const load=source.slice(source.indexOf('async function loadLessonQuizInfo'),source.indexOf('document.getElementById("retryLessonQuizInfo")?.addEventListener'));
class Element {
    children=[];dataset={};textContent='';
    get childElementCount(){return this.children.length}
    setAttribute(name,value){this[name]=value}
    append(...nodes){this.children.push(...nodes)}
    replaceChildren(){this.children=[]}
    querySelector(key){return this[key]??=new Element()}
    focus(){}
}
function fixture(){
    const elements={};
    const el=id=>elements[id]??=new Element();
    const ctx={document:{getElementById:el,createElement:()=>new Element(),body:new Element()},
        window:{},auth:{currentUser:{uid:'student'}},storyCompleteSection:el('complete'),quizButton:el('start'),
        reviewTopic:null,quizInfoRequest:0,storySessionGeneration:1,scenes:[],missionId:'lesson',chapterId:'chapter',
        loadedStoryMission:{lessonRecap:'One idea'},db:{},query(){},collection(){},where(){},
        getDocs:async()=>({docs:[{data:()=>({status:'active',questionCount:5,passingScore:60})}]}),
        requireMissionPolicy(){},minimumMissionCorrect:()=>3,reviewSavePending:null,recordLessonReview:async()=>true};
    vm.runInNewContext(load,ctx);
    return {ctx,el};
}
test('quiz shows the configured target and only displays available XP',async()=>{
    const {ctx,el}=fixture();
    for(const xpReward of [undefined,35]){
        ctx.loadedStoryMission.xpReward=xpReward;
        await ctx.loadLessonQuizInfo();
        const stats=el('lessonQuizBriefing').children[1].children;
        assert.equal(stats.length,xpReward?3:2);
        assert.equal(stats[1].children[1].textContent,'3 of 5 correct');
        assert.equal(el('start').disabled,false);
    }
});
test('retry preserves the open recap and restores the quiz action',async()=>{
    const {ctx,el}=fixture();
    const getDocs=ctx.getDocs;
    ctx.getDocs=async()=>{throw Error('offline')};
    await ctx.loadLessonQuizInfo();
    assert.equal(el('start').hidden,true);
    assert.equal(el('retryLessonQuizInfo').hidden,false);
    const notes=el('lessonRecap').children[0];
    notes.open=true;
    ctx.getDocs=getDocs;
    await ctx.loadLessonQuizInfo(true);
    assert.equal(el('lessonRecap').children[0],notes);
    assert.equal(el('start').hidden,false);
    assert.equal(el('retryLessonQuizInfo').hidden,true);
});
test('topic review leads to practice with no quiz briefing',async()=>{
    const {ctx,el}=fixture();
    ctx.reviewTopic='geography';
    await ctx.loadLessonQuizInfo();
    assert.equal(el('start').textContent,'Start Topic Practice');
    assert.equal(el('lessonQuizBriefing').hidden,true);
    assert.equal(el('complete').dataset.mode,'review');
});
test('late responses do not enable a quiz after leaving completion',async()=>{
    const {ctx,el}=fixture();
    const response=ctx.loadLessonQuizInfo();
    ctx.quizInfoRequest++;
    await response;
    assert.equal(el('start').disabled,true);
});

test('field notes show only available sections and deduplicate glossary entries',async()=>{
    const {ctx,el}=fixture();
    ctx.loadedStoryMission={};
    await ctx.loadLessonQuizInfo();
    assert.equal(el('lessonRecap').children.length,0);
    ctx.loadedStoryMission={lessonRecap:'An idea',learningObjectives:['One goal']};
    ctx.scenes=Array(2).fill({keyTerm:'Island',keyTermDefinition:'Land surrounded by water'});
    await ctx.loadLessonQuizInfo();
    const notes=el('lessonRecap').children;
    assert.deepEqual(notes.map(row=>row.className),['lesson-recap-ideas','lesson-recap-glossary','lesson-recap-goals']);
    assert.equal(notes[1].children[1].children.length,1);
    assert.equal(notes[2].children[1].children[0].textContent,'One goal');
});
