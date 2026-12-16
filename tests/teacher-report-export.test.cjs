const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({Date,Blob});vm.runInContext(fs.readFileSync(require.resolve('../js/teacher-report-export.js'),'utf8').replace(/export /g,''),context);

test('class spreadsheet sorts students, groups activities and preserves zeros and unknowns',()=>{
 const rows=context.classroomReportRows({className:'Ruby',assignedActivities:0,generatedAt:new Date('2026-12-15T17:30:00Z'),
    missions:[{chapterId:'c',id:'m'}],students:[{name:'Zoe',report:null},{name:'Ana',report:{progress:[],attempts:[]}}]});
 const [header,ana,zoe]=context.spreadsheetRows(rows);
 assert.equal(ana.length,header.length);assert.equal(zoe.length,header.length);
 assert.equal(ana[0],'Ana');assert.equal(rows[7][0],'Zoe');
 assert.equal(ana[header.indexOf('Mission completion (%)')],0);
 assert.equal(zoe[header.indexOf('Mission completion (%)')],'');
 assert.equal(ana.at(-1),'2026-12-16 01:30:00');
 assert.ok(context.learningReportCSV(rows).startsWith('\uFEFF"Student","Class"'));
});
test('student spreadsheet repeats context and exports a rectangular empty report',()=>{
 const base={studentName:'José',className:'Ruby',missions:[]};
 for(const attempts of [[],[{missionId:'map',score:0,completedAt:{toMillis:()=>1000}}]]){
    const [header,record]=context.spreadsheetRows(context.learningReportRows({...base,report:{progress:[],attempts}}));
    assert.equal(record.length,header.length);assert.equal(record[0],'José');assert.equal(record[1],'Ruby');
    assert.equal(record[5],attempts.length?0:'');
    assert.equal(record[8],attempts.length?'1970-01-01 08:00:01':'');
 }
});

test('a class export requires the same active class, membership periods and published goals as its snapshot',()=>{
 const stamp=ms=>({toMillis:()=>ms});
 const classroom={id:'class1',name:'Class 1',status:'active'};
 const members=[{userId:'a',joinedAt:stamp(2000)},{userId:'b',joinedAt:stamp(3000)}];
 const activity={id:'goal1',title:'Map evidence',missionId:'m1',chapterId:'c1',submissionVersion:1,publishedAt:stamp(4000),dueAt:stamp(6000)};
 const scope=input=>context.classReportScope({classroom,members,activities:[activity],...input});
 const original=scope();
 assert.equal(scope({members:[...members].reverse()}),original);
 assert.notEqual(scope({members:members.slice(1)}),original);
 assert.notEqual(scope({members:[members[0],{...members[1],joinedAt:stamp(5000)}]}),original);
 assert.notEqual(scope({classroom:{...classroom,status:'archived'}}),original);
 assert.notEqual(scope({activities:[{...activity,dueAt:stamp(7000)}]}),original);
 assert.notEqual(scope({activities:[]}),original);
});

