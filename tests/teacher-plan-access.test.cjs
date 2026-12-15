const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../js/teacher-workspace.js'),'utf8');
function fixture(){
    const user={uid:'teacher'};
    const ctx=vm.createContext({
        epoch:1, auth:{currentUser:user}, teacherPlan:null, planLink:{hidden:true},
        routeName:'students', workspaceReady:true, selected:null,
        stopTeacherPlanWatch:null, planRequestInProgress:false,
        renderDashboardPlanNotice(){}, schedulePlanNotice(){},
        renderAllClassRoster(){ctx.renders++;}, renders:0,
        client:{
            loadTeacherPlan:async()=>{throw Error('offline');},
            watchTeacherPlan(fn){ctx.notify=fn;return ()=>{ctx.stopped=true;};}
        }
    });
    for(const [start,end] of [
        ['function hasPremiumTools(', 'const joinRequestsLink'],
        ['function syncPlanControls(', 'function schedulePlanNotice('],
        ['async function initializeTeacherPlan(', 'onAuthStateChanged(auth, async user']
    ]){
        const begin=source.indexOf(start), finish=source.indexOf(end,begin);
        assert(begin>=0&&finish>begin);
        vm.runInContext(source.slice(begin,finish).replaceAll("import('./teacher-plan-client.js')","Promise.resolve(client)"),ctx);
    }
    return ctx;
}
test('failed reads keep My Plan reachable and deny premium actions until retry succeeds',async()=>{
    const c=fixture(),user=c.auth.currentUser;
    await c.initializeTeacherPlan(user,1);
    assert.equal(c.planLink.hidden,false);
    assert.equal(c.hasPremiumTools(),false);
    c.client.loadTeacherPlan=async()=>({enabled:true,premium:true,expiresAt:Date.now()+60000});
    await c.initializeTeacherPlan(user,1);
    assert.equal(c.hasPremiumTools(),true);
    c.notify({enabled:true,premium:false});
    assert.equal(c.renders,1);
    assert.equal(c.hasPremiumTools(),false);
    await c.checkReportAccess(true);
    c.client.loadTeacherPlan=async()=>({enabled:true,premium:false});
    await assert.rejects(c.checkReportAccess(true),/Open the class/);
    await assert.rejects(c.checkReportAccess(),/CSV/);
});
test('a late plan response or listener cannot grant access to another session',async()=>{
    const c=fixture(), user=c.auth.currentUser;
    c.client.loadTeacherPlan=async()=>({enabled:true,premium:false});
    await c.initializeTeacherPlan(user,1);
    const plus={enabled:true,premium:true,expiresAt:Date.now()+60000};
    c.client.loadTeacherPlan=async()=>plus;
    const pending=c.initializeTeacherPlan(user,1);
    c.auth.currentUser={uid:'other'};
    c.notify(plus);
    await pending;
    assert.equal(c.hasPremiumTools(),false);
    assert.equal(c.renders,0);
});
test('missing or malformed settings cannot grant legacy plan access',async()=>{
    const source=require('node:fs').readFileSync(require.resolve('../js/teacher-plan-client.js'),'utf8');
    let config;
    const c=vm.createContext({
        auth:{currentUser:{uid:'teacher'}},db:{},doc(){},sandboxAvailable:false,hostedTestAvailable:async()=>false,
        getDocFromServer:async()=>({data:()=>config})
    });
    vm.runInContext(source.slice(source.indexOf('async function readPlan('),source.indexOf('export const loadTeacherPlan')),c);
    for(config of [undefined,{}, {enabled:'false'}])await assert.rejects(c.readPlan(),/verify your plan/);
    config={enabled:true};
    const free=await c.readPlan();
    assert.equal(free.enabled,true);
    assert.equal(free.premium,false);
    assert.equal(free.classLimit,1);
});
