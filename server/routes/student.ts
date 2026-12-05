import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { addAudit, getDb, getFileRef, pushNotification, saveDb } from '../store.ts';
import { type AuthedRequest, requirePasswordChanged, requireRole } from '../middleware.ts';
import { deriveAssignmentBucket, gradeTestAttempt } from '../../src/shared/rules.ts';
import type { StudentAssignment, StudentTestItem } from '../../src/shared/types.ts';

export const studentRouter = Router();

studentRouter.use('/student', requireRole('student'), requirePasswordChanged);

function getActiveEnrollment(studentId: string) {
  const db = getDb();
  return db.enrollments.find((e) => e.studentId === studentId && e.active) ?? null;
}

function matchesScope(
  enr: ReturnType<typeof getActiveEnrollment>,
  item: { departmentId: string; semester: number; sectionId: string | null },
) {
  if (!enr) return false;
  if (item.departmentId !== enr.departmentId) return false;
  if (item.semester !== enr.semester) return false;
  if (item.sectionId && item.sectionId !== enr.sectionId) return false;
  return true;
}

function mapStudentAssignments(studentId: string): StudentAssignment[] {
  const db = getDb();
  const enr = getActiveEnrollment(studentId);
  if (!enr) return [];
  return db.assignments
    .filter((a) => matchesScope(enr, a))
    .map((a) => {
      const sub = db.submissions.find((s) => s.assignmentId === a.id && s.studentId === studentId && s.isCurrent) ?? null;
      const ev = sub ? db.evaluations.find((e) => e.submissionId === sub.id && e.releasedAt) ?? null : null;
      const subj = db.subjects.find((s) => s.id === a.subjectId);
      const dept = db.departments.find((d) => d.id === a.departmentId);
      const sec = a.sectionId ? db.sections.find((s) => s.id === a.sectionId) : null;
      const lec = db.users.find((u) => u.id === a.ownerId);
      return {
        id: a.id,
        title: a.title,
        instructions: a.instructions,
        subjectId: a.subjectId,
        subjectCode: subj?.code ?? '',
        subjectTitle: subj?.title ?? '',
        departmentCode: dept?.code ?? '',
        semester: a.semester,
        sectionCode: sec?.code ?? null,
        dueAt: a.dueAt,
        maxMarks: a.maxMarks,
        allowResubmit: a.allowResubmit,
        allowLate: a.allowLate,
        lecturerName: lec?.fullName ?? 'Lecturer',
        bucket: deriveAssignmentBucket(a.dueAt, Boolean(sub)),
        attachment: getFileRef(db, a.attachmentFileId),
        submission: sub
          ? {
              id: sub.id,
              note: sub.note,
              submittedAt: sub.submittedAt,
              isLate: sub.isLate,
              file: getFileRef(db, sub.fileId),
            }
          : null,
        evaluation: ev
          ? {
              marks: ev.marks,
              reward: ev.reward,
              remarks: ev.remarks,
              evaluatedAt: ev.evaluatedAt,
              feedbackFileId: ev.feedbackFileId,
              feedbackFile: getFileRef(db, ev.feedbackFileId),
            }
          : null,
      };
    })
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

function mapStudentTests(studentId: string): StudentTestItem[] {
  const db = getDb();
  const enr = getActiveEnrollment(studentId);
  if (!enr) return [];
  const now = Date.now();
  return db.tests
    .filter((t) => matchesScope(enr, t))
    .map((t) => {
      const subj = db.subjects.find((s) => s.id === t.subjectId);
      const dept = db.departments.find((d) => d.id === t.departmentId);
      const sec = t.sectionId ? db.sections.find((s) => s.id === t.sectionId) : null;
      const lec = db.users.find((u) => u.id === t.ownerId);
      const attempt = db.testAttempts.find((a) => a.testId === t.id && a.studentId === studentId) ?? null;
      const startMs = Date.parse(t.startsAt);
      const endMs = Date.parse(t.endsAt);
      let status: StudentTestItem['status'] = 'open';
      if (attempt?.submittedAt) status = 'completed';
      else if (attempt) status = 'in_progress';
      else if (now < startMs) status = 'upcoming';
      else if (now > endMs) status = 'closed';

      const totalMarks = t.questions.reduce((acc, q) => acc + q.marks, 0);
      return {
        id: t.id,
        title: t.title,
        description: t.description,
        subjectId: t.subjectId,
        subjectCode: subj?.code ?? '',
        subjectTitle: subj?.title ?? '',
        departmentCode: dept?.code ?? '',
        semester: t.semester,
        sectionCode: sec?.code ?? null,
        durationMinutes: t.durationMinutes,
        startsAt: t.startsAt,
        endsAt: t.endsAt,
        totalMarks,
        questionCount: t.questions.length,
        lecturerName: lec?.fullName ?? 'Lecturer',
        status,
        attempt: attempt
          ? {
              id: attempt.id,
              startedAt: attempt.startedAt,
              submittedAt: attempt.submittedAt,
              answers: attempt.answers,
              score: attempt.score,
              percentage: attempt.percentage,
            }
          : null,
        questions: t.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          options: q.options,
          marks: q.marks,
          ...(attempt?.submittedAt ? { correctIndex: q.correctIndex } : {}),
        })),
      };
    });
}