test('malformed timestamps and invalid scores cannot break or misrepresent an individual export',()=>{
 const broken={toMillis(){throw Error('bad timestamp');}},overflow={toMillis:()=>1e20};
 const report={progress:[{missionId:'m',bestScore:101,completedAt:overflow}],attempts:[{missionId:'m',score:-1,completedAt:broken},{missionId:'m',score:0,completedAt:{toMillis:()=>1000}}]};
 const rows=context.learningReportRows({studentName:'Synthetic',className:'Class',missions:[],report});
 assert.equal(rows[7][3],'Unavailable');assert.equal(rows[7][5],'Unavailable');
 assert.equal(rows[8][3],0);assert.equal(rows[9][3],'Unavailable');assert.equal(rows[9][5],'Unavailable');
 assert.equal(report.progress[0].bestScore,101,'source records remain unchanged');
});
test('classroom export skips unusable dates while retaining valid dated evidence',()=>{
 const report={progress:[],attempts:[{chapterId:'c',missionId:'m',score:100,completedAt:{toMillis(){throw Error('bad');}}},{chapterId:'c',missionId:'m',score:80,passed:true,completedAt:{toMillis:()=>1000}}]};
 const rows=context.classroomReportRows({className:'Class',students:[{name:'Synthetic',report}],missions:[{chapterId:'c',id:'m'}]});
 assert.equal(rows[7][4],80);assert.equal(rows[7][5],'Passed');
});
test('learning export includes records and explicit unknowns, excludes private fields',()=>{
    const rows=context.learningReportRows({studentName:'Ana',className:'Grade 5',missions:[{id:'m1',title:'Boats'}],generatedAt:new Date('2026-11-05T00:00:00Z'),report:{profile:{email:'private@example.com'},note:'PRIVATE NOTE',feedback:'PRIVATE FEEDBACK',progress:[{missionId:'m1',completed:true,bestScore:80}],attempts:[{missionId:'m1',score:40,passed:false,topicsForReview:['boat_use'],completedAt:{toMillis:()=>1000}}]}});
    const serialized=JSON.stringify(rows);assert.ok(serialized.includes('Boats'));assert.ok(serialized.includes('boat use'));assert.ok(serialized.includes('Unavailable'));assert.ok(serialized.includes('1970-01-01T00:00:01.000Z'));
    assert.ok(!serialized.includes('PRIVATE NOTE'));assert.ok(!serialized.includes('PRIVATE FEEDBACK'));assert.ok(!serialized.includes('private@example.com'));
});
test('CSV quotes delimiters/newlines and neutralizes spreadsheet formulas',()=>{
    const csv=context.learningReportCSV([['=HYPERLINK("bad")',' +SUM(1,2)','@formula','-3','normal, "quote"\nline']]);
    assert.ok(csv.startsWith('\uFEFF'));assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));assert.ok(csv.includes('"\' +SUM(1,2)"'));assert.ok(csv.includes('"\'@formula"'));assert.ok(csv.includes('"\'-3"'));assert.ok(csv.includes('"normal, ""quote""\nline"'));
});
test('empty learning export is explicit without fabricated scores',()=>{
    const rows=context.learningReportRows({studentName:'Ana',className:'Class',report:{progress:[],attempts:[]},missions:[]});assert.equal(rows.at(-1)[0],'No saved learning records available');
});

test('classroom snapshot distinguishes missing records, zero scores and duplicate completion records',()=>{
 const rows=context.classroomReportRows({className:'Grade 5',generatedAt:new Date(10000),missions:[{id:'m1',chapterId:'c1'},{id:'m2',chapterId:'c1'}],students:[{name:'Unknown',report:null},{name:'Ana',report:{profile:{email:'PRIVATE'},progress:[{missionId:'m1',chapterId:'c1',completed:true},{missionId:'m1',chapterId:'c1',completed:true},{missionId:'retired',chapterId:'c1',completed:true}],attempts:[{missionId:'m1',chapterId:'c1',score:0,passed:false,completedAt:{toMillis:()=>1000}}]}},{name:'No quizzes',report:{progress:[],attempts:[]}}]});
 assert.equal(rows[7][1],'Unavailable');assert.equal(rows[7][2],'');assert.equal(rows[8][2],1);assert.equal(rows[8][3],2);assert.equal(rows[8][4],0);assert.equal(rows[9][4],'Unavailable');assert.ok(!JSON.stringify(rows).includes('PRIVATE'));
});
test('classroom snapshot does not select tied, future or undated quiz scores',()=>{
 const attempt=ms=>({missionId:'m1',chapterId:'c1',score:90,completedAt:{toMillis:()=>ms}});
 const rows=context.classroomReportRows({className:'Class',generatedAt:new Date(10000),missions:[{id:'m1',chapterId:'c1'}],students:[{name:'Ana',report:{progress:[],attempts:[attempt(1000),attempt(1000),attempt(20000),{missionId:'m1',chapterId:'c1',score:100}]}}]});assert.equal(rows[7][4],'Unavailable');assert.equal(rows[7][5],'Latest attempt unclear');
});
test('class report CSV includes class work and leaves unavailable counts blank',()=>{
 const report={progress:[],attempts:[],classActivities:{assigned:3,completed:1,overdue:1,upcoming:0,noDueDate:1,dueBeforeJoining:0,unavailable:0,latest:{title:'Map the coast',completedAt:1000}}};
 const rows=context.classroomReportRows({className:'Grade 5',missions:[],assignedActivities:3,students:[{name:'Ana',report},{name:'Unknown',report:null}]});
 const column=label=>rows[6].indexOf(label);
 assert.equal(rows[7][column('Class activities completed')],1);
 assert.equal(rows[7][column('Overdue class activities')],1);
 assert.equal(rows[7][column('Latest class completion')],'Map the coast');
 assert.equal(rows[7][column('Latest class completion time (UTC)')],'1970-01-01T00:00:01.000Z');
 assert.equal(rows[8][column('Class activity records')],'Unavailable');
 assert.equal(rows[8][column('Class activities assigned')],3);
 assert.equal(rows[8][column('Class activities completed')],'');
 const empty=context.classroomReportRows({className:'Grade 5',missions:[],assignedActivities:0,students:[{name:'Ana',report:null}]});
 assert.equal(empty[7][column('Class activity records')],'No activities assigned');
});
test('roster glance counts current completions once and only displays a valid completion date',()=>{
 const missions=[{id:'m1',chapterId:'c1'},{id:'m2',chapterId:'c1'},{id:'m3',chapterId:'c1'}];
 const completion=(missionId,time)=>({missionId,chapterId:'c1',completed:true,completedAt:time===null?undefined:{toMillis:()=>time}});
 const records=[completion('m1',1000),completion('m1',2000),completion('m2',null),completion('m3',20000),completion('retired',5000)];
 const summary=context.missionProgressSummary(records,missions,10000);
 assert.equal(summary.completed,3);
 assert.equal(summary.total,3);
 assert.equal(summary.lastCompletion,2000);
 assert.equal(context.missionProgressSummary([completion('m2',null)],missions,10000).lastCompletion,null);
});

