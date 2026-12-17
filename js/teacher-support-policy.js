// Follow-up timing is a discussion aid, not evidence that a note caused learning gains.
export function followupQuizEvidence(note,attempts,now=Date.now()) {
    const anchor=note.statusAt?.toMillis?.();
    if(!Number.isFinite(anchor)||anchor<=0||anchor>now)return {available:false,attempts:[],latest:null,uncertain:true};
    const relevant=attempts.filter(item=>item.missionId===note.missionId);
    const dated=relevant.filter(item=>{const time=item.completedAt?.toMillis?.();return Number.isFinite(time)&&time>anchor&&time<=now;}).sort((a,b)=>b.completedAt.toMillis()-a.completedAt.toMillis());
    const uncertain=relevant.some(item=>{const time=item.completedAt?.toMillis?.();return !Number.isFinite(time)||time<=0||time>now;});
    const tied=dated.length>1&&dated[0].completedAt.toMillis()===dated[1].completedAt.toMillis();
    return {available:true,attempts:dated,latest:tied||uncertain?null:dated[0]||null,uncertain:tied||uncertain};
}
// Labels describe saved quiz evidence, never ability or attendance.
export function quizReviewTopics(attempt){
    return [...new Set((Array.isArray(attempt?.topicsForReview)?attempt.topicsForReview:[])
        .filter(topic=>typeof topic==='string').map(topic=>topic.trim()).filter(Boolean))];
}

export function quizSupportSignals(records,now=Date.now()){
 const time=row=>row.completedAt?.toMillis?.(),attempts=[...records].sort((a,b)=>(time(b)||0)-(time(a)||0)),latest=new Map(),ambiguous=new Set();
 for(const attempt of attempts){
  if(!attempt.missionId)continue;
  const at=time(attempt);
  if(!Number.isFinite(at)||at<=0||at>now){ambiguous.add(attempt.missionId);continue;}
  if(!latest.has(attempt.missionId))latest.set(attempt.missionId,attempt);
  else if(time(latest.get(attempt.missionId))===at)ambiguous.add(attempt.missionId);
 }
 const review=[...latest.values()].filter(a=>!ambiguous.has(a.missionId)&&(a.passed===false||quizReviewTopics(a).length>0));
 const latestAt=Math.max(0,...[...latest.values()].map(time));
 return {attempts,ambiguous,review,latestAt};
}
export function quizEvidenceByMission(missions, records, now=Date.now()){
    const chapters=new Map(missions.map(mission=>[mission.id,mission.chapterId]));
    return quizSupportSignals(records.filter(record=>chapters.has(record.missionId)&&chapters.get(record.missionId)===record.chapterId),now);
}

export function mostRecentDatedEvidence(records, timestamp, now=Date.now()){
    let latest=null, latestAt=0, tied=false;
    for(const record of records){
        const at=timestamp(record)?.toMillis?.();
        if(!Number.isFinite(at)||at<=0||at>now||at<latestAt)continue;
        if(at===latestAt){tied=true;continue;}
        latest=record;
        latestAt=at;
        tied=false;
    }
    return {record:tied?null:latest,tied};
}
export function quizSupportLabel(signals){
 if(!signals)return {state:'unavailable',label:'Results unavailable',reason:'Saved quiz results could not be loaded.',next:'Refresh results before deciding whether support is needed.'};
 if(!signals.attempts.length)return {state:'no-evidence',label:'No quiz evidence yet',reason:'No saved quiz attempts were found. This does not establish inactivity or difficulty.',next:'Help the student start an available lesson and return after practice.'};
 if(signals.review.length)return {state:'review',label:'Review suggested',reason:'A latest dated quiz result records an unsuccessful attempt or a topic to revisit.'+(signals.ambiguous.size?' Other mission results have uncertain dates.':''),next:'Check the dated topic evidence and ask the student to explain a supporting clue.'};
 if(signals.ambiguous.size)return {state:'uncertain',label:'Evidence needs checking',reason:'Some quiz dates are missing, tied or ahead of the current time; a definite latest result cannot be selected.',next:'Check saved attempt dates before judging progress.'};
 return {state:'no-signal',label:'No current quiz review signal',reason:'The latest dated quiz results do not flag a topic. This does not establish mastery or recent attendance.',next:'Ask for an explanation or a new example to check understanding.'};
}

// A private prompt to check in, never a score or a permanent student label.
export function studentCheckIn(missions,attempts,feedback,now=Date.now()){
    const catalog=new Map(missions.map(m=>[m.id,m]));
    const signals=quizEvidenceByMission(missions,attempts,now);
    const requests=feedback.filter(row=>row.understanding==='needs-help'&&row.responseRevision===row.revision
        &&Number.isInteger(row.revision)&&row.revision>0&&catalog.has(row.missionId)
        &&catalog.get(row.missionId).chapterId===row.chapterId);
    const recent=signals.attempts.filter(a=>a.completedAt?.toMillis?.()>=now-14*86400000);
    const candidates=requests.map(row=>({missionId:row.missionId,priority:0,reason:'Asked for help',at:row.understandingAt?.toMillis?.()||0}));
    for(const latest of signals.review){
        if(latest.passed!==false||!recent.includes(latest))continue;
        const same=recent.filter(a=>a.missionId===latest.missionId);
        const repeated=same[1]?.passed===false&&same[1].completedAt.toMillis()!==same[2]?.completedAt?.toMillis?.();
        candidates.push({missionId:latest.missionId,priority:repeated?1:2,
            reason:repeated?'Last two tries below goal':'Last try below goal',at:latest.completedAt.toMillis()});
    }
    candidates.sort((a,b)=>a.priority-b.priority||b.at-a.at);
    const first=candidates[0];
    if(!first)return null;
    return {...first,title:catalog.get(first.missionId).title||first.missionId,
        additional:new Set(candidates.map(c=>c.missionId)).size-1};
}
