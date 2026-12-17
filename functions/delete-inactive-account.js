const {createHash}=require('node:crypto');

// Reserve the UID before touching Auth. A failed Auth call can be retried
// without re-enabling the profile or repeating classroom cleanup.
function deleteInactiveAccountHandler({db,auth,HttpsError,timestamp}) {
    return async request=>{
        const actorId=request.auth?.uid;
        const {uid,role,version,reason,confirmation}=request.data||{};
        const fail=(message,code='failed-precondition')=>{throw new HttpsError(code,message);};
        if(!actorId)fail('Sign in again.','unauthenticated');
        if(typeof uid!=='string'||!uid||uid.length>128||uid.includes('/')||uid===actorId||
           !['teacher','student'].includes(role)||!Number.isSafeInteger(version)||
           typeof reason!=='string'||reason.trim().length<5||reason.length>500||confirmation!=='DELETE')
            fail('Check the account, reason and confirmation.','invalid-argument');
        const profile=db.doc('users/'+uid),audit=db.doc('accountDeletions/'+uid);
        const complete=await db.runTransaction(async tx=>{
            const [admin,target,event]=await tx.getAll(db.doc('users/'+actorId),profile,audit);
            const actor=admin.data(),user=target.data();
            if(actor?.role!=='admin'||actor.status!=='active')fail('Active administrator access required.','permission-denied');
            if(user?.role==='deleted'&&event.data()?.state==='completed')return true;
            if(user?.role!==role)fail('Account changed. Reload the list.');
            if(user.status==='deleting'&&event.data()?.state==='pending')return false;
            if(user.status!=='inactive'||event.exists)fail('Only inactive accounts can be deleted. Reload the account.');
            if((user.updatedAt?.toMillis()??user.createdAt?.toMillis()??0)!==version)
                fail('This account changed. Reload it before deleting.');
            if(role==='teacher'){
                const classes=await tx.get(db.collection('classes').where('teacherId','==',uid));
                if(classes.docs.some(row=>row.data().status!=='archived'))fail('Archive this teacher’s active classes before deleting the account.');
                const [nameRequest,application,plan,subscription]=await tx.getAll(db.doc('teacherNameRequests/'+uid),db.doc('teacherApplications/'+uid),db.doc('teacherPlans/'+uid),db.doc('teacherSandboxSubscriptions/'+uid));
                if(nameRequest.data()?.status==='pending')fail('Resolve the pending name request first.');
                if(application.data()?.status==='submitted')fail('Resolve the pending teacher application first.');
                const end=subscription.data()?.periodEnd;
                if(plan.data()?.expiresAt?.toMillis()>Date.now()||(end?.toMillis?.()??end)>Date.now())
                    fail('This teacher still has Plus access. Wait until it ends or review their subscription.');
            }else{
                const memberships=await tx.get(db.collection('classMembers').where('userId','==',uid));
                const nameRequest=(await tx.get(db.doc('studentNameRequests/'+uid))).data();
                if(user.studentId){
                    const credentials=db.doc('studentAccessAccounts/'+user.studentId);
                    const record=(await tx.get(credentials)).data();
                    if(record&&record.uid!==uid)fail('The student sign-in record does not match. Review this account first.');
                    const username=record?.username||user.username;
                    if(username){
                        const key=createHash('sha256').update('student-username:'+username.trim().toLowerCase()).digest('hex');
                        const index=db.doc('studentAccessUsernames/'+key);
                        if((await tx.get(index)).data()?.studentId===user.studentId)tx.delete(index);
                    }
                    tx.delete(credentials);
                }
                if(nameRequest?.teacherId)tx.delete(db.doc('studentNameAlerts/'+nameRequest.teacherId+'/items/'+uid));
                for(const row of memberships.docs)tx.delete(row.ref);
                for(const collection of ['studentClassSlots','classJoinRequests','studentNameRequests'])tx.delete(db.doc(collection+'/'+uid));
            }
            tx.create(audit,{actorId,role,reason:reason.trim(),state:'pending',requestedAt:timestamp()});
            tx.update(profile,{status:'deleting',updatedAt:timestamp()});
            return false;
        });
        if(!complete){
            try{await auth.deleteUser(uid);}
            catch(error){
                if(error.code!=='auth/user-not-found')fail('Deletion is pending. Open All statuses and retry this account.','unavailable');
            }
            await db.runTransaction(async tx=>{
                const current=(await tx.get(profile)).data();
                if(current?.role==='deleted')return;
                if(current?.status!=='deleting'||current.role!==role)fail('Account changed. Review the deletion record.');
                // Prevent an unexpired token from recreating a profile for this UID.
                tx.set(profile,{role:'deleted',status:'deleted',deletedAt:timestamp()});
                tx.update(audit,{state:'completed',completedAt:timestamp(),completedBy:actorId});
            });
        }
        return {deleted:true};
    };
}
module.exports={deleteInactiveAccountHandler};