studentRouter.get('/student/subjects', (req: AuthedRequest, res) => {
  const db = getDb();
  const enr = getActiveEnrollment(req.authUser!.id);
  if (!enr) return res.json({ subjects: [] });
  const subjects = db.subjects.filter(
    (s) => s.active && s.departmentId === enr.departmentId && s.semester === enr.semester,
  );
  return res.json({ subjects });
});

studentRouter.get('/student/dashboard', (req: AuthedRequest, res) => {
  const db = getDb();
  const enr = getActiveEnrollment(req.authUser!.id);
  const assignments = mapStudentAssignments(req.authUser!.id);
  const tests = mapStudentTests(req.authUser!.id);
  const announcements = db.announcements
    .filter((a) => {
      if (a.scope === 'college') return true;
      if (!enr) return false;
      if (a.scope === 'department') return a.departmentId === enr.departmentId;
      return a.departmentId === enr.departmentId && a.semester === enr.semester && (!a.sectionId || a.sectionId === enr.sectionId);
    })
    .slice(0, 5);
  const cutoffMs = Date.now() - 86_400_000;
  const upcomingEvents = db.calendarEvents
    .filter((ev) => {
      if (ev.departmentId && (!enr || ev.departmentId !== enr.departmentId)) return false;
      if (ev.semester && (!enr || ev.semester !== enr.semester)) return false;
      return Date.parse(ev.startsAt) >= cutoffMs;
    })
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .slice(0, 5);

  return res.json({
    counts: {
      pendingAssignments: assignments.filter((a) => a.bucket === 'given' || a.bucket === 'overdue').length,
      overdueAssignments: assignments.filter((a) => a.bucket === 'overdue').length,
      openTests: tests.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
      completedTests: tests.filter((t) => t.status === 'completed').length,
      savedResources: db.bookmarks.filter((b) => b.userId === req.authUser!.id).length,
    },
    assignments: assignments.slice(0, 5),
    tests: tests.slice(0, 4),
    announcements,
    upcomingEvents,
  });
});

studentRouter.get('/student/assignments', (req: AuthedRequest, res) => {
  return res.json({ items: mapStudentAssignments(req.authUser!.id) });
});

const submitAssignmentSchema = z.object({
  note: z.string().trim().max(1000).default(''),
  fileId: z.string().nullable().optional(),
});