test('evidence interpretation separates participation, completion, understanding and retention',()=>{
 const guide=vm.runInContext('learningEvidenceGuide',context);
 assert.equal(guide.length,6);
 assert.ok(guide.every(entry=>entry.label&&entry.meaning&&entry.next));
 assert.ok(guide.find(entry=>entry.label==='Student explanation').meaning.includes('does not establish'));
 assert.ok(guide.find(entry=>entry.label==='Teacher guidance').meaning.includes('does not establish'));
 assert.ok(guide.find(entry=>entry.label==='Retention and application').next.includes('No retention score'));
 const rows=context.learningReportRows({studentName:'Ana',className:'Class',report:{progress:[],attempts:[]},missions:[]});
 assert.ok(rows[4][1].includes('Completion is not mastery'));
 assert.ok(rows[4][1].includes('not assessed by this export'));
});

test('class report uses the current corrected name including middle name and suffix',()=>{
 const profile={firstName:'Ana',middleName:'María',lastName:'Reyes',nameSuffix:'III'};
 const student={name:'Old name',report:{profile,progress:[],attempts:[]}};
 const rows=context.classroomReportRows({className:'History',students:[student],missions:[]});
 assert.equal(rows.at(-1)[0],'Ana María Reyes III');
});

test('mission XP counts a later perfect score once and keeps bonuses separate from scores',()=>{
 const missions=[{id:'m',chapterId:'c'}],key={missionId:'m',chapterId:'c'};
 const report={progress:[{...key,completed:true,xpEarned:60}],attempts:[
  {...key,score:80,passed:true,response:{passed:true,firstCompletion:true,xpReward:55,xpBreakdown:{base:50,firstTry:5,perfect:0}}},
  {...key,score:100,passed:true,response:{passed:true,firstCompletion:false,xpReward:5,xpBreakdown:{base:0,firstTry:0,perfect:5}}},
  {...key,score:100,passed:true}
 ]};
 const rows=context.spreadsheetRows(context.learningReportRows({report,missions}));
 assert.equal(rows[2][5],80);
 assert.equal(rows[2].at(-3),55);assert.equal(rows[2].at(-1),0);
 assert.equal(rows[3].at(-1),5);assert.equal(rows[4].at(-1),'');
 const [header,record]=context.spreadsheetRows(context.classroomReportRows({students:[{name:'Ana',report}],missions}));
 assert.equal(record[header.indexOf('Mission XP')],60);
 assert.equal(record[header.indexOf('First try bonuses')],1);
 assert.equal(record[header.indexOf('Perfect score bonuses')],1);
});
