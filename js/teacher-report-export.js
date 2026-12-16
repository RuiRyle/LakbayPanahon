export const learningEvidenceGuide = Object.freeze([
 {label:'Participation and rewards',meaning:'XP and levels recognize game participation and achievements. They do not measure understanding.',next:'Use learning records to decide what to discuss.'},
 {label:'Mission completion',meaning:'A saved completion records that the mission goal was reached. It is not a mastery percentage.',next:'Check the related quiz evidence and ask the student to explain an idea.'},
 {label:'Quiz practice',meaning:'A dated attempt shows saved performance on that attempt. Practice questions can vary between attempts.',next:'Review the flagged topic and the actual lesson before choosing support.'},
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
// Progress stores cumulative mission XP. Attempt receipts explain the awards
// and must never be added to that total a second time.
const xpNumber = n => Number.isSafeInteger(n) && n >= 0;
export function quizReward(attempt) {
    const receipt=attempt.response, parts=receipt?.xpBreakdown;
    if(attempt.passed!==true || !xpNumber(receipt?.xpReward) || receipt.passed!==true) return null;
    if(!parts) return {total:receipt.xpReward};
    const {base,firstTry,perfect}=parts;
    if(![base,firstTry,perfect].every(xpNumber) || base+firstTry+perfect!==receipt.xpReward ||
       ((base || firstTry) && !receipt.firstCompletion) || (perfect && attempt.score!==100)) return null;
    return {total:receipt.xpReward,base,firstTry,perfect};
}
export function missionRewardSummary(report,missions){
    const keys=catalogMissionKeys(missions);
    const earned=new Map();
    for(const p of savedMissionCompletions(report.progress,keys)){
        const key=missionKey(p.chapterId,p.missionId);
        earned.set(key,earned.has(key) && earned.get(key)!==p.xpEarned ? null : p.xpEarned);
    }
    const values=[...earned.values()];
    const total=keys.size && values.every(xpNumber) ? values.reduce((sum,n)=>sum+n,0) : null;
    const first=new Set(),perfect=new Set();
    for(const a of report.attempts||[]){
        const key=missionKey(a.chapterId,a.missionId),reward=quizReward(a);
        if(!earned.has(key) || !reward)continue;
        if(reward.firstTry)first.add(key);
        if(reward.perfect)perfect.add(key);
    }
    return {total,first:first.size,perfect:perfect.size};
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
    const rows=[['LakbayPanahon student learning report'],['Student',studentName],['Class',className],['Generated (UTC)',generatedAt.toISOString()],['Scope','Saved mission progress and quiz attempts. These are practice records. Completion is not mastery; XP is not a learning score. Explanations, guidance, retention and transfer are not assessed by this export. Private teacher notes and student-visible feedback are excluded.'],[],['Record type','Mission','Completed','Score (%)','Saved result','Recorded time (UTC)','Topics to revisit','XP earned','First try bonus (XP)','Perfect score bonus (XP)']];
    for(const record of report.progress)rows.push(['Mission progress',title(record.missionId),record.completed===true?'Yes':'Not yet completed',reportScore(record.bestScore),'Best saved mission score',timestamp(record.completedAt),'','','','']);
    for(const attempt of [...report.attempts].sort((a,b)=>(reportTime(b.completedAt)||0)-(reportTime(a.completedAt)||0))) {
        const reward=quizReward(attempt);
        rows.push(['Quiz attempt',title(attempt.missionId),'',reportScore(attempt.score),attempt.passed===true?'Passed':attempt.passed===false?'Review suggested':'Unavailable',timestamp(attempt.completedAt),Array.isArray(attempt.topicsForReview)?attempt.topicsForReview.map(topic).join('; '):'',reward?.total??'',reward?.firstTry??'',reward?.perfect??'']);
    }
    if(!report.progress.length&&!report.attempts.length)rows.push(['No saved learning records available']);
    return rows;
}
function philippineTime(iso){
    if(!iso||iso==='Unavailable')return '';
    return new Date(Date.parse(iso)+8*3600000).toISOString().slice(0,19).replace('T',' ');
}

// Keep the print layout and dashboard rows intact. CSV needs a single rectangular table.
export function spreadsheetRows(rows){
    const classroom=rows[0]?.[0]==='LakbayPanahon classroom learning report';
    if(!classroom&&rows[0]?.[0]!=='LakbayPanahon student learning report')return rows;
    const generated=philippineTime(rows[classroom?2:3][1]);
    const className=rows[classroom?1:2][1];
    const data=rows.slice(7);
    if(!classroom){
        const header=['Student','Class','Mission','Record type','Completed','Practice score (%)','Result','Topics to revisit','Recorded (PHT)','Exported (PHT)','XP earned on attempt','First try bonus (XP)','Perfect score bonus (XP)'];
        return [header,...data.map(([type,mission,completed,score,result,time,topics,xp,first,perfect])=>[
            rows[1][1],className,mission,type,completed,typeof score==='number'?score:'',result,topics,philippineTime(time),generated,xp??'',first??'',perfect??''
        ])];
    }
    const activities=rows[6].includes('Class activities assigned');
    const header=['Student','Class','Record availability'];
    if(activities)header.push('Assigned','Completed','Overdue','Due later','No deadline','Due before joining','Unable to check','Activity records','Latest completed activity','Activity completed (PHT)');
    header.push('Missions completed','Missions available','Mission completion (%)','Latest practice quiz (%)','Quiz result','Quiz taken (PHT)','Mission XP','First try bonuses','Perfect score bonuses','Exported (PHT)');
    data.sort((a,b)=>String(a[0]).localeCompare(String(b[0]),'en-PH',{numeric:true,sensitivity:'base'}));
    return [header,...data.map(row=>{
        const [student,availability,done,total,score,result,time]=row;
        const values=[student,className,availability];
        if(activities)values.push(...row.slice(8,15),row[7],row[15],philippineTime(row[16]));
        const percent=Number.isFinite(done)&&total>0?Math.round(done*1000/total)/10:'';
        return [...values,done,total,percent,typeof score==='number'?score:'',result,philippineTime(time),...row.slice(-3),generated];
    })];
}
export function learningReportCSV(rows) {
    return '\uFEFF'+spreadsheetRows(rows).map(row=>row.map(value=>{
        let text=String(value??'');
        if(/^[\s\u0000-\u001f]*[=+@-]/.test(text)||/^[\t\r\n]/.test(text))text="'"+text;
        return '"'+text.replace(/"/g,'""')+'"';
    }).join(',')).join('\r\n');
}
export function downloadLearningReport(rows,filename='lakbay-student-learning-report.csv') {
    const url=URL.createObjectURL(new Blob([learningReportCSV(rows)],{type:'text/csv;charset=utf-8'}));
    const generated=rows.find(row=>row[0]==='Generated (UTC)')?.[1];
    const date=philippineTime(generated).slice(0,10);
    const link=document.createElement('a');link.href=url;link.download=date?filename.replace(/\.csv$/i,'-'+date+'.csv'):filename;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function renderStudentPrint(doc,rows,completion){
    const add=(parent,tag,text,cls)=>{
        const el=doc.createElement(tag);
        if(cls)el.className=cls;
        if(text!=null)el.textContent=text;
        parent.append(el);
        return el;
    };
    const records=rows.slice(7);
    const progress=records.filter(row=>row[0]==='Mission progress');
    const quizzes=records.filter(row=>row[0]==='Quiz attempt');
    const date=value=>philippineTime(value).slice(0,16)||'Unavailable';
    const score=value=>Number.isFinite(value)?value+'%':'Unavailable';
    doc.title='LakbayPanahon student learning report';
    doc.documentElement.lang='en';
    add(doc.head,'style',`
        @page { size:auto; margin:15mm 14mm; }
        * { box-sizing:border-box; }
        body { margin:0; font:10pt/1.4 Arial,sans-serif; color:#183249; overflow-wrap:anywhere; }
        header { border-top:4px solid #235947; padding-top:10px; break-inside:avoid; }
        .brand,.identity,.summary { display:flex; gap:14px; justify-content:space-between; }
        .brand { align-items:baseline; color:#36556a; font-size:9pt; }
        .brand strong { font:bold 15pt Georgia,serif; color:#235947; }
        h1,h2 { font-family:Georgia,serif; line-height:1.2; break-after:avoid; }
        h1 { font-size:22pt; margin:13px 0; }
        h2 { font-size:14pt; margin:18px 0 6px; }
        .identity>div,.summary>div { flex:1; min-width:0; }
        .identity strong { font-size:12pt; }
        .label { display:block; text-transform:uppercase; font-weight:bold; letter-spacing:.09em; font-size:8pt; color:#486073; }
        .summary { margin-top:14px; padding:10px 0; border-block:1px solid #b29a65; }
        .summary>div { padding-left:10px; border-left:3px solid #b29a65; }
        .summary strong { display:block; font-size:16pt; color:#235947; }
        table { border-collapse:collapse; width:100%; table-layout:fixed; font-size:9.5pt; }
        thead { display:table-header-group; break-after:avoid; }
        tr { break-inside:avoid; }
        th,td { text-align:left; vertical-align:top; padding:7px 6px; border-bottom:1px solid #c8d3d6; }
        th { background:#e7efeb; color:#204c42; font-size:9pt; border-block:1px solid #7e9b90; }
        td:first-child { font-weight:bold; }
        .score { text-align:right; font-variant-numeric:tabular-nums; }
        .reward { display:block; margin-top:2pt; color:#36556a; font-size:8.5pt; font-weight:normal; }
        .passed { color:#205d46; font-weight:bold; }
        .review { color:#844414; font-weight:bold; }
        p { margin:5px 0; }
        footer { margin-top:18px; break-inside:avoid; font-size:8.5pt; color:#41596a; border-top:1px solid #96a9b1; padding-top:6px; }
        .notes { break-inside:avoid; }
        .line { height:8mm; border-bottom:1px solid #9dafb7; }
    `);
    const header=add(doc.body,'header');
    const brand=add(header,'div',null,'brand');
    add(brand,'strong','LakbayPanahon');
    add(brand,'span','Generated '+date(rows[3][1])+' PHT');
    add(header,'h1','Student learning report');
    const identity=add(header,'div',null,'identity');
    const summary=add(header,'div',null,'summary');
    function fact(parent,label,value){
        const box=add(parent,'div');
        add(box,'span',label,'label');
        add(box,'strong',value);
    }
    fact(identity,'Student',rows[1][1]);
    fact(identity,'Class',rows[2][1]);
    fact(summary,'Missions completed',completion.total?completion.completed+' of '+completion.total:'Unavailable');
    fact(summary,'Quiz attempts',quizzes.length);
    fact(summary,'Attempts passed',quizzes.filter(r=>r[4]==='Passed').length);
    function section(title,columns,items,values,empty){
        add(doc.body,'h2',title);
        if(!items.length){add(doc.body,'p',empty);return;}
        const table=add(doc.body,'table');
        table.setAttribute('aria-label',title);
        const head=add(add(table,'thead'),'tr');
        for(const [label,width] of columns){
            const th=add(head,'th',label,label.includes('score')?'score':'');
            th.scope='col';
            th.style.width=width+'%';
        }
        const body=add(table,'tbody');
        for(const item of items){
            const tr=add(body,'tr');
            values(item).forEach((text,i)=>{
                const cls=columns[i][0].includes('score')?'score':text==='Passed'?'passed':text==='Review suggested'?'review':'';
                const cell=add(tr,'td',text,cls);
                if(item[0]==='Quiz attempt' && i===2 && item[7]>0){
                    add(cell,'span',item[7]+' XP total','reward');
                    if(item[8])add(cell,'span','First try +'+item[8],'reward');
                    if(item[9])add(cell,'span','Perfect score +'+item[9],'reward');
                }
            });
        }
    }
    section('Mission progress',[['Mission',37],['Completed',20],['Best score',16],['Completed (PHT)',27]],progress,
        r=>[r[1],r[2],score(r[3]),r[2]==='Yes'?date(r[5]):'—'],'No mission progress recorded yet.');
    section('Quiz attempts',[['Mission',23],['Quiz score',12],['Result and XP',22],['Taken (PHT)',21],['Topics to revisit',22]],quizzes,
        r=>[r[1],score(r[3]),r[4],date(r[5]),r[6]||'—'],'No quiz attempts recorded yet.');
    const notes=add(doc.body,'div',null,'notes');
    add(notes,'h2','Teacher observations and next steps');
    for(let i=0;i<2;i++)add(notes,'div',null,'line');
    const footer=add(doc.body,'footer');
    add(footer,'strong','Confidential student record · All times in Philippine time (PHT)');
    add(footer,'p','Scores reflect saved practice attempts, not official grades. Mission completion alone does not establish mastery. Missing scores are marked unavailable. Private notes and feedback are excluded.');
}

export function printLearningReport(rows,completion) {
    const frame=document.createElement('iframe');frame.title='Printable student learning report';frame.className='teacher-print-frame';frame.style.cssText='position:fixed;width:1px;height:1px;left:-10000px;border:0';document.body.append(frame);
    const doc=frame.contentDocument;
    renderStudentPrint(doc,rows,completion);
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
    rows[6].push('Mission XP','First try bonuses','Perfect score bonuses');
    for(const student of students){
        if(!student.report){
            const row=[student.name,'Unavailable','','','','',''];
            if(includesClassActivities)appendClassActivityColumns(row,null,assignedActivities);
            row.push('','','');
            rows.push(row);
            continue;
        }
        const {report}=student,name=[report.profile?.firstName,report.profile?.middleName,report.profile?.lastName,report.profile?.nameSuffix].filter(Boolean).join(' ')||student.name;
        const completed=new Set(savedMissionCompletions(report.progress,missionKeys).map(record=>missionKey(record.chapterId,record.missionId))).size;
        const attempts=report.attempts.filter(a=>missionKeys.has(a.chapterId+'|'+a.missionId)&&reportTime(a.completedAt)!==null&&reportTime(a.completedAt)>0&&reportTime(a.completedAt)<=generatedAt.getTime()).sort((a,b)=>reportTime(b.completedAt)-reportTime(a.completedAt));
        const latest=attempts[0],ambiguous=latest&&attempts[1]?.completedAt.toMillis()===latest.completedAt.toMillis();
        const row=[name,'Available',completed,missionKeys.size,latest&&!ambiguous&&Number.isFinite(latest.score)&&latest.score>=0&&latest.score<=100?latest.score:'Unavailable',!latest?'No dated quiz attempt':ambiguous?'Latest attempt unclear':latest.passed===true?'Passed':latest.passed===false?'Review suggested':'Unavailable',latest&&!ambiguous?new Date(latest.completedAt.toMillis()).toISOString():'Unavailable'];
        if(includesClassActivities)appendClassActivityColumns(row,report.classActivities,assignedActivities);
        const rewards=missionRewardSummary(report,missions);
        row.push(rewards.total??'',rewards.first,rewards.perfect);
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