studentRouter.post('/student/assignments/:id/submit', (req: AuthedRequest, res) => {
  const parsed = submitAssignmentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid submission data.' } });
  }
  const db = getDb();
  const enr = getActiveEnrollment(req.authUser!.id);
  const asg = db.assignments.find((a) => a.id === req.params.id);
  if (!asg || !matchesScope(enr, asg)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Assignment not found for your class.' } });
  }
  const existing = db.submissions.find((s) => s.assignmentId === asg.id && s.studentId === req.authUser!.id && s.isCurrent);
  if (existing && !asg.allowResubmit) {
    return res.status(409).json({ error: { code: 'RESUBMIT_DISABLED', message: 'Resubmission is disabled for this assignment.' } });
  }
  const isLate = Date.now() > Date.parse(asg.dueAt);
  if (isLate && !asg.allowLate) {
    return res.status(409).json({ error: { code: 'LATE_DISABLED', message: 'Deadline passed and late submissions are closed.' } });
  }
  if (!parsed.data.note && !parsed.data.fileId) {
    return res.status(400).json({ error: { code: 'EMPTY_SUBMISSION', message: 'Attach a file or enter submission notes.' } });
  }
  if (existing) existing.isCurrent = false;
  db.submissions.push({
    id: `subm-${crypto.randomUUID().slice(0, 8)}`,
    assignmentId: asg.id,
    studentId: req.authUser!.id,
    note: parsed.data.note,
    fileId: parsed.data.fileId ?? null,
    submittedAt: new Date().toISOString(),
    isLate,
    isCurrent: true,
  });
  pushNotification(
    db,
    asg.ownerId,
    `New Submission: ${asg.title}`,
    `${req.authUser!.fullName} (${req.authUser!.loginId.toUpperCase()}) submitted work.`,
    '/lecturer/assignments',
  );
  addAudit(db, 'student', req.authUser!.loginId, 'assignment.submitted', 'assignment', asg.id, asg.title);
  saveDb(db);
  return res.status(201).json({ ok: true });
});

studentRouter.get('/student/tests', (req: AuthedRequest, res) => {
  return res.json({ items: mapStudentTests(req.authUser!.id) });
});

studentRouter.post('/student/tests/:id/start', (req: AuthedRequest, res) => {
  const db = getDb();
  const enr = getActiveEnrollment(req.authUser!.id);
  const test = db.tests.find((t) => t.id === req.params.id);
  if (!test || !matchesScope(enr, test)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Test not found for your class.' } });
  }
  const now = Date.now();
  if (now < Date.parse(test.startsAt) || now > Date.parse(test.endsAt)) {
    return res.status(409).json({ error: { code: 'TEST_CLOSED', message: 'This test is outside its scheduled window.' } });
  }
  let attempt = db.testAttempts.find((a) => a.testId === test.id && a.studentId === req.authUser!.id);
  if (!attempt) {
    attempt = {
      id: `att-${crypto.randomUUID().slice(0, 8)}`,
      testId: test.id,
      studentId: req.authUser!.id,
      startedAt: new Date().toISOString(),
      submittedAt: null,
      answers: {},
      score: null,
      totalMarks: null,
      percentage: null,
    };
    db.testAttempts.push(attempt);
    saveDb(db);
  }
  return res.json({ attempt });
});

studentRouter.put('/student/tests/:id/attempt', (req: AuthedRequest, res) => {
  const db = getDb();
  const attempt = db.testAttempts.find((a) => a.testId === req.params.id && a.studentId === req.authUser!.id);
  if (!attempt || attempt.submittedAt) {
    return res.status(404).json({ error: { code: 'NO_ACTIVE_ATTEMPT', message: 'No active test attempt found.' } });
  }
  const answers = req.body?.answers;
  if (answers && typeof answers === 'object') {
    attempt.answers = answers;
    saveDb(db);
  }
  return res.json({ attempt });
});

studentRouter.post('/student/tests/:id/submit', (req: AuthedRequest, res) => {
  const db = getDb();
  const test = db.tests.find((t) => t.id === req.params.id);
  const attempt = db.testAttempts.find((a) => a.testId === req.params.id && a.studentId === req.authUser!.id);
  if (!test || !attempt) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Test attempt not found.' } });
  }
  if (attempt.submittedAt) {
    return res.json({ attempt });
  }
  const incoming = req.body?.answers;
  if (incoming && typeof incoming === 'object') {
    attempt.answers = incoming;
  }
  const graded = gradeTestAttempt(test.questions, attempt.answers);
  attempt.score = graded.score;
  attempt.totalMarks = graded.totalMarks;
  attempt.percentage = graded.percentage;
  attempt.submittedAt = new Date().toISOString();
  addAudit(db, 'student', req.authUser!.loginId, 'test.submitted', 'test', test.id, `Scored ${graded.score}/${graded.totalMarks}`);
  saveDb(db);
  return res.json({ attempt });
});

