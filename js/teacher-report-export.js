export const learningEvidenceGuide = Object.freeze([
 {label:'Participation and rewards',meaning:'XP and levels recognize game participation and achievements. They do not measure understanding.',next:'Use learning records to decide what to discuss.'},
 {label:'Mission completion',meaning:'A saved completion records that the mission goal was reached. It is not a mastery percentage.',next:'Check the related quiz evidence and ask the student to explain an idea.'},
 {label:'Quiz practice',meaning:'A dated attempt shows saved performance on that attempt. Scores are browser-graded practice evidence; questions may differ.',next:'Review the flagged topic and the actual lesson before choosing support.'},
 {label:'Student explanation',meaning:'A shared explanation is available for teacher review. Submission alone does not establish that the reasoning is correct.',next:'Check the historical claim, supporting clue and connection between them.'},
 {label:'Teacher guidance',meaning:'A sent response records support provided. It does not establish that the student understood or improved.',next:'Check the student response and look for subsequent practice or explanation evidence.'},
 {label:'Retention and application',meaning:'Current completion and immediate retry results do not establish lasting learning or transfer to another example.',next:'Use a later check and a new example during learning evaluation. No retention score is inferred here.'}
]);
function reportTime(value){try{const ms=value?.toMillis?.();return Number.isFinite(ms)&&Number.isFinite(new Date(ms).getTime())?ms:null;}catch{return null;}}
export function classReportScope({classroom,members,activities}){
    const membership=members.map(member=>[member.userId,reportTime(member.joinedAt),member.joinedAt?.nanoseconds??null]).sort((a,b)=>a[0].localeCompare(b[0]));
    const assignments=activities.map(activity=>[
        activity.id,activity.title,activity.missionId,activity.chapterId,activity.submissionVersion??1,
        reportTime(activity.publishedAt),reportTime(activity.dueAt),reportTime(activity.updatedAt)
    ]).sort((a,b)=>a[0].localeCompare(b[0]));
    return JSON.stringify([classroom.id,classroom.name,classroom.status,membership,assignments]);
}
function missionKey(chapterId,missionId){return chapterId+'|'+missionId;}
function catalogMissionKeys(missions){return new Set(missions.map(mission=>missionKey(mission.chapterId,mission.id)));}
function savedMissionCompletions(progress,missionKeys){
    return progress.filter(record=>record.completed===true&&missionKeys.has(missionKey(record.chapterId,record.missionId)));
}
export function missionProgressSummary(progress,missions,now=Date.now()){
    const missionKeys=catalogMissionKeys(missions);
    const completed=savedMissionCompletions(progress,missionKeys);
    let lastCompletion=null;
    for(const record of completed){
        const time=reportTime(record.completedAt);
        if(time>0&&time<=now&&time>lastCompletion)lastCompletion=time;
    }
    return {completed:new Set(completed.map(record=>missionKey(record.chapterId,record.missionId))).size,total:missionKeys.size,lastCompletion};
}
function reportScore(value){return Number.isFinite(value)&&value>=0&&value<=100?value:'Unavailable';}
export function learningReportRows({studentName,className,report,missions,generatedAt=new Date()}) {
    const timestamp=value=>{const ms=reportTime(value);return ms===null?'Unavailable':new Date(ms).toISOString();};
    const title=id=>missions.find(m=>m.id===id)?.title||missions.find(m=>m.id===id)?.name||id||'Unknown mission';
    const topic=value=>String(value).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]+/g,' ');
    const rows=[['LakbayPanahon student learning report'],['Student',studentName],['Class',className],['Generated (UTC)',generatedAt.toISOString()],['Scope','Saved mission progress and browser-graded quiz attempts; not a verified exam or measure of ability. Completion is not mastery; XP is not a learning score. Explanations, guidance, retention and transfer are not assessed by this export. Private teacher notes and student-visible feedback are excluded.'],[],['Record type','Mission','Completed','Score (%)','Saved result','Recorded time (UTC)','Topics to revisit']];
    for(const record of report.progress)rows.push(['Mission progress',title(record.missionId),record.completed===true?'Yes':'Not yet completed',reportScore(record.bestScore),'Best saved mission score',timestamp(record.completedAt),'']);
    for(const attempt of [...report.attempts].sort((a,b)=>(reportTime(b.completedAt)||0)-(reportTime(a.completedAt)||0)))rows.push(['Quiz attempt',title(attempt.missionId),'',reportScore(attempt.score),attempt.passed===true?'Passed':attempt.passed===false?'Review suggested':'Unavailable',timestamp(attempt.completedAt),Array.isArray(attempt.topicsForReview)?attempt.topicsForReview.map(topic).join('; '):'']);
    if(!report.progress.length&&!report.attempts.length)rows.push(['No saved learning records available']);
    return rows;
}
export function learningReportCSV(rows) {
    return '\uFEFF'+rows.map(row=>row.map(value=>{
        let text=String(value??'');
        if(/^[\s\u0000-\u001f]*[=+@-]/.test(text)||/^[\t\r\n]/.test(text))text="'"+text;
        return '"'+text.replace(/"/g,'""')+'"';
    }).join(',')).join('\r\n');
}
export function downloadLearningReport(rows,filename='lakbay-student-learning-report.csv') {
    const url=URL.createObjectURL(new Blob([learningReportCSV(rows)],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function printLearningReport(rows) {
    const frame=document.createElement('iframe');frame.title='Printable student learning report';frame.className='teacher-print-frame';frame.style.cssText='position:fixed;width:1px;height:1px;left:-10000px;border:0';document.body.append(frame);
    const doc=frame.contentDocument;
    const style=doc.createElement('style');style.textContent='body{font:12px/1.5 Arial,sans-serif;color:#16283c;margin:28px}h1{font-size:20px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{padding:8px;border:1px solid #aaa;text-align:left;vertical-align:top;overflow-wrap:anywhere}thead{display:table-header-group}tr{break-inside:avoid}p{margin:6px 0}@page{size:landscape;margin:15mm}';doc.head.append(style);doc.title='LakbayPanahon student learning report';
    const add=(tag,text,parent)=>{const el=doc.createElement(tag);el.textContent=text;parent.append(el);return el;};
    add('h1',rows[0][0],doc.body);for(const row of rows.slice(1,5))add('p',row.join(': '),doc.body);
    const table=doc.createElement('table');doc.body.append(table);const head=doc.createElement('thead');table.append(head);const heading=doc.createElement('tr');head.append(heading);for(const cell of rows[6])add('th',cell,heading);
    const body=doc.createElement('tbody');table.append(body);for(const row of rows.slice(7)){const tr=doc.createElement('tr');body.append(tr);for(const cell of row)add('td',String(cell??''),tr);}
    const cleanup=()=>frame.remove();frame.contentWindow.addEventListener('afterprint',cleanup,{once:true});setTimeout(cleanup,120000);
    frame.contentWindow.focus();frame.contentWindow.print();
}

export function classroomReportRows({className,students,missions,generatedAt=new Date(),assignedActivities}) {
    const rows=[['LakbayPanahon classroom learning report'],['Class',className],['Generated (UTC)',generatedAt.toISOString()],['Students in snapshot',students.length],['Scope','Current members; completion uses the currently available mission catalog. Latest quiz scores are saved practice evidence, not official grades. Unavailable records are not zero scores. Completion and XP do not establish understanding; explanations, guidance, retention and transfer are not assessed by this export. Private notes and feedback are excluded.'],[],['Student','Record availability','Completed missions','Available missions','Latest quiz score (%)','Latest quiz result','Latest quiz time (UTC)']];
    const includesClassActivities=Number.isInteger(assignedActivities);
    if(includesClassActivities){
        rows[4][1]+=' Class activity counts use published class goals and passing attempts linked to those goals. Work already due before a student joined is counted separately from overdue work.';
        rows[6].push('Class activity records','Class activities assigned','Class activities completed','Overdue class activities','Class activities due later','Class activities without a deadline','Class activities due before joining','Class activities unable to check','Latest class completion','Latest class completion time (UTC)');
    }
    const missionKeys=catalogMissionKeys(missions);
    for(const student of students){
        if(!student.report){
            const row=[student.name,'Unavailable','','','','',''];
            if(includesClassActivities)appendClassActivityColumns(row,null,assignedActivities);
            rows.push(row);
            continue;
        }
        const {report}=student,name=[report.profile?.firstName,report.profile?.middleName,report.profile?.lastName,report.profile?.nameSuffix].filter(Boolean).join(' ')||student.name;
        const completed=new Set(savedMissionCompletions(report.progress,missionKeys).map(record=>missionKey(record.chapterId,record.missionId))).size;
        const attempts=report.attempts.filter(a=>missionKeys.has(a.chapterId+'|'+a.missionId)&&reportTime(a.completedAt)!==null&&reportTime(a.completedAt)>0&&reportTime(a.completedAt)<=generatedAt.getTime()).sort((a,b)=>reportTime(b.completedAt)-reportTime(a.completedAt));
        const latest=attempts[0],ambiguous=latest&&attempts[1]?.completedAt.toMillis()===latest.completedAt.toMillis();
        const row=[name,'Available',completed,missionKeys.size,latest&&!ambiguous&&Number.isFinite(latest.score)&&latest.score>=0&&latest.score<=100?latest.score:'Unavailable',!latest?'No dated quiz attempt':ambiguous?'Latest attempt unclear':latest.passed===true?'Passed':latest.passed===false?'Review suggested':'Unavailable',latest&&!ambiguous?new Date(latest.completedAt.toMillis()).toISOString():'Unavailable'];
        if(includesClassActivities)appendClassActivityColumns(row,report.classActivities,assignedActivities);
        rows.push(row);
    }
    return rows;
}
function appendClassActivityColumns(row,summary,assigned){
    if(!assigned){
        row.push('No activities assigned',0,0,0,0,0,0,0,'','');
    }else if(!summary){
        row.push('Unavailable',assigned,'','','','','',assigned,'','');
    }else{
        const status=summary.unavailable===assigned?'Unavailable':summary.unavailable?'Some records unavailable':'Available';
        row.push(
            status,assigned,
            status==='Unavailable'?'':summary.completed,
            status==='Unavailable'?'':summary.overdue,
            status==='Unavailable'?'':summary.upcoming,
            status==='Unavailable'?'':summary.noDueDate,
            status==='Unavailable'?'':summary.dueBeforeJoining,
            summary.unavailable,
            summary.latest?.title||'',summary.latest?new Date(summary.latest.completedAt).toISOString():''
        );
    }
}
