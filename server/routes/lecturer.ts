import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { addAudit, getDb, getFileRef, pushNotification, saveDb } from '../store.ts';
import { type AuthedRequest, requirePasswordChanged, requireRole } from '../middleware.ts';
import type { ClassOffering } from '../../src/shared/types.ts';

export const lecturerRouter = Router();

lecturerRouter.use('/lecturer', requireRole('lecturer'), requirePasswordChanged, (req: AuthedRequest, res, next) => {
  if (req.authUser!.status !== 'active') {
    return res.status(403).json({
      error: {
        code: 'ACCOUNT_PENDING',
        message: 'Your lecturer account is awaiting administrator verification.',
      },
    });
  }
  return next();
});

function getLecturerClasses(lecturerId: string): ClassOffering[] {
  const db = getDb();
  const lec = db.users.find((u) => u.id === lecturerId);
  return db.classOfferings
    .filter((c) => c.lecturerId === lecturerId)
    .map((c) => {
      const subj = db.subjects.find((s) => s.id === c.subjectId);
      const dept = db.departments.find((d) => d.id === c.departmentId);
      const sec = c.sectionId ? db.sections.find((s) => s.id === c.sectionId) : null;
      return {
        id: c.id,
        subjectId: c.subjectId,
        subject: { id: c.subjectId, code: subj?.code ?? '', title: subj?.title ?? '' },
        departmentId: c.departmentId,
        departmentCode: dept?.code ?? '',
        semester: c.semester,
        sectionId: c.sectionId,
        section: sec?.code ?? null,
        lecturerId: c.lecturerId,
        lecturerName: lec?.fullName ?? '',
        academicYear: c.academicYear,
      };
    });
}

lecturerRouter.get('/lecturer/classes', (req: AuthedRequest, res) => {
  return res.json({ classes: getLecturerClasses(req.authUser!.id) });
});

lecturerRouter.get('/lecturer/dashboard', (req: AuthedRequest, res) => {
  const db = getDb();
  const classes = getLecturerClasses(req.authUser!.id);
  const myAsgIds = new Set(db.assignments.filter((a) => a.ownerId === req.authUser!.id).map((a) => a.id));
  const pendingEvals = db.submissions.filter(
    (s) => s.isCurrent && myAsgIds.has(s.assignmentId) && !db.evaluations.some((e) => e.submissionId === s.id && e.releasedAt),
  ).length;
  const mySubjectIds = new Set(classes.map((c) => c.subjectId));
  const openDoubts = db.doubts.filter((d) => mySubjectIds.has(d.subjectId) && !d.resolved).length;
  const lp = db.lecturerProfiles.find((p) => p.userId === req.authUser!.id);
  const myDeptIds = new Set(classes.map((c) => c.departmentId));
  if (lp?.departmentId) myDeptIds.add(lp.departmentId);
  const cutoffMs = Date.now() - 86_400_000;
  const upcomingEvents = db.calendarEvents
    .filter((ev) => (!ev.departmentId || myDeptIds.has(ev.departmentId)) && Date.parse(ev.startsAt) >= cutoffMs)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .slice(0, 5);

  return res.json({
    counts: {
      classes: classes.length,
      assignments: myAsgIds.size,
      pendingEvaluations: pendingEvals,
      openDoubts,
      tests: db.tests.filter((t) => t.ownerId === req.authUser!.id).length,
    },
    classes,
    upcomingEvents,
  });
});

lecturerRouter.get('/lecturer/calendar', (req: AuthedRequest, res) => {
  const db = getDb();
  const classes = getLecturerClasses(req.authUser!.id);
  const lp = db.lecturerProfiles.find((p) => p.userId === req.authUser!.id);
  const myDeptIds = new Set(classes.map((c) => c.departmentId));
  if (lp?.departmentId) myDeptIds.add(lp.departmentId);

  const calEvents = db.calendarEvents.filter((ev) => !ev.departmentId || myDeptIds.has(ev.departmentId));
  const myAsgEvents = db.assignments
    .filter((a) => a.ownerId === req.authUser!.id)
    .map((a) => {
      const subj = db.subjects.find((s) => s.id === a.subjectId);
      const dept = db.departments.find((d) => d.id === a.departmentId);
      return {
        id: `cal-asg-${a.id}`,
        title: `Due: ${a.title} (${subj?.code ?? ''})`,
        category: 'deadline' as const,
        startsAt: a.dueAt,
        endsAt: a.dueAt,
        location: 'JAMS Connect Assignments',
        description: a.instructions,
        departmentCode: dept?.code ?? null,
        semester: a.semester,
      };
    });

  const events = [...calEvents, ...myAsgEvents].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return res.json({ events });
});

