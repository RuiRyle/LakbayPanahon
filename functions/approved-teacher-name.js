'use strict';

function approvedTeacherName(application) {
    if (application?.status !== 'approved') return 'Teacher';
    return application.nameCorrection?.name || application.legalName || 'Teacher';
}

async function classroomTeacherName(db, uid, { classId, code }, now) {
    const student = (await db.doc(`users/${uid}`).get()).data();
    if (student?.role !== 'student' || student.status !== 'active') return null;
    let invite;
    if (code) {
        invite = (await db.doc(`classJoinCodes/${code}`).get()).data();
        if (invite?.status !== 'active' || typeof invite.classId !== 'string' || !/^[\w-]{1,128}$/.test(invite.classId)) return null;
        const expires=invite.expiresAt?.toMillis?.();
        if(invite.expiresAt!=null&&(!Number.isFinite(expires)||expires<=now))return null;
        classId = invite.classId;
    } else {
        const membership = (await db.doc(`classMembers/${uid}_${classId}`).get()).data();
        if (membership?.status !== 'active' || membership.userId !== uid || membership.classId !== classId) return null;
    }
    const classroom = (await db.doc(`classes/${classId}`).get()).data();
    if (!classroom?.teacherId || !/^[\w-]{1,128}$/.test(classroom.teacherId)) return null;
    if (invite && (classroom.currentJoinCode !== code || classroom.status !== 'active' || invite.teacherId !== classroom.teacherId)) return null;
    const [teacher, application] = await Promise.all([
        db.doc(`users/${classroom.teacherId}`).get(),
        db.doc(`teacherApplications/${classroom.teacherId}`).get()
    ]);
    const profile = teacher.data(), approved = application.data();
    if (profile?.role !== 'teacher' || approved?.emailVerified !== true || approved.email !== profile.email ||
        approved.revision !== profile.teacherVerifiedRevision || !Number.isInteger(approved.revision) || approved.revision < 1) return 'Teacher';
    return approvedTeacherName(approved);
}

module.exports = { approvedTeacherName, classroomTeacherName };
