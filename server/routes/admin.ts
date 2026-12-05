import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { addAudit, getDb, pushNotification, saveDb } from '../store.ts';
import { generateTempPassword, hashPassword } from '../crypto.ts';
import { type AuthedRequest, requirePasswordChanged, requireRole } from '../middleware.ts';
import { toUserSummary } from '../serializers.ts';
import { isValidSemesterForYear, semestersForYear } from '../../src/shared/rules.ts';

export const adminRouter = Router();

adminRouter.use('/admin', requireRole('admin'), requirePasswordChanged);

adminRouter.get('/admin/dashboard', (_req, res) => {
  const db = getDb();
  const students = db.users.filter((u) => u.role === 'student');
  const lecturers = db.users.filter((u) => u.role === 'lecturer');
  return res.json({
    counts: {
      activeStudents: students.filter((u) => u.status === 'active').length,
      activeLecturers: lecturers.filter((u) => u.status === 'active').length,
      pendingLecturers: lecturers.filter((u) => u.status === 'pending').length,
      pendingPasswordResets: db.passwordResets.filter((r) => r.status === 'pending').length,
      departments: db.departments.filter((d) => d.active).length,
      subjects: db.subjects.filter((s) => s.active).length,
      assignments: db.assignments.length,
      tests: db.tests.length,
    },
    recentAudit: db.auditLogs.slice(0, 8),
  });
});

adminRouter.get('/admin/academic', (_req, res) => {
  const db = getDb();
  const offerings = db.classOfferings.map((c) => {
    const subj = db.subjects.find((s) => s.id === c.subjectId);
    const dept = db.departments.find((d) => d.id === c.departmentId);
    const sec = c.sectionId ? db.sections.find((s) => s.id === c.sectionId) : null;
    const lec = db.users.find((u) => u.id === c.lecturerId);
    return {
      id: c.id,
      subjectId: c.subjectId,
      subjectCode: subj?.code ?? '',
      subjectTitle: subj?.title ?? '',
      departmentId: c.departmentId,
      departmentCode: dept?.code ?? '',
      semester: c.semester,
      sectionId: c.sectionId,
      sectionCode: sec?.code ?? null,
      lecturerId: c.lecturerId,
      lecturerName: lec?.fullName ?? '',
      academicYear: c.academicYear,
    };
  });
  return res.json({
    academicYear: db.academicYear,
    departments: db.departments,
    sections: db.sections,
    subjects: db.subjects,
    offerings,
  });
});

adminRouter.post('/admin/departments', (req: AuthedRequest, res) => {
  const code = String(req.body?.code ?? '').trim().toUpperCase();
  const name = String(req.body?.name ?? '').trim();
  if (code.length < 2 || code.length > 10 || name.length < 3) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter department code (2–10 chars) and full name.' } });
  }
  const db = getDb();
  if (db.departments.some((d) => d.code.toUpperCase() === code)) {
    return res.status(409).json({ error: { code: 'DUPLICATE_DEPT', message: 'Department code already exists.' } });
  }
  const dept = { id: `dept-${code.toLowerCase()}`, code, name, active: true };
  db.departments.push(dept);
  addAudit(db, 'admin', req.authUser!.loginId, 'department.created', 'department', dept.id, `${code} — ${name}`);
  saveDb(db);
  return res.status(201).json({ department: dept });
});

adminRouter.post('/admin/sections', (req: AuthedRequest, res) => {
  const code = String(req.body?.code ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{1,3}$/.test(code)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a section code (1–3 letters/numbers).' } });
  }
  const db = getDb();
  if (db.sections.some((s) => s.code.toUpperCase() === code)) {
    return res.status(409).json({ error: { code: 'DUPLICATE_SECTION', message: 'Section already exists.' } });
  }
  const sec = { id: `sec-${code.toLowerCase()}`, code, active: true };
  db.sections.push(sec);
  addAudit(db, 'admin', req.authUser!.loginId, 'section.created', 'section', sec.id, `Section ${code}`);
  saveDb(db);
  return res.status(201).json({ section: sec });
});

const subjectSchema = z.object({
  code: z.string().trim().min(3).max(16),
  title: z.string().trim().min(3).max(100),
  departmentId: z.string().min(1),
  semester: z.coerce.number().int().min(1).max(8),
});