lecturerRouter.get('/lecturer/resources', (req: AuthedRequest, res) => {
  const db = getDb();
  const items = db.resources
    .filter((r) => r.authorId === req.authUser!.id)
    .map((r) => {
      const subj = db.subjects.find((s) => s.id === r.subjectId);
      const dept = db.departments.find((d) => d.id === r.departmentId);
      const sec = r.sectionId ? db.sections.find((s) => s.id === r.sectionId) : null;
      return {
        ...r,
        subjectCode: subj?.code ?? '',
        subjectTitle: subj?.title ?? '',
        departmentCode: dept?.code ?? '',
        sectionCode: sec?.code ?? null,
        file: getFileRef(db, r.fileId),
        authorName: req.authUser!.fullName,
      };
    });
  return res.json({ items });
});

const resourceSchema = z.object({
  classId: z.string().min(1),
  kind: z.enum(['notes', 'question_paper', 'video']),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(800).default(''),
  unit: z.string().trim().min(1).max(60),
  academicYear: z.string().trim().min(4).max(20).optional(),
  videoUrl: z.string().trim().nullable().optional(),
  fileId: z.string().nullable().optional(),
});

lecturerRouter.post('/lecturer/resources', (req: AuthedRequest, res) => {
  const parsed = resourceSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Check resource fields.' } });
  }
  const db = getDb();
  const cls = db.classOfferings.find((c) => c.id === parsed.data.classId && c.lecturerId === req.authUser!.id);
  if (!cls) {
    return res.status(403).json({ error: { code: 'CLASS_FORBIDDEN', message: 'Select one of your assigned classes.' } });
  }
  if (parsed.data.kind === 'video' && !parsed.data.videoUrl) {
    return res.status(400).json({ error: { code: 'MISSING_VIDEO', message: 'Provide a video URL.' } });
  }
  const item = {
    id: `res-${crypto.randomUUID().slice(0, 8)}`,
    kind: parsed.data.kind,
    title: parsed.data.title,
    description: parsed.data.description,
    subjectId: cls.subjectId,
    departmentId: cls.departmentId,
    semester: cls.semester,
    sectionId: cls.sectionId,
    academicYear: parsed.data.academicYear || db.academicYear,
    unit: parsed.data.unit,
    videoUrl: parsed.data.videoUrl ?? null,
    fileId: parsed.data.fileId ?? null,
    authorId: req.authUser!.id,
    createdAt: new Date().toISOString(),
  };
  db.resources.unshift(item);
  addAudit(db, 'lecturer', req.authUser!.loginId, 'resource.created', 'resource', item.id, item.title);
  saveDb(db);
  return res.status(201).json({ item });
});

lecturerRouter.get('/lecturer/assignments', (req: AuthedRequest, res) => {
  const db = getDb();
  const items = db.assignments
    .filter((a) => a.ownerId === req.authUser!.id)
    .map((a) => {
      const subj = db.subjects.find((s) => s.id === a.subjectId);
      const dept = db.departments.find((d) => d.id === a.departmentId);
      const sec = a.sectionId ? db.sections.find((s) => s.id === a.sectionId) : null;
      const subs = db.submissions.filter((s) => s.assignmentId === a.id && s.isCurrent);
      const evaluated = subs.filter((s) => db.evaluations.some((e) => e.submissionId === s.id && e.releasedAt)).length;
      return {
        ...a,
        subjectCode: subj?.code ?? '',
        subjectTitle: subj?.title ?? '',
        departmentCode: dept?.code ?? '',
        sectionCode: sec?.code ?? null,
        submissionCount: subs.length,
        evaluatedCount: evaluated,
        attachment: getFileRef(db, a.attachmentFileId),
      };
    });
  return res.json({ items });
});

const createAssignmentSchema = z.object({
  classId: z.string().min(1),
  title: z.string().trim().min(3).max(140),
  instructions: z.string().trim().min(5).max(2000),
  dueAt: z.string().min(1),
  maxMarks: z.coerce.number().int().min(1).max(200),
  allowResubmit: z.boolean().default(true),
  allowLate: z.boolean().default(true),
});

