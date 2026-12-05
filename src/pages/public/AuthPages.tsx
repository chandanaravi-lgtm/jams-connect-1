import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import { useAuth } from '../../context/auth';
import { usePrefs } from '../../context/prefs';
import { useBootstrap } from '../../hooks/useBootstrap';
import { apiFetch } from '../../lib/api';
import type { UserRole, UserSummary } from '../../shared/types';
import { semestersForYear, validatePasswordPolicy } from '../../shared/rules';
import { Alert, Button, Card, Field, Input, Select, Textarea } from '../../components/ui';

function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { theme, toggleTheme } = usePrefs();
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Welcome</span>
          </Link>
          <button
            type="button"
            onClick={() => toggleTheme(false)}
            aria-label={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" aria-hidden="true" /> : <Moon className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>

        <Card>
          <div className="mb-5">
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">JAMS Connect · JNNCE</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{title}</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
          </div>
          {children}
        </Card>
      </div>
    </div>
  );
}

export function RoleLoginPage() {
  const { role } = useParams<{ role: string }>();
  const validRole: UserRole = role === 'lecturer' ? 'lecturer' : role === 'admin' ? 'admin' : 'student';
  const { user, setAuthUser } = useAuth();
  const navigate = useNavigate();
  const bootstrap = useBootstrap();

  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Admin first-run claim state (only shown if no admin exists & ADMIN_PASSCODE is unset)
  const [claimId, setClaimId] = useState('jnnce-admin');
  const [claimName, setClaimName] = useState('JAMS Connect Administrator');
  const [claimPw, setClaimPw] = useState('');
  const [claimConfirm, setClaimConfirm] = useState('');
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  // Admin-assisted Password Reset request state for Student / Lecturer
  const [resetOpen, setResetOpen] = useState(false);
  const [resetId, setResetId] = useState('');
  const [resetReason, setResetReason] = useState('');
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);

  if (user) {
    if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
    if (user.status === 'pending') return <Navigate to="/pending-approval" replace />;
    return <Navigate to={`/${user.role}`} replace />;
  }

  const idLabel = validRole === 'student' ? 'USN' : validRole === 'lecturer' ? 'Employee ID' : 'Admin Login ID';
  const idPlaceholder = validRole === 'student' ? 'e.g. 4JN22CS001' : validRole === 'lecturer' ? 'e.g. FAC-CSE-01' : 'e.g. jnnce-admin';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: UserSummary; mustChangePassword?: boolean }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ role: validRole, loginId, password }),
      });
      setAuthUser(res.user);
      if (res.mustChangePassword || res.user.mustChangePassword) {
        navigate('/change-password', { replace: true });
      } else if (res.user.status === 'pending') {
        navigate('/pending-approval', { replace: true });
      } else {
        navigate(`/${res.user.role}`, { replace: true });
      }
    } catch (err: any) {
      setError(err?.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    setClaimLoading(true);
    try {
      const res = await apiFetch<{ user: UserSummary }>('/api/v1/auth/admin/claim', {
        method: 'POST',
        body: JSON.stringify({
          loginId: claimId,
          fullName: claimName,
          password: claimPw,
          confirmPassword: claimConfirm,
        }),
      });
      setAuthUser(res.user);
      navigate('/admin', { replace: true });
    } catch (err: any) {
      setClaimError(err?.message || 'Could not create Admin account.');
    } finally {
      setClaimLoading(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(null);
    setResetLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/v1/auth/password-reset-request', {
        method: 'POST',
        body: JSON.stringify({ role: validRole, loginId: resetId, reason: resetReason }),
      });
      setResetSuccess(res.message);
      setResetId('');
      setResetReason('');
    } catch (err: any) {
      setResetError(err?.message || 'Could not submit reset request.');
    } finally {
      setResetLoading(false);
    }
  };

  const showAdminClaim =
    validRole === 'admin' &&
    bootstrap.data &&
    !bootstrap.data.adminStatus.claimed &&
    !bootstrap.data.adminStatus.envConfigured;

  if (showAdminClaim) {
    return (
      <AuthLayout
        title="Initial Admin Setup"
        subtitle="No administrator account has been claimed yet. Choose your owner Admin ID and password to secure the portal."
      >
        <form onSubmit={handleClaimAdmin} className="space-y-4">
          <Alert tone="info" title="One-time setup">
            This setup form locks permanently once the owner Admin account is created. Store your credentials safely.
          </Alert>
          {claimError && <Alert tone="bad">{claimError}</Alert>}
          <Field label="Admin Login ID" required>
            {(p) => <Input {...p} value={claimId} onChange={(e) => setClaimId(e.target.value)} required />}
          </Field>
          <Field label="Display Name" required>
            {(p) => <Input {...p} value={claimName} onChange={(e) => setClaimName(e.target.value)} required />}
          </Field>
          <Field label="Password" required help="Minimum 8 characters with uppercase, lowercase, and a number.">
            {(p) => <Input {...p} type="password" value={claimPw} onChange={(e) => setClaimPw(e.target.value)} required />}
          </Field>
          <Field label="Confirm Password" required>
            {(p) => <Input {...p} type="password" value={claimConfirm} onChange={(e) => setClaimConfirm(e.target.value)} required />}
          </Field>
          <Button type="submit" loading={claimLoading} className="w-full">
            Claim Owner Admin & Sign In
          </Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={`${validRole.charAt(0).toUpperCase() + validRole.slice(1)} Sign In`}
      subtitle={
        validRole === 'admin'
          ? 'Sign in with your provisioned Administrator credentials.'
          : 'Enter your college credentials to access your workspace.'
      }
    >
      <form onSubmit={handleLogin} className="space-y-4">
        {error && <Alert tone="bad">{error}</Alert>}
        <Field label={idLabel} required>
          {(p) => (
            <Input
              {...p}
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              placeholder={idPlaceholder}
              autoComplete="username"
              required
            />
          )}
        </Field>
        <Field label="Password" required>
          {(p) => (
            <Input
              {...p}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          )}
        </Field>

        <Button type="submit" loading={loading} className="w-full">
          Log in
        </Button>

        {validRole !== 'admin' && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-600 dark:text-slate-400">
                Sample account:{' '}
                <span className="font-mono font-medium text-slate-900 dark:text-slate-200">
                  {validRole === 'student' ? '4JN22CS001' : 'FAC-CSE-01'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  if (validRole === 'student') {
                    setLoginId('4JN22CS001');
                    setPassword('Student@2026');
                  } else {
                    setLoginId('FAC-CSE-01');
                    setPassword('Lecturer@2026');
                  }
                }}
                className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
              >
                Fill sample login
              </button>
            </div>
          </div>
        )}
      </form>

      {validRole !== 'admin' && (
        <div className="mt-5 border-t border-slate-200 pt-4 text-sm dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setResetOpen((v) => !v)}
              className="font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              Forgot password?
            </button>
            <Link to={`/signup/${validRole}`} className="font-medium text-slate-700 hover:underline dark:text-slate-300">
              Create {validRole} account
            </Link>
          </div>

          {resetOpen && (
            <form onSubmit={handleResetRequest} className="mt-4 space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Request an Admin-assisted temporary password reset
              </p>
              {resetSuccess && <Alert tone="good">{resetSuccess}</Alert>}
              {resetError && <Alert tone="bad">{resetError}</Alert>}
              <Field label={idLabel} required>
                {(p) => <Input {...p} value={resetId} onChange={(e) => setResetId(e.target.value)} placeholder={idPlaceholder} required />}
              </Field>
              <Field label="Reason" required>
                {(p) => <Textarea {...p} value={resetReason} onChange={(e) => setResetReason(e.target.value)} placeholder="Explain briefly why you need a reset" required />}
              </Field>
              <Button type="submit" size="sm" loading={resetLoading}>
                Submit reset request
              </Button>
            </form>
          )}
        </div>
      )}
    </AuthLayout>
  );
}

