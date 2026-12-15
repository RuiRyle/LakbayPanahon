const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process'),{createHash}=require('node:crypto');const root=path.resolve(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'lakbay-publication-recovery-')),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const strip=file=>{
    const source=read(file).replace(/import[\s\S]*?from\s*['"][^'"]+['"];?/g,'').replace(/export /g,'');
    return file==='js/teacher-class-client.js'
        ? source.replaceAll("await import('./teacher-plan-client.js')","{loadTeacherPlan:async()=>({enabled:false})}")
        : source;
};
let mocks=read('tests/teacher-workspace-browser.cjs').match(/const mocks = `([\s\S]*?)`;/)[1];mocks=mocks.replace('const getDocsFromServer = async q=>{','const progressReads=[];const getDocsFromServer = async q=>{progressReads.push(q.name);');
mocks=mocks.replace('const setDoc =','let setDoc =').replace('const getDocFromServer =','let getDocFromServer =');
mocks+=`const approvedTeacherName=()=> 'Sample Teacher';`;
mocks+=`
for(const id of ['c1','c2'])records.set('classes/'+id,{name:id==='c1'?'Grade 5 - Sampaguita':'Grade 5 - Rosal',status:'active',teacherId:'teacher1',description:'Discover Philippine history together.'});records.set('classMembers/student1_c1',{userId:'student1',classId:'c1',status:'active'});records.set('classAssignments/goal',{classId:'c1',missionId:'m1',title:'Explore historical clues',status:'published',updatedAt:stamp(Date.now()-60000)});records.set('classHelpRequests/help1',{classId:'c1',userId:'student1',assignmentId:'goal',status:'open',question:'How did boats connect island communities?',updatedAt:stamp(Date.now()-30000)});`;
mocks+=`records.set('classAnnouncements/a1',{classId:'c1',title:'Welcome explorers',body:'Bring your historical questions.\\nWe will explore together.',status:'published',updatedAt:stamp(Date.now()-60000)});records.set('classAnnouncements/a2',{classId:'c1',title:'Next lesson reminder',body:'Read the story before our discussion.',status:'draft',updatedAt:stamp(Date.now())});`;
const exercise=`
const checks=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);},waitFor=async(fn)=>{for(let i=0;i<240;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('Class recovery timeout');};
(async()=>{
    await waitFor(()=>workspaceReady&&!busy&&classListLoaded);
    await task(()=>openClass('c1'));
    const originalRefresh=refresh;
    let failRefresh=true,writes=0;
    refresh=async(...args)=>{if(failRefresh)throw Error('Refresh failed');return originalRefresh(...args);};
    const checkStatus=async()=>{
        classroomRecovery.querySelector('button').click();
        await waitFor(()=>!busy&&!pendingClassroomChange);
    };
    const editName=document.getElementById('editClassName');
    const editDescription=document.getElementById('editClassDescription');
    const code='CLASSCODE001';
    records.set('classJoinCodes/'+code,{classId:'c1',teacherId:'teacher1',status:'active'});
    records.get('classes/c1').currentJoinCode=code;
    await runClassroomChange(async()=>{writes++;await setTeacherClassStatus('c1','archived');},'Class archived.');
    check(records.get('classes/c1').status==='archived'&&writes===1,'class state saves once despite a failed refresh');
    check(records.get('classJoinCodes/'+code).status==='revoked'&&records.get('classes/c1').currentJoinCode==='','archiving revokes the previous invitation');
    check(pendingClassroomChange&&!classroomRecovery.hidden&&classroomRecoveryText.textContent.includes('was saved'),'confirmed change and refresh failure have distinct feedback');
    check(document.getElementById('archiveClass').disabled&&!(await allowDiscard()),'unverified view blocks repeated actions and switching');
    failRefresh=false;
    await checkStatus();
    check(detail.classroom.status==='archived'&&writes===1,'read-only status check restores actual state without replay');
    await runClassroomChange(async()=>{writes++;await setTeacherClassStatus('c1','active');throw Error('Reply lost after commit');},'Restored.');
    check(pendingClassroomChange&&classroomRecoveryText.textContent.includes('could not be confirmed'),'lost response is treated as uncertain');
    await checkStatus();
    check(detail.classroom.status==='active'&&writes===2,'uncertain accepted change is resolved without resubmission');
    const replacement='CLASSCODE002';
    records.set('classJoinCodes/'+replacement,{classId:'c1',teacherId:'teacher1',status:'active'});
    records.get('classes/c1').currentJoinCode=replacement;
    await setTeacherClassStatus('c1','active');
    check(records.get('classes/c1').currentJoinCode===replacement&&records.get('classJoinCodes/'+replacement).status==='active','a repeated restore leaves the active invitation in place');
    editName.value='My unsaved classroom name';
    await runClassroomChange(async()=>{writes++;throw Error('Before commit');},'Details saved.',true);
    await checkStatus();
    check(editName.value==='My unsaved classroom name'&&records.get('classes/c1').name!=='My unsaved classroom name','status recovery preserves unsaved classroom details');
    check(writes===3,'no automatic write retry is sent');

    const outdated=detail.classroom;
    records.set('classes/c1',{...records.get('classes/c1'),name:'Grade 5 - Changed elsewhere'});
    await runClassroomChange(()=>editTeacherClass('c1',editName.value,editDescription.value,outdated),'Details saved.',true);
    check(pendingClassroomChange&&records.get('classes/c1').name==='Grade 5 - Changed elsewhere','a stale edit cannot overwrite the newer classroom name');
    await checkStatus();
    check(editName.value==='My unsaved classroom name'&&hasUnsavedEdits(),'conflict recovery keeps the edit marked unsaved');

    failRefresh=true;
    editName.value='  Saved section  ';
    editDescription.value='  Trimmed description  ';
    await runClassroomChange(()=>editTeacherClass('c1',editName.value,editDescription.value,detail.classroom),'Details saved.',true);
    failRefresh=false;
    await checkStatus();
    check(editName.value==='Saved section'&&editDescription.value==='Trimmed description'&&!hasUnsavedEdits(),'recovery shows normalized server values after a confirmed save');
    const createdId=newTeacherClassId();
    const writeClass=setDoc,readClass=getDocFromServer;
    let lookupUnavailable=true,createWrites=0;
    setDoc=async (ref,data)=>{
        if (ref.name!=='classes'||ref.id!==createdId) return writeClass(ref,data);
        if (records.has('classes/'+createdId)) throw Error('Class already exists');
        await writeClass(ref,data);
        createWrites++;
        throw Error('Create response lost after commit');
    };
    getDocFromServer=async ref=>{
        if (lookupUnavailable&&ref.name==='classes'&&ref.id===createdId) throw Error('Lookup unavailable');
        return readClass(ref);
    };
    const firstCreate=await createTeacherClass('Retry section','',createdId).then(()=>null,error=>error);
    check(firstCreate?.message==='Create response lost after commit','an uncertain classroom creation can be retried');
    lookupUnavailable=false;
    check(await createTeacherClass('Retry section','',createdId)===createdId&&createWrites===1,'creation retry recovers the existing classroom without creating a duplicate');
    parent.postMessage({state:'PASS',width:innerWidth,checks},'*');
})().catch(e=>parent.postMessage({state:'FAIL',width:innerWidth,error:e.stack},'*'));
`;