lecturerRouter.post('/lecturer/assignments', (req: AuthedRequest, res) => {
  const parsed = createAssignmentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid assignment.' } });
  }
  const db = getDb();
  const cls = db.classOfferings.find((c) => c.id === parsed.data.classId && c.lecturerId === req.authUser!.id);
  if (!cls) return res.status(403).json({ error: { code: 'CLASS_FORBIDDEN', message: 'Select an assigned class.' } });
  const asg = {
    id: `asg-${crypto.randomUUID().slice(0, 8)}`,
    title: parsed.data.title,
    instructions: parsed.data.instructions,
    subjectId: cls.subjectId,
    departmentId: cls.departmentId,
    semester: cls.semester,
    sectionId: cls.sectionId,
    ownerId: req.authUser!.id,
    dueAt: new Date(parsed.data.dueAt).toISOString(),
    maxMarks: parsed.data.maxMarks,
    allowResubmit: parsed.data.allowResubmit,
    allowLate: parsed.data.allowLate,
    attachmentFileId: null,
    createdAt: new Date().toISOString(),
  };
  db.assignments.unshift(asg);
  addAudit(db, 'lecturer', req.authUser!.loginId, 'assignment.created', 'assignment', asg.id, asg.title);
  saveDb(db);
  return res.status(201).json({ assignment: asg });
});

lecturerRouter.get('/lecturer/assignments/:id/submissions', (req: AuthedRequest, res) => {
  const db = getDb();
  const asg = db.assignments.find((a) => a.id === req.params.id && a.ownerId === req.authUser!.id);
  if (!asg) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Assignment not found.' } });
  const submissions = db.submissions
    .filter((s) => s.assignmentId === asg.id && s.isCurrent)
    .map((s) => {
      const stu = db.users.find((u) => u.id === s.studentId);
      const ev = db.evaluations.find((e) => e.submissionId === s.id) ?? null;
      return {
        id: s.id,
        studentId: s.studentId,
        studentName: stu?.fullName ?? 'Student',
        studentUsn: stu?.loginId.toUpperCase() ?? '',
        note: s.note,
        submittedAt: s.submittedAt,
        isLate: s.isLate,
        file: getFileRef(db, s.fileId),
        evaluation: ev
          ? {
              ...ev,
              feedbackFile: getFileRef(db, ev.feedbackFileId),
            }
          : null,
      };
    });
  return res.json({ assignment: asg, submissions });
});

const evalSchema = z.object({
  marks: z.coerce.number().min(0).max(200),
  reward: z.string().trim().max(60).nullable().optional(),
  remarks: z.string().trim().max(1000).default(''),
  feedbackFileId: z.string().nullable().optional(),
  release: z.boolean().default(true),
});

lecturerRouter.post('/lecturer/submissions/:subId/evaluate', (req: AuthedRequest, res) => {
  const parsed = evalSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid marks or remarks.' } });
  }
  const db = getDb();
  const sub = db.submissions.find((s) => s.id === req.params.subId);
  if (!sub) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Submission not found.' } });
  const asg = db.assignments.find((a) => a.id === sub.assignmentId && a.ownerId === req.authUser!.id);
  if (!asg) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not your assignment.' } });
  if (parsed.data.marks > asg.maxMarks) {
    return res.status(400).json({ error: { code: 'INVALID_MARKS', message: `Marks cannot exceed ${asg.maxMarks}.` } });
  }
  const now = new Date().toISOString();
  let ev = db.evaluations.find((e) => e.submissionId === sub.id);
  if (!ev) {
    ev = {
      id: `eval-${crypto.randomUUID().slice(0, 8)}`,
      submissionId: sub.id,
      marks: parsed.data.marks,
      reward: parsed.data.reward || null,
      remarks: parsed.data.remarks,
      feedbackFileId: parsed.data.feedbackFileId ?? null,
      evaluatedBy: req.authUser!.id,
      evaluatedAt: now,
      releasedAt: parsed.data.release ? now : null,
    };
    db.evaluations.push(ev);
  } else {
    ev.marks = parsed.data.marks;
    ev.reward = parsed.data.reward || null;
    ev.remarks = parsed.data.remarks;
    if (parsed.data.feedbackFileId !== undefined) ev.feedbackFileId = parsed.data.feedbackFileId;
    ev.evaluatedAt = now;
    if (parsed.data.release) ev.releasedAt = now;
  }
  if (parsed.data.release) {
    pushNotification(
      db,
      sub.studentId,
      `Evaluation Released: ${asg.title}`,
      `Score: ${parsed.data.marks}/${asg.maxMarks}${parsed.data.reward ? ` · ${parsed.data.reward}` : ''}`,
      '/student/assignments',
    );
  }
  addAudit(db, 'lecturer', req.authUser!.loginId, 'submission.evaluated', 'submission', sub.id, `${parsed.data.marks}/${asg.maxMarks}`);
  saveDb(db);
  return res.json({ evaluation: ev });
});

