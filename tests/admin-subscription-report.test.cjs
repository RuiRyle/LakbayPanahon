const test=require('node:test');
const assert=require('node:assert/strict');
const {teacherPlanHandler}=require('../functions/teacher-plan-callable');

function request(history,role='admin',status='active',report=true){
    const doc=data=>({data:()=>data,id:'teacher'});
    const snapshot={docs:[doc({provider:'xendit',state:'active',history})],size:1};
    const db={
        doc:()=>({get:async()=>doc({role,status})}),
        getAll:async()=>[doc({role:'teacher'})],
        collection:()=>({orderBy:()=>({limit:()=>({get:async()=>snapshot})})})
    };
    const handler=teacherPlanHandler({db,HttpsError:Error,sandboxEnabled:true});
    return handler({auth:{uid:'actor'},data:{action:'listSubscriptions',source:'test',report}});
}
test('subscription reporting requires an active administrator',async()=>{
    await assert.rejects(request([],'teacher'));
    await assert.rejects(request([],'admin','inactive'));
});
test('a successful renewal adds another ₱199 exactly once',async()=>{
    const first={source:'xendit',status:'paid',kind:'initial',cycleKey:'plan:1',amount:19900,at:100};
    const renewal={...first,kind:'renewal',cycleKey:'plan:2',at:200};
    const {rows:[row]}=await request([first,renewal,renewal]);
    assert.deepEqual(row.totals,{amount:39800,paid:2,failed:0});
    assert.equal(row.payments.length,2);
});
test('report counts one success per Xendit cycle and preserves failed attempts',async()=>{
    const sample={source:'xendit',status:'paid',kind:'initial',cycleKey:'cycle',amount:19900,at:100,key:'attempt',privateField:'omit'};
    const {rows:[row]}=await request([sample,{...sample,at:99},{...sample,status:'failed',at:90},
        {...sample,source:'demo',cycleKey:'demo'},{...sample,cycleKey:'other',amount:-1}]);
    assert.deepEqual(row.totals,{amount:19900,paid:1,failed:1});
    assert.deepEqual(row.payments.map(p=>p.at),[100,90]);
    assert.equal(row.payments[0].reference,'attempt');
    assert.equal('privateField' in row.payments[0],false);
    const legacy=await request([sample],'admin','active',false);
    assert.equal('payments' in legacy.rows[0],false);
});
