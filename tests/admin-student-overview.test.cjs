const test=require('node:test');
const assert=require('node:assert/strict');
const {studentOverviewHandler}=require('../functions/admin-student-overview');
function fixture(){
    const rows={'users/a':{role:'admin',status:'active'},'users/s':{role:'student',studentId:'LP-1',avatarId:'hat'}};
    const db={collection:name=>({
        doc:id=>({get:async()=>({data:()=>rows[name+'/'+id]})}),
        where:(field,op,value)=>({select:(...keys)=>({get:async()=>({
            docs:Object.entries(rows).filter(([path,row])=>path.startsWith(name+'/')&&row[field]===value)
              .map(([path,row])=>({id:path.split('/')[1],data:()=>Object.fromEntries(keys.map(k=>[k,row[k]]))}))
        })})})
    })};
    const handler=studentOverviewHandler({db,HttpsError:Error});
    return {rows,load:(actor='a',uid='s')=>handler({auth:{uid:actor},data:{uid}})};
}
test('only active admins can view student records',async()=>{
    const {rows,load}=fixture();
    await assert.rejects(load('s'));await assert.rejects(load('a','a'));
    rows['users/a'].status='inactive';await assert.rejects(load());
});
test('pending request, selected avatar, recovery status and privacy',async()=>{
    const {rows,load}=fixture();
    rows['classJoinRequests/s']={userId:'s',status:'pending',classId:'c'};
    rows['classes/c']={status:'active',teacherName:'Teacher',name:'Class'};
    rows['avatars/hat']={kind:'emoji',icon:'🎓',status:'active'};
    rows['studentNameRequests/s']={status:'pending',reason:'private'};
    rows['studentAccessAccounts/LP-1']={uid:'s',recoveryQuestion:'private',guardianEmail:'private',hash:'private'};
    const summary=await load();
    assert.equal(summary.classroom.status,'Join request pending');
    assert.equal(summary.avatar.icon,'🎓');
    assert.equal(summary.support.namePending,true);
    assert.equal(summary.support.recovery,'Recovery question set');
    assert.ok(!JSON.stringify(summary).includes('private'));
    assert.equal(summary.learning.total,0);
});
test('uses active enrollment, distinct active missions and latest saved chapter',async()=>{
    const {rows,load}=fixture();
    rows['classMembers/s_c']={userId:'s',status:'active',classId:'c',joinedAt:{toMillis:()=>9}};
    rows['classes/c']={status:'active',teacherName:'Teacher',name:'Class'};
    rows['missions/m']={status:'active'};rows['missions/n']={status:'active'};
    for(const [i,id] of ['m','m','removed'].entries())rows['studentProgress/'+i]={userId:'s',completed:true,missionId:id};
    rows['studentQuizAttempts/q']={userId:'s',chapterId:'one',completedAt:{toMillis:()=>50},answers:'private'};
    rows['chapters/one']={title:'First',eraId:'era'};rows['eras/era']={title:'Early'};
    const result=await load();
    assert.equal(result.classroom.joined,9);
    assert.deepEqual(result.learning,{completed:1,total:2,chapter:'First',era:'Early',at:50});
});
test('one failed section leaves other details available',async()=>{
    const {rows,load}=fixture();
    Object.defineProperty(rows,'studentNameRequests/s',{get(){throw Error('unavailable')}});
    const result=await load();
    assert.equal(result.support,null);assert.equal(result.classroom.status,'Not enrolled');
    assert.equal(result.learning.completed,0);
});
