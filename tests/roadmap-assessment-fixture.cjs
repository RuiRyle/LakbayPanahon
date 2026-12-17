const {createAssessmentService}=require('../functions/student-assessment');
const {randomUUID}=require('node:crypto');
const assert=require('node:assert/strict');
function fixture(){
    const rows=new Map(require('../data/roadmap-chapter34-migration.json').writes.map(w=>[w.path,structuredClone(w.fields)]));
    rows.set('users/a',{role:'student',status:'active',xp:0,level:1});
    rows.set('learningSettings/progression',{version:1,xpPerLevel:100});
    rows.set('learningSettings/securedAssessment',{enabled:true,protocolVersion:1,attemptTtlSeconds:7200,perMinuteAttempts:100,perStudentDailyAttempts:200});
    rows.set('eras/early-philippine-communities',{status:'active',requiredChapterIds:[]});
    rows.set('dailyChallenges/d1',{status:'active',order:1,question:'Daily',optionA:'A',optionB:'B',optionC:'C',optionD:'D',correctAnswer:'D',xpReward:10});
    const queries=[];
    const service=createAssessmentService({run:async fn=>{
        const writes=[];
        const result=await fn({
            get:async key=>structuredClone(rows.get(key)??null),
            list:async(collection,key,value,filters=[])=>{
                queries.push(collection);
                return [...rows].filter(([path,row])=>path.startsWith(collection+'/')&&row[key]===value&&
                    filters.every(([k,v])=>row[k]===v)).map(([path,row])=>({...structuredClone(row),id:path.split('/')[1]}));
            },
            stamp:()=>({seconds:100,nanoseconds:0}),
            create:(key,value)=>writes.push(()=>{assert.ok(!rows.has(key));rows.set(key,structuredClone(value));}),
            set:(key,value)=>writes.push(()=>rows.set(key,structuredClone(value))),
            update:(key,value)=>writes.push(()=>rows.set(key,{...rows.get(key),...structuredClone(value)}))
        });
        for(const write of writes)write();
        return result;
    }},{random:()=>.25,clock:()=>Date.parse('2026-11-07T03:00:00Z')});
    const start=input=>service.start('a',{...input,requestId:randomUUID()});
    const submit=s=>service.submit('a',{attemptId:s.attemptId,revision:s.revision});
    async function finish(state,missFirst=false){
        const chapter=state.kind==='chapter';
        for(let i=0;i<state.questions.length;i++){
            const {id}=state.questions[i];
            const q=rows.get('questions/'+id)||rows.get('chapterChallengeQuestions/'+id);
            let answer=q.gameType==='matching'?{gameType:'matching',matches:Object.fromEntries(q.matchingPairs.map(p=>[p.left,p.right]))}:q.correctAnswer;
            if(missFirst&&i===0)answer=answer==='A'?'B':'A';
            state=await service.advance('a',{attemptId:state.attemptId,revision:state.revision,requestId:randomUUID(),
                action:chapter?'chapterLock':'lockAnswer',questionId:id,answer});
        }
        return {state,result:await submit(state)};
    }
    return {rows,queries,start,finish,submit};
}
module.exports={fixture};