adminRouter.post('/admin/subjects', (req: AuthedRequest, res) => {
  const parsed = subjectSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Check subject code, title, department, and semester.' } });
  }
  const db = getDb();
  const dept = db.departments.find((d) => d.id === parsed.data.departmentId);
  if (!dept) return res.status(400).json({ error: { code: 'INVALID_DEPT', message: 'Department not found.' } });
  const code = parsed.data.code.toUpperCase();
  if (db.subjects.some((s) => s.code === code)) {
    return res.status(409).json({ error: { code: 'DUPLICATE_SUBJECT', message: 'Subject code already exists.' } });
  }
  const subject = {
    id: `sub-${crypto.randomUUID().slice(0, 6)}`,
    code,
    title: parsed.data.title,
    departmentId: dept.id,
    departmentCode: dept.code,
    semester: parsed.data.semester,
    active: true,
  };
  db.subjects.push(subject);
  addAudit(db, 'admin', req.authUser!.loginId, 'subject.created', 'subject', subject.id, `${code} · ${subject.title}`);
  saveDb(db);
  return res.status(201).json({ subject });
});

const classAssignSchema = z.object({
  lecturerId: z.string().min(1),
  subjectId: z.string().min(1),
  sectionId: z.string().nullable().optional(),
});

adminRouter.post('/admin/class-assignments', (req: AuthedRequest, res) => {
  const parsed = classAssignSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Select a lecturer and subject.' } });
  }
  const db = getDb();
  const lec = db.users.find((u) => u.id === parsed.data.lecturerId && u.role === 'lecturer' && u.status === 'active');
  const subj = db.subjects.find((s) => s.id === parsed.data.subjectId);
  if (!lec || !subj) {
    return res.status(400).json({ error: { code: 'INVALID_ASSIGNMENT', message: 'Choose an active lecturer and valid subject.' } });
  }
  const sectionId = parsed.data.sectionId || null;
  const offering = {
    id: `cls-${crypto.randomUUID().slice(0, 8)}`,
    subjectId: subj.id,
    departmentId: subj.departmentId,
    semester: subj.semester,
    sectionId,
    lecturerId: lec.id,
    academicYear: db.academicYear,
  };
  db.classOfferings.push(offering);
  addAudit(db, 'admin', req.authUser!.loginId, 'class.assigned', 'class', offering.id, `${lec.fullName} -> ${subj.code}`);
  saveDb(db);
  return res.status(201).json({ offering });
});

adminRouter.get('/admin/students', (_req, res) => {
  const db = getDb();
  const students = db.users
    .filter((u) => u.role === 'student')
    .map((u) => toUserSummary(db, u));
  return res.json({ students });
});

const moveStudentSchema = z.object({
  department: z.string().min(1),
  section: z.string().min(1),
  studyYear: z.coerce.number().int().min(1).max(4),
  semester: z.coerce.number().int().min(1).max(8),
  reason: z.string().trim().min(3).max(200),
});

adminRouter.post('/admin/students/:id/move', (req: AuthedRequest, res) => {
  const parsed = moveStudentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid class change payload.' } });
  }
  const v = parsed.data;
  if (!isValidSemesterForYear(v.studyYear, v.semester)) {
    return res.status(400).json({ error: { code: 'INVALID_SEMESTER', message: `Semester ${v.semester} does not match Year ${v.studyYear}.` } });
  }
  const db = getDb();
  const student = db.users.find((u) => u.id === req.params.id && u.role === 'student');
  if (!student) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Student not found.' } });
  const dept = db.departments.find((d) => d.active && d.code === v.department);
  const sec = db.sections.find((s) => s.active && s.code === v.section);
  if (!dept || !sec) return res.status(400).json({ error: { code: 'INVALID_SCOPE', message: 'Department or section unavailable.' } });

  for (const enr of db.enrollments) {
    if (enr.studentId === student.id && enr.active) enr.active = false;
  }
  db.enrollments.push({
    id: `enr-${crypto.randomUUID().slice(0, 8)}`,
    studentId: student.id,
    departmentId: dept.id,
    studyYear: v.studyYear,
    semester: v.semester,
    sectionId: sec.id,
    academicYear: db.academicYear,
    active: true,
    reason: v.reason,
    createdAt: new Date().toISOString(),
  });
  pushNotification(
    db,
    student.id,
    'Class Enrollment Updated',
    `You are now enrolled in ${dept.code} · Semester ${v.semester} · Section ${sec.code}.`,
    '/student',
  );
  addAudit(db, 'admin', req.authUser!.loginId, 'student.moved', 'user', student.id, `${student.loginId} -> ${dept.code} Sem ${v.semester} Sec ${sec.code}`);
  saveDb(db);
  return res.json({ student: toUserSummary(db, student) });
});