lecturerRouter.get('/lecturer/tests', (req: AuthedRequest, res) => {
  const db = getDb();
  const items = db.tests
    .filter((t) => t.ownerId === req.authUser!.id)
    .map((t) => {
      const subj = db.subjects.find((s) => s.id === t.subjectId);
      const dept = db.departments.find((d) => d.id === t.departmentId);
      const sec = t.sectionId ? db.sections.find((s) => s.id === t.sectionId) : null;
      const attempts = db.testAttempts.filter((a) => a.testId === t.id && a.submittedAt);
      const avgPct = attempts.length
        ? Math.round(attempts.reduce((acc, a) => acc + (a.percentage ?? 0), 0) / attempts.length)
        : null;
      return {
        ...t,
        subjectCode: subj?.code ?? '',
        subjectTitle: subj?.title ?? '',
        departmentCode: dept?.code ?? '',
        sectionCode: sec?.code ?? null,
        attemptCount: attempts.length,
        averagePct: avgPct,
        totalMarks: t.questions.reduce((acc, q) => acc + q.marks, 0),
      };
    });
  return res.json({ items });
});

const createTestSchema = z.object({
  classId: z.string().min(1),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(500).default(''),
  durationMinutes: z.coerce.number().int().min(5).max(180),
  startsAt: z.string().min(1),
  endsAt: z.string().min(1),
  questions: z.array(
    z.object({
      prompt: z.string().trim().min(3),
      options: z.array(z.string().trim().min(1)).min(2).max(6),
      correctIndex: z.coerce.number().int().min(0),
      marks: z.coerce.number().int().min(1).max(20),
    }),
  ).min(1),
});

lecturerRouter.post('/lecturer/tests', (req: AuthedRequest, res) => {
  const parsed = createTestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid test configuration.' } });
  }
  const db = getDb();
  const cls = db.classOfferings.find((c) => c.id === parsed.data.classId && c.lecturerId === req.authUser!.id);
  if (!cls) return res.status(403).json({ error: { code: 'CLASS_FORBIDDEN', message: 'Select an assigned class.' } });
  const test = {
    id: `test-${crypto.randomUUID().slice(0, 8)}`,
    title: parsed.data.title,
    description: parsed.data.description,
    subjectId: cls.subjectId,
    departmentId: cls.departmentId,
    semester: cls.semester,
    sectionId: cls.sectionId,
    ownerId: req.authUser!.id,
    durationMinutes: parsed.data.durationMinutes,
    startsAt: new Date(parsed.data.startsAt).toISOString(),
    endsAt: new Date(parsed.data.endsAt).toISOString(),
    questions: parsed.data.questions.map((q, idx) => ({
      id: `q-${idx + 1}-${crypto.randomUUID().slice(0, 4)}`,
      prompt: q.prompt,
      options: q.options,
      correctIndex: Math.min(q.correctIndex, q.options.length - 1),
      marks: q.marks,
    })),
    createdAt: new Date().toISOString(),
  };
  db.tests.unshift(test);
  addAudit(db, 'lecturer', req.authUser!.loginId, 'test.created', 'test', test.id, test.title);
  saveDb(db);
  return res.status(201).json({ test });
});

lecturerRouter.get('/lecturer/announcements', (req: AuthedRequest, res) => {
  const db = getDb();
  return res.json({ items: db.announcements.filter((a) => a.scope === 'college' || a.authorId === req.authUser!.id) });
});

const lecAnnouncementSchema = z.object({
  classId: z.string().min(1, 'Select an assigned class.'),
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(140, 'Title must be 140 characters or fewer.'),
  body: z.string().trim().min(5, 'Message must be at least 5 characters.').max(1500, 'Message must be 1500 characters or fewer.'),
});

lecturerRouter.post('/lecturer/announcements', (req: AuthedRequest, res) => {
  const parsed = lecAnnouncementSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Check announcement fields.',
      },
    });
  }
  const db = getDb();
  const cls = db.classOfferings.find((c) => c.id === parsed.data.classId && c.lecturerId === req.authUser!.id);
  if (!cls) return res.status(403).json({ error: { code: 'CLASS_FORBIDDEN', message: 'Select an assigned class.' } });
  const dept = db.departments.find((d) => d.id === cls.departmentId);
  const sec = cls.sectionId ? db.sections.find((s) => s.id === cls.sectionId) : null;
  const subj = db.subjects.find((s) => s.id === cls.subjectId);
  const item = {
    id: `ann-${crypto.randomUUID().slice(0, 8)}`,
    title: parsed.data.title,
    body: parsed.data.body,
    scope: 'class' as const,
    departmentId: cls.departmentId,
    departmentCode: dept?.code ?? null,
    semester: cls.semester,
    sectionId: cls.sectionId,
    sectionCode: sec?.code ?? null,
    subjectId: cls.subjectId,
    subjectCode: subj?.code ?? null,
    authorId: req.authUser!.id,
    authorName: req.authUser!.fullName,
    authorRole: 'lecturer' as const,
    pinned: false,
    createdAt: new Date().toISOString(),
  };
  db.announcements.unshift(item);
  saveDb(db);
  return res.status(201).json({ announcement: item });
});

