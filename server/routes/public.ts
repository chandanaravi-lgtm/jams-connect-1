import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { addAudit, getDb, getFileRef, saveDb, UPLOADS_DIR } from '../store.ts';
import { generateSessionToken, hashPassword, hashToken, verifyPassword } from '../crypto.ts';
import {
  type AuthedRequest,
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
} from '../middleware.ts';
import { toUserSummary } from '../serializers.ts';
import {
  isValidSemesterForYear,
  normalizeTextSize,
  normalizeTheme,
  validatePasswordPolicy,
} from '../../src/shared/rules.ts';

export const publicRouter = Router();

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function issueSession(req: AuthedRequest, res: any, userId: string) {
  const db = getDb();
  const raw = generateSessionToken();
  db.sessions.push({
    id: `ses-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    tokenHash: hashToken(raw),
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + SESSION_MS).toISOString(),
    revokedAt: null,
  });
  saveDb(db);
  setSessionCookie(req, res, raw, SESSION_MS);
}

publicRouter.get('/public/bootstrap', (_req, res) => {
  const db = getDb();
  const hasAdmin = db.users.some((u) => u.role === 'admin');
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
  res.json({
    academicYear: db.academicYear,
    departments: db.departments.filter((d) => d.active),
    sections: db.sections.filter((s) => s.active).map((s) => s.code),
    adminStatus: {
      claimed: hasAdmin,
      envConfigured,
    },
  });
});

const claimAdminSchema = z.object({
  loginId: z.string().trim().min(4).max(40).regex(/^[a-z0-9._-]+$/i, 'Use letters, numbers, dots, underscores, or hyphens.'),
  fullName: z.string().trim().min(2).max(80),
  password: z.string(),
  confirmPassword: z.string(),
});

publicRouter.post('/auth/admin/claim', (req: AuthedRequest, res) => {
  const parsed = claimAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid input.' } });
  }
  const db = getDb();
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
  if (envConfigured || db.users.some((u) => u.role === 'admin')) {
    return res.status(409).json({
      error: {
        code: 'ADMIN_ALREADY_CLAIMED',
        message: 'An Admin account is already configured. Sign in with your Admin ID and password.',
      },
    });
  }
  const { loginId, fullName, password, confirmPassword } = parsed.data;
  if (password !== confirmPassword) {
    return res.status(400).json({ error: { code: 'PASSWORD_MISMATCH', message: 'Passwords do not match.' } });
  }
  const pwErr = validatePasswordPolicy(password);
  if (pwErr) {
    return res.status(400).json({ error: { code: 'WEAK_PASSWORD', message: pwErr } });
  }
  const now = new Date().toISOString();
  const adminId = `usr-admin-${crypto.randomUUID().slice(0, 8)}`;
  db.users.push({
    id: adminId,
    role: 'admin',
    loginId: loginId.toLowerCase(),
    fullName,
    email: 'admin@jnnce.ac.in',
    mobile: '',
    passwordHash: hashPassword(password),
    status: 'active',
    mustChangePassword: false,
    tempPasswordExpiresAt: null,
    tempPasswordUsedAt: null,
    rejectionReason: null,
    uiPrefs: { theme: 'light', textSize: 'normal' },
    createdAt: now,
    updatedAt: now,
  });
  addAudit(db, 'system', loginId.toLowerCase(), 'admin.claimed', 'user', adminId, 'Owner Admin claimed initial access.');
  issueSession(req, res, adminId);
  const created = db.users.find((u) => u.id === adminId)!;
  return res.status(201).json({ user: toUserSummary(db, created), mustChangePassword: false });
});

const loginSchema = z.object({
  role: z.enum(['student', 'lecturer', 'admin']),
  loginId: z.string().trim().min(2).max(60),
  password: z.string().min(1),
});

publicRouter.post('/auth/login', (req: AuthedRequest, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter your ID and password.' } });
  }
  const db = getDb();
  const loginId = parsed.data.loginId.trim().toLowerCase();
  const u = db.users.find((x) => x.role === parsed.data.role && x.loginId === loginId);
  if (!u || !verifyPassword(parsed.data.password, u.passwordHash)) {
    return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid ID or password.' } });
  }
  if (u.tempPasswordExpiresAt && !u.tempPasswordUsedAt && Date.parse(u.tempPasswordExpiresAt) < Date.now()) {
    return res.status(401).json({ error: { code: 'TEMP_PASSWORD_EXPIRED', message: 'Temporary password expired. Request a new password reset from Admin.' } });
  }
  if (u.status === 'suspended') {
    return res.status(403).json({ error: { code: 'ACCOUNT_SUSPENDED', message: 'Your account has been suspended. Contact the JNNCE Administrator.' } });
  }
  if (u.status === 'rejected') {
    return res.status(403).json({
      error: {
        code: 'ACCOUNT_REJECTED',
        message: u.rejectionReason ? `Registration rejected: ${u.rejectionReason}` : 'Your registration was rejected.',
      },
    });
  }

  const isTemp = Boolean(u.tempPasswordExpiresAt && !u.tempPasswordUsedAt);
  const mustChange = isTemp || Boolean(u.mustChangePassword);
  issueSession(req, res, u.id);
  return res.json({
    user: toUserSummary(db, u),
    status: u.status,
    mustChangePassword: mustChange || undefined,
  });
});

const studentSignupSchema = z.object({
  usn: z.string().trim().min(4).max(24).regex(/^[a-z0-9]+$/i, 'USN may contain only letters and numbers.'),
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  mobile: z.string().trim().regex(/^[0-9]{10}$/, 'Enter a 10-digit mobile number.'),
  department: z.string().trim().min(1),
  studyYear: z.coerce.number().int().min(1).max(4),
  semester: z.coerce.number().int().min(1).max(8),
  section: z.string().trim().min(1),
  password: z.string(),
  confirmPassword: z.string(),
});

publicRouter.post('/auth/signup/student', (req: AuthedRequest, res) => {
  const parsed = studentSignupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Check your registration details.' } });
  }
  const v = parsed.data;
  if (!isValidSemesterForYear(v.studyYear, v.semester)) {
    return res.status(400).json({ error: { code: 'INVALID_SEMESTER', message: `Semester ${v.semester} is not valid for studying year ${v.studyYear}.` } });
  }
  if (v.password !== v.confirmPassword) {
    return res.status(400).json({ error: { code: 'PASSWORD_MISMATCH', message: 'Passwords do not match.' } });
  }
  const pwErr = validatePasswordPolicy(v.password);
  if (pwErr) {
    return res.status(400).json({ error: { code: 'WEAK_PASSWORD', message: pwErr } });
  }

  const db = getDb();
  const dept = db.departments.find((d) => d.active && d.code.toLowerCase() === v.department.toLowerCase());
  if (!dept) {
    return res.status(400).json({ error: { code: 'INVALID_DEPARTMENT', message: 'Selected department is unavailable.' } });
  }
  const sec = db.sections.find((s) => s.active && s.code.toLowerCase() === v.section.toLowerCase());
  if (!sec) {
    return res.status(400).json({ error: { code: 'INVALID_SECTION', message: 'Selected section is unavailable.' } });
  }
  const loginId = v.usn.toLowerCase();
  if (db.users.some((u) => u.role === 'student' && u.loginId === loginId)) {
    return res.status(409).json({ error: { code: 'DUPLICATE_USN', message: 'A student account with this USN already exists.' } });
  }

  const now = new Date().toISOString();
  const id = `usr-stu-${crypto.randomUUID().slice(0, 8)}`;
  const newUser = {
    id,
    role: 'student' as const,
    loginId,
    fullName: v.fullName,
    email: v.email.toLowerCase(),
    mobile: v.mobile,
    passwordHash: hashPassword(v.password),
    status: 'active' as const,
    mustChangePassword: false,
    tempPasswordExpiresAt: null,
    tempPasswordUsedAt: null,
    rejectionReason: null,
    uiPrefs: { theme: 'light' as const, textSize: 'normal' as const },
    createdAt: now,
    updatedAt: now,
  };
  db.users.push(newUser);
  db.enrollments.push({
    id: `enr-${crypto.randomUUID().slice(0, 8)}`,
    studentId: id,
    departmentId: dept.id,
    studyYear: v.studyYear,
    semester: v.semester,
    sectionId: sec.id,
    academicYear: db.academicYear,
    active: true,
    reason: 'Student self-registration',
    createdAt: now,
  });
  addAudit(db, 'student', loginId, 'student.registered', 'user', id, `Registered in ${dept.code} Sem ${v.semester} Sec ${sec.code}`);
  issueSession(req, res, id);
  return res.status(201).json({ user: toUserSummary(db, newUser) });
});

const lecturerSignupSchema = z.object({
  employeeId: z.string().trim().min(3).max(30).regex(/^[a-z0-9-]+$/i, 'Employee ID may contain letters, numbers, and hyphens.'),
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  mobile: z.string().trim().regex(/^[0-9]{10}$/, 'Enter a 10-digit mobile number.'),
  department: z.string().trim().min(1),
  designation: z.string().trim().min(2).max(60),
  password: z.string(),
  confirmPassword: z.string(),
});

publicRouter.post('/auth/signup/lecturer', (req: AuthedRequest, res) => {
  const parsed = lecturerSignupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Check your registration details.' } });
  }
  const v = parsed.data;
  if (v.password !== v.confirmPassword) {
    return res.status(400).json({ error: { code: 'PASSWORD_MISMATCH', message: 'Passwords do not match.' } });
  }
  const pwErr = validatePasswordPolicy(v.password);
  if (pwErr) {
    return res.status(400).json({ error: { code: 'WEAK_PASSWORD', message: pwErr } });
  }
  const db = getDb();
  const dept = db.departments.find((d) => d.active && d.code.toLowerCase() === v.department.toLowerCase());
  if (!dept) {
    return res.status(400).json({ error: { code: 'INVALID_DEPARTMENT', message: 'Selected department is unavailable.' } });
  }
  const loginId = v.employeeId.toLowerCase();
  if (db.users.some((u) => u.role === 'lecturer' && u.loginId === loginId)) {
    return res.status(409).json({ error: { code: 'DUPLICATE_EMPLOYEE_ID', message: 'A lecturer account with this Employee ID already exists.' } });
  }

  const now = new Date().toISOString();
  const id = `usr-lec-${crypto.randomUUID().slice(0, 8)}`;
  const newUser = {
    id,
    role: 'lecturer' as const,
    loginId,
    fullName: v.fullName,
    email: v.email.toLowerCase(),
    mobile: v.mobile,
    passwordHash: hashPassword(v.password),
    status: 'pending' as const,
    mustChangePassword: false,
    tempPasswordExpiresAt: null,
    tempPasswordUsedAt: null,
    rejectionReason: null,
    uiPrefs: { theme: 'light' as const, textSize: 'normal' as const },
    createdAt: now,
    updatedAt: now,
  };
  db.users.push(newUser);
  db.lecturerProfiles.push({
    userId: id,
    departmentId: dept.id,
    designation: v.designation,
  });
  addAudit(db, 'lecturer', loginId, 'lecturer.registered', 'user', id, `Pending verification (${dept.code})`);
  issueSession(req, res, id);
  return res.status(201).json({ user: toUserSummary(db, newUser) });
});

publicRouter.post('/auth/logout', (req: AuthedRequest, res) => {
  const db = getDb();
  if (req.authSessionId) {
    const ses = db.sessions.find((s) => s.id === req.authSessionId);
    if (ses) {
      ses.revokedAt = new Date().toISOString();
      saveDb(db);
    }
  }
  clearSessionCookie(req, res);
  return res.json({ ok: true });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string(),
  confirmPassword: z.string(),
});

publicRouter.post('/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Fill in all password fields.' } });
  }
  const { currentPassword, newPassword, confirmPassword } = parsed.data;
  if (newPassword !== confirmPassword) {
    return res.status(400).json({ error: { code: 'PASSWORD_MISMATCH', message: 'New passwords do not match.' } });
  }
  const pwErr = validatePasswordPolicy(newPassword);
  if (pwErr) {
    return res.status(400).json({ error: { code: 'WEAK_PASSWORD', message: pwErr } });
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === req.authUser!.id);
  if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
    return res.status(401).json({ error: { code: 'INVALID_PASSWORD', message: 'Current password is incorrect.' } });
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ error: { code: 'SAME_PASSWORD', message: 'Choose a new password different from the current one.' } });
  }
  user.passwordHash = hashPassword(newPassword);
  user.mustChangePassword = false;
  if (user.tempPasswordExpiresAt) {
    user.tempPasswordUsedAt = new Date().toISOString();
  }
  user.updatedAt = new Date().toISOString();
  addAudit(db, user.role, user.loginId, 'user.password_changed', 'user', user.id, 'User updated password.');
  saveDb(db);
  return res.json({ user: toUserSummary(db, user) });
});

const resetRequestSchema = z.object({
  role: z.enum(['student', 'lecturer']),
  loginId: z.string().trim().min(2).max(60),
  reason: z.string().trim().min(5).max(300),
});

publicRouter.post('/auth/password-reset-request', (req, res) => {
  const parsed = resetRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid request.' } });
  }
  const db = getDb();
  const loginId = parsed.data.loginId.toLowerCase();
  const target = db.users.find((u) => u.role === parsed.data.role && u.loginId === loginId);
  if (target) {
    const existingPending = db.passwordResets.find(
      (r) => r.role === parsed.data.role && r.loginId === loginId && r.status === 'pending',
    );
    if (!existingPending) {
      db.passwordResets.unshift({
        id: `pr-${crypto.randomUUID().slice(0, 8)}`,
        role: parsed.data.role,
        loginId,
        fullName: target.fullName,
        reason: parsed.data.reason,
        status: 'pending',
        requestedAt: new Date().toISOString(),
      });
      addAudit(db, parsed.data.role, loginId, 'password_reset.requested', 'user', target.id, 'Requested Admin-assisted password reset.');
      saveDb(db);
    }
  }
  // Always respond uniformly to prevent account enumeration
  return res.status(202).json({
    ok: true,
    message: 'If an account matches that ID, your request has been queued for the JNNCE Administrator.',
  });
});

publicRouter.get('/me', (req: AuthedRequest, res) => {
  if (!req.authUser) {
    return res.json({ user: null });
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === req.authUser!.id);
  if (!user) {
    return res.json({ user: null });
  }
  return res.json({ user: toUserSummary(db, user) });
});

publicRouter.put('/me/ui-prefs', requireAuth, (req: AuthedRequest, res) => {
  const theme = normalizeTheme(req.body?.theme);
  const textSize = normalizeTextSize(req.body?.textSize);
  const db = getDb();
  const user = db.users.find((u) => u.id === req.authUser!.id);
  if (!user) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Session expired.' } });
  user.uiPrefs = { theme, textSize };
  user.updatedAt = new Date().toISOString();
  saveDb(db);
  return res.json({ uiPrefs: user.uiPrefs });
});

publicRouter.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const items = db.notifications.filter((n) => n.userId === req.authUser!.id).slice(0, 40);
  return res.json({ items, unreadCount: items.filter((n) => !n.read).length });
});

publicRouter.post('/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const item = db.notifications.find((n) => n.id === req.params.id && n.userId === req.authUser!.id);
  if (item) {
    item.read = true;
    saveDb(db);
  }
  return res.json({ ok: true });
});

publicRouter.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  for (const n of db.notifications) {
    if (n.userId === req.authUser!.id) n.read = true;
  }
  saveDb(db);
  return res.json({ ok: true });
});

const uploadSchema = z.object({
  name: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().min(1),
  base64: z.string().min(1),
});

publicRouter.post('/files', requireAuth, (req: AuthedRequest, res) => {
  const parsed = uploadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'INVALID_FILE', message: 'Invalid file upload payload.' } });
  }
  const { name, mimeType, base64 } = parsed.data;
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({ error: { code: 'UNSUPPORTED_TYPE', message: 'Only PDF, TXT, CSV, DOCX, PNG, JPG, and WEBP files are allowed.' } });
  }
  const cleanB64 = base64.includes(',') ? base64.split(',').pop()! : base64;
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.byteLength === 0 || buf.byteLength > 4 * 1024 * 1024) {
    return res.status(400).json({ error: { code: 'INVALID_SIZE', message: 'File must be between 1 byte and 4 MB.' } });
  }

  const safeBase = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileId = `file-${crypto.randomUUID().slice(0, 8)}`;
  const diskName = `${fileId}-${safeBase}`;
  const target = path.resolve(UPLOADS_DIR, diskName);
  if (!target.startsWith(UPLOADS_DIR + path.sep)) {
    return res.status(400).json({ error: { code: 'INVALID_PATH', message: 'Unsafe filename.' } });
  }
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(target, buf);

  const db = getDb();
  db.files.push({
    id: fileId,
    originalName: safeBase,
    mimeType,
    sizeBytes: buf.byteLength,
    diskName,
    uploadedBy: req.authUser!.id,
    createdAt: new Date().toISOString(),
  });
  saveDb(db);
  return res.status(201).json({ file: getFileRef(db, fileId) });
});

publicRouter.get('/files/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const f = db.files.find((x) => x.id === req.params.id);
  if (!f) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'File not found.' } });
  }
  const target = path.resolve(UPLOADS_DIR, f.diskName);
  if (!target.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(target)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'File binary missing.' } });
  }
  res.setHeader('Content-Type', f.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${f.originalName.replace(/"/g, '')}"`);
  return res.sendFile(target);
});