adminRouter.post('/admin/students/:id/status', (req: AuthedRequest, res) => {
  const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
  const db = getDb();
  const student = db.users.find((u) => u.id === req.params.id && u.role === 'student');
  if (!student) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Student not found.' } });
  student.status = status;
  student.updatedAt = new Date().toISOString();
  addAudit(db, 'admin', req.authUser!.loginId, 'student.status', 'user', student.id, `${student.loginId} -> ${status}`);
  saveDb(db);
  return res.json({ student: toUserSummary(db, student) });
});

adminRouter.post('/admin/students/rollover-preview', (req, res) => {
  const fromSemester = Number(req.body?.fromSemester);
  if (!Number.isInteger(fromSemester) || fromSemester < 1 || fromSemester > 7) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose a source semester between 1 and 7.' } });
  }
  const db = getDb();
  const affected = db.enrollments.filter((e) => e.active && e.semester === fromSemester);
  const toSemester = fromSemester + 1;
  const toYear = Math.ceil(toSemester / 2);
  return res.json({
    fromSemester,
    toSemester,
    toYear,
    eligibleCount: affected.length,
    students: affected.map((e) => {
      const u = db.users.find((x) => x.id === e.studentId);
      const dept = db.departments.find((d) => d.id === e.departmentId);
      const sec = db.sections.find((s) => s.id === e.sectionId);
      return { id: e.studentId, name: u?.fullName ?? '', usn: u?.loginId.toUpperCase() ?? '', department: dept?.code ?? '', section: sec?.code ?? '' };
    }),
  });
});

adminRouter.post('/admin/students/rollover', (req: AuthedRequest, res) => {
  const fromSemester = Number(req.body?.fromSemester);
  if (!Number.isInteger(fromSemester) || fromSemester < 1 || fromSemester > 7) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose a source semester between 1 and 7.' } });
  }
  const toSemester = fromSemester + 1;
  const toYear = Math.ceil(toSemester / 2);
  if (!semestersForYear(toYear).includes(toSemester)) {
    return res.status(400).json({ error: { code: 'INVALID_SEMESTER', message: 'Target semester is invalid.' } });
  }
  const db = getDb();
  const affected = db.enrollments.filter((e) => e.active && e.semester === fromSemester);
  for (const oldEnr of affected) {
    oldEnr.active = false;
    db.enrollments.push({
      id: `enr-${crypto.randomUUID().slice(0, 8)}`,
      studentId: oldEnr.studentId,
      departmentId: oldEnr.departmentId,
      studyYear: toYear,
      semester: toSemester,
      sectionId: oldEnr.sectionId,
      academicYear: db.academicYear,
      active: true,
      reason: `Bulk rollover Sem ${fromSemester} -> Sem ${toSemester}`,
      createdAt: new Date().toISOString(),
    });
  }
  addAudit(db, 'admin', req.authUser!.loginId, 'academic.rollover', 'semester', String(fromSemester), `Promoted ${affected.length} students to Sem ${toSemester}`);
  saveDb(db);
  return res.json({ promotedCount: affected.length, toSemester, toYear });
});

adminRouter.get('/admin/lecturers', (_req, res) => {
  const db = getDb();
  const lecturers = db.users
    .filter((u) => u.role === 'lecturer')
    .map((u) => {
      const lp = db.lecturerProfiles.find((x) => x.userId === u.id);
      const dept = lp ? db.departments.find((d) => d.id === lp.departmentId) : null;
      return {
        id: u.id,
        employeeId: u.loginId.toUpperCase(),
        name: u.fullName,
        email: u.email,
        mobile: u.mobile,
        status: u.status,
        department: dept?.code ?? '',
        designation: lp?.designation ?? '',
        rejectionReason: u.rejectionReason,
        createdAt: u.createdAt,
      };
    });
  return res.json({ lecturers });
});

adminRouter.post('/admin/lecturers/:id/verify', (req: AuthedRequest, res) => {
  const action = req.body?.action === 'reject' ? 'reject' : 'approve';
  const reason = String(req.body?.reason ?? '').trim();
  const db = getDb();
  const lec = db.users.find((u) => u.id === req.params.id && u.role === 'lecturer');
  if (!lec) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Lecturer not found.' } });
  if (action === 'approve') {
    lec.status = 'active';
    lec.rejectionReason = null;
    addAudit(db, 'admin', req.authUser!.loginId, 'lecturer.approved', 'user', lec.id, lec.loginId);
  } else {
    if (reason.length < 3) return res.status(400).json({ error: { code: 'REASON_REQUIRED', message: 'Provide a rejection reason.' } });
    lec.status = 'rejected';
    lec.rejectionReason = reason;
    addAudit(db, 'admin', req.authUser!.loginId, 'lecturer.rejected', 'user', lec.id, `${lec.loginId}: ${reason}`);
  }
  lec.updatedAt = new Date().toISOString();
  saveDb(db);
  return res.json({ ok: true });
});