let html=read('pages/teacher-announcements.html').replace(/<script[\s\S]*?<\/script>/g,'').replace(/<link[^>]+>/g,'');const css=['css/workspace-loading.css','css/navy-gold-theme.css','css/page-transition.css','css/expedition.css','css/teacher-workspace.css','css/class-feedback.css'].map(read).join('\n'),guard=strip('js/auth-guard.js').replace(/window\.location\.replace\(destination\);/g,'window.__lastGuardRedirect=destination;');html=html.replace('</head>',`<style>${css}</style></head>`).replace('</body>',`<script type="module">${mocks}\n${strip('js/teacher-class-policy.js')}\n${strip('js/teacher-class-client.js')}\n${strip('js/teacher-support-policy.js')}\n${strip('js/teacher-quiz-insights.js')}\n${strip('js/teacher-report-export.js')}\n${guard}\n${strip('js/teacher-workspace.js')}\n${exercise}</script></body>`);html=html.replace('src="../assets/brand/lakbay-sun.svg"','src="data:image/svg+xml;base64,'+fs.readFileSync(path.join(root,'assets/brand/lakbay-sun.svg')).toString('base64')+'"');fs.writeFileSync(path.join(temp,'frame.html'),html);fs.writeFileSync(path.join(temp,'index.html'),'<!doctype html><html><body><output id="result">RUNNING</output><iframe style="width:390px;height:850px;position:absolute;top:0;left:0" src="frame.html"></iframe><iframe style="width:1440px;height:850px;position:absolute;top:0;left:0" src="frame.html"></iframe><script>const results=[];addEventListener("message",e=>{if(typeof e.data==="object"&&["PASS","FAIL"].includes(e.data.state)){results.push(e.data);if(results.length===2)document.getElementById("result").textContent=JSON.stringify(results);}});</script></body></html>');const r=spawnSync('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--allow-file-access-from-files','--user-data-dir='+path.join(temp,'browser'),'--dump-dom','--virtual-time-budget=7000','file:///'+path.join(temp,'index.html').replaceAll('\\','/')],{encoding:'utf8',timeout:30000,maxBuffer:6*1024*1024,windowsHide:true});if(r.error)throw r.error;let results;try{results=JSON.parse(r.stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1].replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>'));}catch{}const pass=results?.length===2&&results.every(r=>r.state==='PASS');fs.writeFileSync(path.join(root,'docs/validation/teacher-class-action-recovery-2026-11-06.json'),JSON.stringify({pass,verifiedAt:new Date().toISOString(),mode:'actual modules and browser, mocked Firestore; no live records changed',results,sources:['js/teacher-workspace.js','js/teacher-class-client.js','css/teacher-workspace.css'].map(file=>({file,sha256:createHash('sha256').update(read(file)).digest('hex')}))},null,2));console.log(JSON.stringify({pass,results,previewFile:path.join(temp,'frame.html')},null,2));if(!pass)process.exitCode=1;