studentRouter.get('/student/resources', (req: AuthedRequest, res) => {
  const db = getDb();
  const enr = getActiveEnrollment(req.authUser!.id);
  if (!enr) return res.json({ items: [] });
  const savedIds = new Set(db.bookmarks.filter((b) => b.userId === req.authUser!.id).map((b) => b.resourceId));
  const items = db.resources
    .filter((r) => matchesScope(enr, r))
    .map((r) => {
      const subj = db.subjects.find((s) => s.id === r.subjectId);
      const dept = db.departments.find((d) => d.id === r.departmentId);
      const sec = r.sectionId ? db.sections.find((s) => s.id === r.sectionId) : null;
      const author = db.users.find((u) => u.id === r.authorId);
      return {
        id: r.id,
        kind: r.kind,
        title: r.title,
        description: r.description,
        subjectId: r.subjectId,
        subjectCode: subj?.code ?? '',
        subjectTitle: subj?.title ?? '',
        departmentCode: dept?.code ?? '',
        semester: r.semester,
        sectionCode: sec?.code ?? null,
        academicYear: r.academicYear,
        unit: r.unit,
        videoUrl: r.videoUrl,
        file: getFileRef(db, r.fileId),
        authorName: author?.fullName ?? 'Lecturer',
        createdAt: r.createdAt,
        bookmarked: savedIds.has(r.id),
      };
    });
  return res.json({ items });
});

studentRouter.post('/student/bookmarks/:resourceId', (req: AuthedRequest, res) => {
  const db = getDb();
  const idx = db.bookmarks.findIndex((b) => b.userId === req.authUser!.id && b.resourceId === req.params.resourceId);
  let bookmarked = false;
  if (idx >= 0) {
    db.bookmarks.splice(idx, 1);
  } else {
    db.bookmarks.push({ userId: req.authUser!.id, resourceId: req.params.resourceId });
    bookmarked = true;
  }
  saveDb(db);
  return res.json({ bookmarked });
});

studentRouter.get('/student/calendar', (req: AuthedRequest, res) => {
  const db = getDb();
  const enr = getActiveEnrollment(req.authUser!.id);
  const events = db.calendarEvents.filter((ev) => {
    if (ev.departmentId && (!enr || ev.departmentId !== enr.departmentId)) return false;
    if (ev.semester && (!enr || ev.semester !== enr.semester)) return false;
    return true;
  });
  // Also include assignment deadlines and test windows for this student
  const assignments = mapStudentAssignments(req.authUser!.id).map((a) => ({
    id: `cal-asg-${a.id}`,
    title: `Due: ${a.title} (${a.subjectCode})`,
    category: 'deadline' as const,
    startsAt: a.dueAt,
    endsAt: a.dueAt,
    location: 'JAMS Connect Submissions',
    description: a.instructions,
    departmentCode: a.departmentCode,
    semester: a.semester,
  }));
  return res.json({
    events: [...events, ...assignments].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
  });
});

