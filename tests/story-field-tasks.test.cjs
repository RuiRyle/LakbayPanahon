const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {catalog}=require('../functions/audit-student-handoff.cjs');
const {missions,storyScenes}=catalog().snapshot.collections;
const read=file=>fs.readFileSync(require.resolve('../'+file),'utf8');

// A minimal event model exercises the actual controls without Firebase or a browser.
class Element {
    constructor(tag) {
        this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.style={setProperty(){}};
    }
    setAttribute(name,value){this.attrs[name]=value}
    getAttribute(name){return this.attrs[name]}
    append(...items){for(const el of items){this.children.push(el);el.parent=this}}
    prepend(el){this.children.unshift(el);el.parent=this}
    get firstChild(){return this.children[0]}
    after(el){this.parent.children.splice(this.parent.children.indexOf(this)+1,0,el);el.parent=this.parent}
    replaceChildren(){this.children=[]}
    remove(){this.parent.children.splice(this.parent.children.indexOf(this),1)}
    all(){return [this,...this.children.flatMap(el=>el.all())]}
    contains(el){return this.all().includes(el)}
    querySelectorAll(){return this.all().filter(el=>['button','input'].includes(el.tag))}
    querySelector(selector){if(selector==='#field-task-title')return this.all().find(el=>el.id==='field-task-title');return this.querySelectorAll().find(el=>!el.disabled)}
    addEventListener(name,callback){this[name]=callback}
    focus(){}
    tap(){assert(!this.disabled,'tried disabled control: '+this.textContent);this.click()}
}
const env={window:{},document:{createElement:tag=>new Element(tag)}};
vm.runInNewContext(read('js/story-field-tasks.js').replace('Object.freeze({create})','{create,activities}'),env);
const {activities,create}=env.window.LakbayFieldTasks;
test('all missions have a scene 3 activity and the original map stays in place',()=>{
    assert.equal(missions.length,66);
    assert.equal(activities.size,missions.length-1);
    assert.equal(new Set([...activities.values()].map(x=>x.title)).size,activities.size);
    for(const mission of missions){
        const scenes=storyScenes.filter(s=>s.missionId===mission.id&&s.status==='active');
        assert.equal(scenes.filter(s=>s.order===3).length,1);
        for(const scene of scenes){
            const existing=scene.id==='prologue-mission1-scene3';
            assert.equal(Boolean(create(mission.id,scene.order)),scene.order===3&&!existing,scene.id);
        }
    }
    assert.match(read('js/mission-quest.js'),/renderMapEvidence/);
    assert.match(read('js/story.js'),/missionId, sceneNumber: Number\(scene.order\)/);
    assert.match(read('pages/story.html'),/story-field-tasks\.js[\s\S]*mission-quest\.js/);
    assert.equal(create('unknown',3),null);
});
for(const [id,game] of activities){
    test(id+' · '+game.title,()=>{
        const root=create(id,3);
        const controls=cls=>root.all().filter(el=>el.className===cls);
        const get=cls=>{const el=controls(cls)[0];assert(el,cls);return el};
        assert.equal(get('field-reset').disabled,true);
        assert.equal(get('field-fill').style.width,'0%');
        assert.equal(get('field-optional').textContent,'Optional');
        const tap=label=>{
            const b=root.all().find(el=>el.tag==='button'&&el.textContent===label);
            assert(b,'missing button '+label);
            b.tap();
        };
        const retry=()=>{assert.equal(root.dataset.complete,'false');assert.equal(get('field-note').dataset.state,'retry')};
        const stale=get('field-board').querySelector();
        const trigger=()=>stale.tag==='input'?stale.input():stale.click();
        trigger();
        tap('Start over');
        trigger();
        assert.equal(get('field-reset').disabled,true);
        assert.equal(get('field-log').children.length,0);
        assert.equal(get('field-fill').style.width,'0%');
        const rows=game.items;
        switch(game.kind){
            case 'sort':case 'match':
                for(const [index] of rows.entries()){
                    const answer=rows.find(row=>row[0]===get('field-target').textContent)[1];
                    if(!index){controls('field-option').find(el=>el.textContent!==answer).tap();retry()}
                    tap(answer);
                }
                break;
            case 'route':
                tap(rows[1]);retry();rows.forEach(tap);break;
            case 'diagram':
                tap(rows[1][0]);retry();rows.forEach(row=>tap(row[0]));break;
            case 'evidence':
                for(const [label,good] of rows)if(!good)tap(label);
                get('field-check').tap();retry();
                for(const [label,good] of rows)if(!good)tap(label);
                for(const [label,good] of rows)if(good)tap(label);
                get('field-check').tap();break;
            case 'balance':
                get('field-check').tap();retry();
                for(let n=rows[1];n>rows[2];n--)tap('+ Move one');
                get('field-check').tap();break;
            case 'sea':{
                get('field-check').tap();retry();
                const slider=root.all().find(el=>el.tag==='input');
                slider.value='2';slider.input();get('field-check').tap();break;
            }
            case 'house':
                tap(rows[1]);tap(rows[1]);assert.equal(root.dataset.complete,'false');rows.forEach(tap);break;
            default: assert.fail(game.kind);
        }
        assert.equal(root.dataset.complete,'true');
        assert.equal(get('field-note').textContent,game.takeaway);
        assert.equal(get('field-fill').style.width,'100%');
        assert.equal(get('field-meter').hidden,false);
        assert(root.all().indexOf(get('field-board'))<root.all().indexOf(get('field-log')));
        tap('Play again');
        assert.equal(get('field-fill').style.width,'0%');
        assert.equal(get('field-log').children.length,0);
        assert.equal(get('field-reset').disabled,true);
        assert.equal(root.dataset.complete,'false');
        assert(get('field-board').querySelector());
    });
}

test('optional activity failures leave the lesson and its navigation label intact',()=>{
    const source=read('js/mission-quest.js');
    const mount=vm.runInNewContext('('+source.slice(source.indexOf('function mountOptionalTask'),source.indexOf('function prepareTeaching'))+')',env);
    const host=new Element('section');
    host.dataset.nextLabel='The key idea';
    const teaching={sceneNumber:3,missionId:'prologue-mission2'};
    const original=env.window.LakbayFieldTasks;
    try {
        for(const api of [undefined,{}, {create(){throw Error('unavailable')}}]){
            env.window.LakbayFieldTasks=api;
            assert.equal(mount(host,teaching),null);
            assert.equal(host.dataset.nextLabel,'The key idea');
            assert.equal(host.children.length,0);
        }
        env.window.LakbayFieldTasks=original;
        assert.equal(mount(host,{...teaching,sceneNumber:4}),null);
        assert(mount(host,teaching));
        assert.equal(host.children.length,1);
        assert.equal(host.dataset.nextLabel,activities.get(teaching.missionId).title);
    } finally {env.window.LakbayFieldTasks=original}
});