adminRouter.post('/admin/lecturers/:id/status', (req: AuthedRequest, res) => {
  const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
  const db = getDb();
  const lec = db.users.find((u) => u.id === req.params.id && u.role === 'lecturer');
  if (!lec) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Lecturer not found.' } });
  lec.status = status;
  lec.updatedAt = new Date().toISOString();
  addAudit(db, 'admin', req.authUser!.loginId, 'lecturer.status', 'user', lec.id, `${lec.loginId} -> ${status}`);
  saveDb(db);
  return res.json({ ok: true });
});

adminRouter.get('/admin/password-resets', (_req, res) => {
  const db = getDb();
  return res.json({ requests: db.passwordResets });
});

adminRouter.post('/admin/password-resets/:id/issue', (req: AuthedRequest, res) => {
  const db = getDb();
  const pr = db.passwordResets.find((r) => r.id === req.params.id);
  if (!pr || pr.status !== 'pending') {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Pending password reset request not found.' } });
  }
  const target = db.users.find((u) => u.role === pr.role && u.loginId === pr.loginId);
  if (!target) {
    return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'User account no longer exists.' } });
  }
  const tempPassword = generateTempPassword(16);
  const now = new Date().toISOString();
  target.passwordHash = hashPassword(tempPassword);
  target.mustChangePassword = true;
  target.tempPasswordExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  target.tempPasswordUsedAt = null;
  target.updatedAt = now;
  // Revoke existing sessions
  for (const s of db.sessions) {
    if (s.userId === target.id && !s.revokedAt) s.revokedAt = now;
  }
  pr.status = 'issued';
  pr.resolvedAt = now;
  pr.resolvedBy = req.authUser!.loginId;
  addAudit(db, 'admin', req.authUser!.loginId, 'password_reset.issued', 'user', target.id, `Issued 24h temp password for ${target.loginId}`);
  saveDb(db);
  return res.json({ tempPassword, expiresAt: pr.resolvedAt, request: pr });
});

adminRouter.post('/admin/password-resets/:id/reject', (req: AuthedRequest, res) => {
  const notes = String(req.body?.notes ?? '').trim();
  const db = getDb();
  const pr = db.passwordResets.find((r) => r.id === req.params.id && r.status === 'pending');
  if (!pr) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Pending request not found.' } });
  pr.status = 'rejected';
  pr.resolvedAt = new Date().toISOString();
  pr.resolvedBy = req.authUser!.loginId;
  pr.notes = notes || 'Identity verification failed.';
  addAudit(db, 'admin', req.authUser!.loginId, 'password_reset.rejected', 'password_reset', pr.id, `${pr.loginId}`);
  saveDb(db);
  return res.json({ request: pr });
});

adminRouter.get('/admin/announcements', (_req, res) => {
  const db = getDb();
  return res.json({ items: db.announcements });
});

const adminAnnouncementSchema = z.object({
  scope: z.enum(['college', 'department', 'class']),
  departmentId: z.string().nullable().optional(),
  semester: z.coerce.number().int().min(1).max(8).nullable().optional(),
  sectionId: z.string().nullable().optional(),
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(140, 'Title must be 140 characters or fewer.'),
  body: z.string().trim().min(5, 'Message must be at least 5 characters.').max(2000, 'Message must be 2000 characters or fewer.'),
  pinned: z.boolean().default(false),
});

