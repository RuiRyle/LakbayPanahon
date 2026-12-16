const validId=id=>typeof id==='string'&&id.length>0&&!id.includes('/')&&id!=='.'&&id!=='..';
const time=value=>value?.toMillis?.()||0;

function studentOverviewHandler({db,HttpsError}){
    const read=async(collection,id)=>validId(id)?(await db.collection(collection).doc(id).get()).data():null;
    const records=async(collection,key,value,...fields)=>{
        const snapshot=await db.collection(collection).where(key,'==',value).select(...fields).get();
        return snapshot.docs.map(doc=>({...doc.data(),id:doc.id}));
    };
    async function classroom(uid){
        const [members,request]=await Promise.all([
            records('classMembers','userId',uid,'classId','status','joinedAt'),read('classJoinRequests',uid)
        ]);
        let archived=null;
        for(const member of members){
            if(member.status!=='active')continue;
            const group=await read('classes',member.classId);
            const details={name:group?.name||null,teacher:group?.teacherName||null,joined:time(member.joinedAt)};
            if(group?.status==='active')return {...details,status:'Enrolled'};
            archived={...details,status:group?.status==='archived'?'Class archived':'Class unavailable'};
        }
        if(request?.status==='pending'&&request.userId===uid){
            const group=await read('classes',request.classId);
            return {status:group?.status==='active'?'Join request pending':'Class unavailable',
                name:group?.name||null,teacher:group?.teacherName||null};
        }
        return archived||{status:'Not enrolled'};
    }
    async function learning(uid){
        const [missions,progress,attempts,drafts,chapters,daily]=await Promise.all([
            records('missions','status','active','chapterId'),
            records('studentProgress','userId',uid,'completed','missionId','chapterId','completedAt','updatedAt'),
            records('studentQuizAttempts','userId',uid,'chapterId','completedAt'),
            records('studentLearningDrafts','userId',uid,'chapterId','updatedAt'),
            records('studentChapterProgress','userId',uid,'chapterId','completedAt','updatedAt'),
            records('studentDailyChallenges','userId',uid,'completedAt','updatedAt')
        ]);
        const ids=new Set(missions.map(m=>m.id));
        const completed=new Set(progress.filter(p=>p.completed===true&&ids.has(p.missionId)).map(p=>p.missionId));
        const latest=[...progress,...attempts,...drafts,...chapters].reduce((best,row)=>{
            const at=Math.max(time(row.completedAt),time(row.updatedAt));
            return at>best.at?{at,chapterId:row.chapterId}:best;
        },{at:0});
        const chapter=await read('chapters',latest.chapterId);
        const era=await read('eras',chapter?.eraId);
        const at=daily.reduce((last,row)=>Math.max(last,time(row.completedAt),time(row.updatedAt)),latest.at);
        return {total:ids.size,completed:completed.size,at,chapter:chapter?.title||null,era:era?.title||null};
    }
    async function support(uid,profile){
        const [name,access]=await Promise.all([read('studentNameRequests',uid),read('studentAccessAccounts',profile.studentId)]);
        const recovery=access?.uid!==uid?'Not recorded':access.recoveryQuestion?'Recovery question set':
            access.guardianEmail?(access.guardianVerified?'Guardian email verified':'Guardian verification pending'):'Teacher-assisted recovery';
        return {recovery,namePending:name?.status==='pending'};
    }
    return async request=>{
        const actor=request.auth?.uid,uid=request.data?.uid;
        if(!validId(actor))throw new HttpsError('unauthenticated','Sign in again.');
        const admin=await read('users',actor);
        if(admin?.role!=='admin'||admin.status!=='active')throw new HttpsError('permission-denied','Active administrator access required.');
        const profile=await read('users',uid);
        if(profile?.role!=='student')throw new HttpsError('failed-precondition','Student account unavailable.');
        const [group,study,help,portrait]=await Promise.allSettled([
            classroom(uid),learning(uid),support(uid,profile),read('avatars',profile.avatarId)
        ]);
        const avatar=portrait.value;
        return {classroom:group.value??null,learning:study.value??null,support:help.value??null,
            avatar:avatar?.status==='active'?{status:'active',kind:avatar.kind||'',icon:avatar.icon||'',imageUrl:avatar.imageUrl||''}:null};
    };
}
module.exports={studentOverviewHandler};