export function StudentSignupPage() {
  const { user, setAuthUser } = useAuth();
  const navigate = useNavigate();
  const b = useBootstrap();

  const [step, setStep] = useState<'form' | 'review'>('form');
  const [v, setV] = useState({
    usn: '',
    fullName: '',
    email: '',
    mobile: '',
    studyYear: '',
    semester: '',
    section: '',
    department: '',
    password: '',
    confirmPassword: '',
  });
  const [semCleared, setSemCleared] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={`/${user.role}`} replace />;

  const depts = b.data?.departments ?? [];
  const secs = b.data?.sections ?? [];
  const optionsUnavailable = !b.isLoading && !b.isError && Boolean(b.data) && (!depts.length || !secs.length);
  const sems = v.studyYear ? semestersForYear(Number(v.studyYear)) : [];

  const setField = (k: keyof typeof v, val: string) => {
    setFieldErrors((prev) => ({ ...prev, [k]: '' }));
    setV((prev) => {
      if (k === 'studyYear') {
        setSemCleared(Boolean(prev.semester));
        return { ...prev, studyYear: val, semester: '' };
      }
      if (k === 'semester') setSemCleared(false);
      return { ...prev, [k]: val };
    });
  };

  const validateAndReview = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!/^[a-z0-9]{4,24}$/i.test(v.usn.trim())) errs.usn = 'Enter a valid alphanumeric USN (4–24 chars).';
    if (v.fullName.trim().length < 2) errs.fullName = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) errs.email = 'Enter a valid email address.';
    if (!/^[0-9]{10}$/.test(v.mobile.trim())) errs.mobile = 'Enter a 10-digit mobile number.';
    if (!v.studyYear) errs.studyYear = 'Select your studying year.';
    if (!v.semester) errs.semester = 'Select your current semester.';
    if (!v.section) errs.section = 'Select your section.';
    if (!v.department) errs.department = 'Select your department.';
    const pwErr = validatePasswordPolicy(v.password);
    if (pwErr) errs.password = pwErr;
    if (v.password !== v.confirmPassword) errs.confirmPassword = 'Passwords do not match.';
    setFieldErrors(errs);
    if (Object.keys(errs).length === 0) {
      setSubmitError(null);
      setStep('review');
    }
  };

  const handleConfirmSubmit = async () => {
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: UserSummary }>('/api/v1/auth/signup/student', {
        method: 'POST',
        body: JSON.stringify({
          ...v,
          studyYear: Number(v.studyYear),
          semester: Number(v.semester),
        }),
      });
      setAuthUser(res.user);
      navigate('/student', { replace: true });
    } catch (err: any) {
      setSubmitError(err?.message || 'Registration failed.');
      setStep('form');
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'review') {
    const deptObj = depts.find((d) => d.code === v.department);
    return (
      <AuthLayout title="Review Registration" subtitle="Confirm your academic details before creating your account.">
        <div className="space-y-4">
          {submitError && <Alert tone="bad">{submitError}</Alert>}
          <dl className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-4 text-sm sm:grid-cols-2 dark:border-slate-800">
            <div><dt className="text-xs text-slate-500">USN</dt><dd className="font-mono font-semibold uppercase">{v.usn}</dd></div>
            <div><dt className="text-xs text-slate-500">Full Name</dt><dd className="font-semibold">{v.fullName}</dd></div>
            <div><dt className="text-xs text-slate-500">Department</dt><dd className="font-semibold">{deptObj ? `${deptObj.name} (${deptObj.code})` : v.department}</dd></div>
            <div><dt className="text-xs text-slate-500">Class</dt><dd className="font-semibold tabular-nums">Year {v.studyYear} · Semester {v.semester} · Section {v.section}</dd></div>
            <div><dt className="text-xs text-slate-500">Email</dt><dd>{v.email}</dd></div>
            <div><dt className="text-xs text-slate-500">Mobile</dt><dd className="font-mono">{v.mobile}</dd></div>
          </dl>
          <div className="flex items-center justify-end gap-3">
            <Button variant="secondary" onClick={() => setStep('form')} disabled={submitting}>
              Edit details
            </Button>
            <Button onClick={handleConfirmSubmit} loading={submitting}>
              Confirm & Create Account
            </Button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Student Sign Up" subtitle="Create your JAMS Connect student account.">
      {b.isError && (
        <div className="mb-4">
          <Alert tone="bad" title="Could not load departments and sections">
            <p>Check your connection and try loading the academic options again.</p>
            <Button size="sm" variant="secondary" className="mt-2" onClick={() => b.refetch()}>
              Retry
            </Button>
          </Alert>
        </div>
      )}
      {optionsUnavailable && (
        <div className="mb-4">
          <Alert tone="warn" title="Registration options unavailable">
            No active departments or sections are configured yet. Contact the JNNCE administrator.
          </Alert>
        </div>
      )}
      {submitError && <div className="mb-4"><Alert tone="bad">{submitError}</Alert></div>}

      <form onSubmit={validateAndReview} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="USN" required error={fieldErrors.usn}>
            {(p) => <Input {...p} value={v.usn} onChange={(e) => setField('usn', e.target.value)} placeholder="4JN22CS045" />}
          </Field>
          <Field label="Full Name" required error={fieldErrors.fullName}>
            {(p) => <Input {...p} value={v.fullName} onChange={(e) => setField('fullName', e.target.value)} placeholder="Student full name" />}
          </Field>
          <Field label="Email" required error={fieldErrors.email}>
            {(p) => <Input {...p} type="email" value={v.email} onChange={(e) => setField('email', e.target.value)} placeholder="name@jnnce.ac.in" />}
          </Field>
          <Field label="Mobile" required error={fieldErrors.mobile}>
            {(p) => <Input {...p} value={v.mobile} onChange={(e) => setField('mobile', e.target.value)} placeholder="10-digit number" />}
          </Field>

          <Field label="Present studying year" required error={fieldErrors.studyYear}>
            {(p) => (
              <Select {...p} value={v.studyYear} onChange={(e) => setField('studyYear', e.target.value)}>
                <option value="">Select…</option>
                <option value="1">1st Year</option>
                <option value="2">2nd Year</option>
                <option value="3">3rd Year</option>
                <option value="4">4th Year</option>
              </Select>
            )}
          </Field>

          <Field
            label="Semester"
            required
            error={fieldErrors.semester}
            help={
              !v.studyYear
                ? 'Choose your studying year first.'
                : semCleared
                  ? 'Semester was cleared when your studying year changed. Choose the new semester.'
                  : undefined
            }
          >
            {(p) => (
              <Select {...p} value={v.semester} disabled={!sems.length} onChange={(e) => setField('semester', e.target.value)}>
                <option value="">{sems.length ? 'Select…' : 'Choose year first…'}</option>
                {sems.map((s) => (
                  <option key={s} value={s}>
                    Semester {s}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="Section" required error={fieldErrors.section}>
            {(p) => (
              <Select {...p} value={v.section} disabled={b.isLoading || !secs.length} onChange={(e) => setField('section', e.target.value)}>
                <option value="">
                  {b.isLoading ? 'Loading sections…' : secs.length ? 'Select…' : 'No sections available'}
                </option>
                {secs.map((s) => (
                  <option key={s} value={s}>
                    Section {s}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="Department" required error={fieldErrors.department}>
            {(p) => (
              <Select {...p} value={v.department} disabled={b.isLoading || !depts.length} onChange={(e) => setField('department', e.target.value)}>
                <option value="">
                  {b.isLoading ? 'Loading departments…' : depts.length ? 'Select…' : 'No departments available'}
                </option>
                {depts.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="Password" required error={fieldErrors.password}>
            {(p) => <Input {...p} type="password" value={v.password} onChange={(e) => setField('password', e.target.value)} />}
          </Field>
          <Field label="Confirm Password" required error={fieldErrors.confirmPassword}>
            {(p) => <Input {...p} type="password" value={v.confirmPassword} onChange={(e) => setField('confirmPassword', e.target.value)} />}
          </Field>
        </div>

        <Button type="submit" className="w-full">
          Review details
        </Button>

        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          Already registered?{' '}
          <Link to="/login/student" className="font-medium text-blue-700 hover:underline dark:text-blue-400">
            Log in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export function LecturerSignupPage() {
  const { user, setAuthUser } = useAuth();
  const navigate = useNavigate();
  const b = useBootstrap();

  const [v, setV] = useState({
    employeeId: '',
    fullName: '',
    email: '',
    mobile: '',
    department: '',
    designation: 'Assistant Professor',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (user) {
    if (user.status === 'pending') return <Navigate to="/pending-approval" replace />;
    return <Navigate to={`/${user.role}`} replace />;
  }

  const depts = b.data?.departments ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: UserSummary }>('/api/v1/auth/signup/lecturer', {
        method: 'POST',
        body: JSON.stringify(v),
      });
      setAuthUser(res.user);
      navigate('/pending-approval', { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Lecturer Sign Up" subtitle="New faculty accounts are verified by the college administrator before teaching access is granted.">
      {b.isError && (
        <div className="mb-4">
          <Alert tone="bad" title="Could not load departments">
            <Button size="sm" variant="secondary" className="mt-2" onClick={() => b.refetch()}>
              Retry
            </Button>
          </Alert>
        </div>
      )}
      {!b.isLoading && !b.isError && !depts.length && (
        <div className="mb-4">
          <Alert tone="warn" title="Departments unavailable">No active departments configured yet.</Alert>
        </div>
      )}
      {error && <div className="mb-4"><Alert tone="bad">{error}</Alert></div>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employee ID" required>
            {(p) => <Input {...p} value={v.employeeId} onChange={(e) => setV({ ...v, employeeId: e.target.value })} placeholder="FAC-CSE-09" required />}
          </Field>
          <Field label="Full Name" required>
            {(p) => <Input {...p} value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} required />}
          </Field>
          <Field label="Email" required>
            {(p) => <Input {...p} type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} required />}
          </Field>
          <Field label="Mobile" required>
            {(p) => <Input {...p} value={v.mobile} onChange={(e) => setV({ ...v, mobile: e.target.value })} placeholder="10-digit number" required />}
          </Field>
          <Field label="Department" required>
            {(p) => (
              <Select {...p} value={v.department} disabled={b.isLoading || !depts.length} onChange={(e) => setV({ ...v, department: e.target.value })} required>
                <option value="">{b.isLoading ? 'Loading departments…' : depts.length ? 'Select…' : 'No departments available'}</option>
                {depts.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Designation" required>
            {(p) => (
              <Select {...p} value={v.designation} onChange={(e) => setV({ ...v, designation: e.target.value })}>
                <option value="Assistant Professor">Assistant Professor</option>
                <option value="Associate Professor">Associate Professor</option>
                <option value="Professor">Professor</option>
                <option value="Head of Department">Head of Department</option>
              </Select>
            )}
          </Field>
          <Field label="Password" required>
            {(p) => <Input {...p} type="password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} required />}
          </Field>
          <Field label="Confirm Password" required>
            {(p) => <Input {...p} type="password" value={v.confirmPassword} onChange={(e) => setV({ ...v, confirmPassword: e.target.value })} required />}
          </Field>
        </div>

        <Button type="submit" loading={loading} className="w-full">
          Submit for Admin Verification
        </Button>
      </form>
    </AuthLayout>
  );
}

export function ForcedPasswordChangePage() {
  const { user, setAuthUser, signOut } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!user) return <Navigate to="/" replace />;
  if (!user.mustChangePassword) return <Navigate to={`/${user.role}`} replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: UserSummary }>('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setAuthUser(res.user);
      navigate(`/${res.user.role}`, { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Could not update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Create New Password" subtitle="You must set a new password before accessing your JAMS Connect workspace.">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert tone="warn" title="Password change required">
          Enter your temporary or initial password, then choose a personal password (at least 8 characters with uppercase, lowercase, and a number).
        </Alert>
        {error && <Alert tone="bad">{error}</Alert>}
        <Field label="Current / Temporary Password" required>
          {(p) => <Input {...p} type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />}
        </Field>
        <Field label="New Password" required>
          {(p) => <Input {...p} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />}
        </Field>
        <Field label="Confirm New Password" required>
          {(p) => <Input {...p} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />}
        </Field>
        <div className="flex items-center justify-between gap-3">
          <Button variant="secondary" onClick={async () => { await signOut(); navigate('/', { replace: true }); }}>
            Sign out
          </Button>
          <Button type="submit" loading={loading}>
            Update Password & Continue
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}

export function PendingApprovalPage() {
  const { user, signOut, refreshMe } = useAuth();
  const navigate = useNavigate();

  if (!user) return <Navigate to="/" replace />;
  if (user.status === 'active') return <Navigate to={`/${user.role}`} replace />;

  return (
    <AuthLayout title="Account Pending Verification" subtitle="Your faculty registration is awaiting administrator review.">
      <div className="space-y-4">
        <Alert tone="info" title={`Signed in as ${user.fullName} (${user.loginId.toUpperCase()})`}>
          An administrator must approve your lecturer profile before you can create resources, assignments, or tests.
        </Alert>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button variant="secondary" onClick={() => refreshMe()}>
            Refresh status
          </Button>
          <Button variant="ghost" onClick={async () => { await signOut(); navigate('/', { replace: true }); }}>
            Sign out
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}