adminRouter.post('/admin/announcements', (req: AuthedRequest, res) => {
  const parsed = adminAnnouncementSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Check announcement fields.',
      },
    });
  }
  const db = getDb();
  const v = parsed.data;
  const dept = v.departmentId ? db.departments.find((d) => d.id === v.departmentId) : null;
  const sec = v.sectionId ? db.sections.find((s) => s.id === v.sectionId) : null;
  if (v.scope !== 'college' && !dept) {
    return res.status(400).json({ error: { code: 'INVALID_DEPT', message: 'Select a department.' } });
  }
  if (v.scope === 'class' && !v.semester) {
    return res.status(400).json({ error: { code: 'INVALID_SEMESTER', message: 'Select a semester.' } });
  }
  const item = {
    id: `ann-${crypto.randomUUID().slice(0, 8)}`,
    title: v.title,
    body: v.body,
    scope: v.scope,
    departmentId: v.scope === 'college' ? null : dept!.id,
    departmentCode: v.scope === 'college' ? null : dept!.code,
    semester: v.scope === 'class' ? v.semester! : null,
    sectionId: v.scope === 'class' ? sec?.id ?? null : null,
    sectionCode: v.scope === 'class' ? sec?.code ?? null : null,
    subjectId: null,
    subjectCode: null,
    authorId: req.authUser!.id,
    authorName: req.authUser!.fullName,
    authorRole: 'admin' as const,
    pinned: v.pinned,
    createdAt: new Date().toISOString(),
  };
  db.announcements.unshift(item);
  addAudit(db, 'admin', req.authUser!.loginId, 'announcement.created', 'announcement', item.id, item.title);
  saveDb(db);
  return res.status(201).json({ announcement: item });
});

adminRouter.get('/admin/calendar', (_req, res) => {
  const db = getDb();
  const events = [...db.calendarEvents].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return res.json({ events });
});

const calendarSchema = z.object({
  title: z.string().trim().min(3, 'Event title must be at least 3 characters.').max(140, 'Event title must be 140 characters or fewer.'),
  category: z.enum(['exam', 'deadline', 'seminar', 'holiday', 'general']),
  startsAt: z.string().min(1, 'Select a valid event date and time.'),
  endsAt: z.string().min(1, 'Select a valid event date and time.'),
  location: z.string().trim().max(120).default('JNNCE Campus'),
  description: z.string().trim().max(500).default(''),
  departmentId: z.string().nullable().optional(),
  semester: z.coerce.number().int().min(1).max(8).nullable().optional(),
});

adminRouter.post('/admin/calendar', (req: AuthedRequest, res) => {
  const parsed = calendarSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Check event details.',
      },
    });
  }
  const db = getDb();
  const v = parsed.data;
  const startMs = Date.parse(v.startsAt);
  const endMs = Date.parse(v.endsAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return res.status(400).json({
      error: {
        code: 'INVALID_DATE',
        message: 'Enter a valid event date and time.',
      },
    });
  }
  const dept = v.departmentId ? db.departments.find((d) => d.id === v.departmentId) : null;
  const ev = {
    id: `cal-${crypto.randomUUID().slice(0, 8)}`,
    title: v.title,
    category: v.category,
    startsAt: new Date(startMs).toISOString(),
    endsAt: new Date(endMs).toISOString(),
    location: v.location || 'JNNCE Campus',
    description: v.description,
    departmentId: dept?.id ?? null,
    departmentCode: dept?.code ?? null,
    semester: v.semester ?? null,
  };
  db.calendarEvents.push(ev);

  // Notify matching active students and lecturers
  const whenLabel = new Date(startMs).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  for (const u of db.users) {
    if (u.status !== 'active') continue;
    if (u.role === 'student') {
      const enr = db.enrollments.find((e) => e.studentId === u.id && e.active);
      if (ev.departmentId && (!enr || enr.departmentId !== ev.departmentId)) continue;
      if (ev.semester && (!enr || enr.semester !== ev.semester)) continue;
      pushNotification(db, u.id, `Calendar: ${ev.title}`, `${whenLabel} · ${ev.location}`, '/student/calendar');
    } else if (u.role === 'lecturer') {
      if (ev.departmentId) {
        const lp = db.lecturerProfiles.find((p) => p.userId === u.id);
        const teachesDept = db.classOfferings.some((c) => c.lecturerId === u.id && c.departmentId === ev.departmentId);
        if (lp?.departmentId !== ev.departmentId && !teachesDept) continue;
      }
      pushNotification(db, u.id, `Calendar: ${ev.title}`, `${whenLabel} · ${ev.location}`, '/lecturer/calendar');
    }
  }

  addAudit(db, 'admin', req.authUser!.loginId, 'calendar.created', 'calendar_event', ev.id, ev.title);
  saveDb(db);
  return res.status(201).json({ event: ev });
});

adminRouter.get('/admin/audit', (req, res) => {
  const db = getDb();
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = 20;
  const start = (page - 1) * pageSize;
  return res.json({
    items: db.auditLogs.slice(start, start + pageSize),
    total: db.auditLogs.length,
    page,
    pageSize,
  });
});