lecturerRouter.get('/lecturer/doubts', (req: AuthedRequest, res) => {
  const db = getDb();
  const mySubjects = new Set(db.classOfferings.filter((c) => c.lecturerId === req.authUser!.id).map((c) => c.subjectId));
  const items = db.doubts
    .filter((d) => mySubjects.has(d.subjectId))
    .map((d) => {
      const stu = db.users.find((u) => u.id === d.studentId);
      const subj = db.subjects.find((s) => s.id === d.subjectId);
      return {
        ...d,
        studentName: stu?.fullName ?? 'Student',
        studentUsn: stu?.loginId.toUpperCase() ?? '',
        subjectCode: subj?.code ?? '',
        subjectTitle: subj?.title ?? '',
      };
    });
  return res.json({ items });
});

lecturerRouter.post('/lecturer/doubts/:id/reply', (req: AuthedRequest, res) => {
  const body = String(req.body?.body ?? '').trim();
  const resolve = Boolean(req.body?.resolve ?? true);
  if (body.length < 3) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a reply of at least 3 characters.' } });
  }
  const db = getDb();
  const d = db.doubts.find((x) => x.id === req.params.id);
  if (!d) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Doubt not found.' } });
  d.replies.push({
    id: `rep-${crypto.randomUUID().slice(0, 8)}`,
    authorName: req.authUser!.fullName,
    authorRole: 'lecturer',
    body,
    createdAt: new Date().toISOString(),
  });
  if (resolve) d.resolved = true;
  d.updatedAt = new Date().toISOString();
  pushNotification(db, d.studentId, `Doubt Answered: ${d.title}`, `${req.authUser!.fullName} replied to your question.`, '/student/doubts');
  saveDb(db);
  return res.json({ doubt: d });
});

lecturerRouter.get('/lecturer/progress', (req: AuthedRequest, res) => {
  const db = getDb();
  const classId = String(req.query.classId ?? '');
  const cls = db.classOfferings.find((c) => c.id === classId && c.lecturerId === req.authUser!.id);
  if (!cls) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Class not found.' } });
  const enrolledStudents = db.enrollments.filter(
    (e) =>
      e.active &&
      e.departmentId === cls.departmentId &&
      e.semester === cls.semester &&
      (!cls.sectionId || e.sectionId === cls.sectionId),
  );
  const classAsgs = db.assignments.filter(
    (a) => a.departmentId === cls.departmentId && a.semester === cls.semester && a.subjectId === cls.subjectId,
  );
  const classTests = db.tests.filter(
    (t) => t.departmentId === cls.departmentId && t.semester === cls.semester && t.subjectId === cls.subjectId,
  );

  const rows = enrolledStudents.map((e) => {
    const stu = db.users.find((u) => u.id === e.studentId);
    const sec = db.sections.find((s) => s.id === e.sectionId);
    const submittedCount = classAsgs.filter((a) =>
      db.submissions.some((s) => s.assignmentId === a.id && s.studentId === e.studentId && s.isCurrent),
    ).length;
    const completedTests = classTests.filter((t) =>
      db.testAttempts.some((att) => att.testId === t.id && att.studentId === e.studentId && att.submittedAt),
    );
    const testAvg = completedTests.length
      ? Math.round(
          completedTests.reduce((acc, t) => {
            const att = db.testAttempts.find((x) => x.testId === t.id && x.studentId === e.studentId);
            return acc + (att?.percentage ?? 0);
          }, 0) / completedTests.length,
        )
      : null;
    return {
      studentId: e.studentId,
      fullName: stu?.fullName ?? '',
      usn: stu?.loginId.toUpperCase() ?? '',
      sectionCode: sec?.code ?? '',
      submittedAssignments: submittedCount,
      totalAssignments: classAsgs.length,
      completedTests: completedTests.length,
      totalTests: classTests.length,
      averageTestPct: testAvg,
    };
  });
  return res.json({ students: rows });
});