studentRouter.get('/student/progress', (req: AuthedRequest, res) => {
  const db = getDb();
  const enr = getActiveEnrollment(req.authUser!.id);
  if (!enr) return res.json({ subjects: [], summary: { averageAssignmentPct: 0, averageTestPct: 0, submittedCount: 0, totalAssignments: 0 } });
  const subjects = db.subjects.filter((s) => s.active && s.departmentId === enr.departmentId && s.semester === enr.semester);
  const assignments = mapStudentAssignments(req.authUser!.id);
  const tests = mapStudentTests(req.authUser!.id);

  const bySubject = subjects.map((s) => {
    const sAsgs = assignments.filter((a) => a.subjectId === s.id);
    const sSubs = sAsgs.filter((a) => Boolean(a.submission));
    const sEvals = sAsgs.filter((a) => a.evaluation && a.evaluation.marks !== null);
    const asgAvg = sEvals.length
      ? Math.round(sEvals.reduce((acc, a) => acc + ((a.evaluation!.marks! / Math.max(1, a.maxMarks)) * 100), 0) / sEvals.length)
      : null;
    const sTests = tests.filter((t) => t.subjectId === s.id && t.attempt?.submittedAt);
    const testAvg = sTests.length
      ? Math.round(sTests.reduce((acc, t) => acc + (t.attempt?.percentage ?? 0), 0) / sTests.length)
      : null;
    return {
      subjectId: s.id,
      subjectCode: s.code,
      subjectTitle: s.title,
      submittedAssignments: sSubs.length,
      totalAssignments: sAsgs.length,
      averageAssignmentPct: asgAvg,
      completedTests: sTests.length,
      averageTestPct: testAvg,
    };
  });

  const evalsAll = assignments.filter((a) => a.evaluation?.marks != null);
  const testsAll = tests.filter((t) => t.attempt?.submittedAt);
  return res.json({
    subjects: bySubject,
    summary: {
      submittedCount: assignments.filter((a) => Boolean(a.submission)).length,
      totalAssignments: assignments.length,
      averageAssignmentPct: evalsAll.length
        ? Math.round(evalsAll.reduce((acc, a) => acc + ((a.evaluation!.marks! / Math.max(1, a.maxMarks)) * 100), 0) / evalsAll.length)
        : 0,
      averageTestPct: testsAll.length
        ? Math.round(testsAll.reduce((acc, t) => acc + (t.attempt?.percentage ?? 0), 0) / testsAll.length)
        : 0,
    },
  });
});

studentRouter.get('/student/announcements', (req: AuthedRequest, res) => {
  const db = getDb();
  const enr = getActiveEnrollment(req.authUser!.id);
  const items = db.announcements.filter((a) => {
    if (a.scope === 'college') return true;
    if (!enr) return false;
    if (a.scope === 'department') return a.departmentId === enr.departmentId;
    return a.departmentId === enr.departmentId && a.semester === enr.semester && (!a.sectionId || a.sectionId === enr.sectionId);
  });
  return res.json({ items });
});

studentRouter.get('/student/doubts', (req: AuthedRequest, res) => {
  const db = getDb();
  const items = db.doubts
    .filter((d) => d.studentId === req.authUser!.id)
    .map((d) => {
      const subj = db.subjects.find((s) => s.id === d.subjectId);
      return {
        ...d,
        studentName: req.authUser!.fullName,
        studentUsn: req.authUser!.loginId.toUpperCase(),
        subjectCode: subj?.code ?? '',
        subjectTitle: subj?.title ?? '',
      };
    });
  return res.json({ items });
});

const doubtSchema = z.object({
  subjectId: z.string().min(1),
  unit: z.string().trim().min(1).max(80),
  title: z.string().trim().min(4).max(140),
  question: z.string().trim().min(6).max(1500),
});

studentRouter.post('/student/doubts', (req: AuthedRequest, res) => {
  const parsed = doubtSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Fill in all doubt fields.' } });
  }
  const db = getDb();
  const subj = db.subjects.find((s) => s.id === parsed.data.subjectId);
  if (!subj) {
    return res.status(400).json({ error: { code: 'INVALID_SUBJECT', message: 'Selected subject not found.' } });
  }
  const now = new Date().toISOString();
  const doubt = {
    id: `dbt-${crypto.randomUUID().slice(0, 8)}`,
    studentId: req.authUser!.id,
    subjectId: subj.id,
    unit: parsed.data.unit,
    title: parsed.data.title,
    question: parsed.data.question,
    resolved: false,
    createdAt: now,
    updatedAt: now,
    replies: [],
  };
  db.doubts.unshift(doubt);
  saveDb(db);
  return res.status(201).json({ doubt });
});

studentRouter.delete('/student/doubts/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  const idx = db.doubts.findIndex((d) => d.id === req.params.id && d.studentId === req.authUser!.id);
  if (idx < 0) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Doubt not found.' } });
  if (db.doubts[idx].replies.length > 0) {
    return res.status(409).json({ error: { code: 'ALREADY_ANSWERED', message: 'Cannot delete a doubt after a lecturer has replied.' } });
  }
  db.doubts.splice(idx, 1);
  saveDb(db);
  return res.json({ ok: true });
});
