import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../../layouts/AppShell';
import { apiFetch, formatDate, formatDateTime } from '../../lib/api';
import type {
  AnnouncementItem,
  AuditLogItem,
  CalendarEvent,
  Department,
  PasswordResetRequest,
  Section,
  Subject,
  UserSummary,
} from '../../shared/types';
import { formatEnrollmentLabel, semestersForYear } from '../../shared/rules';
import { Alert, Button, Card, ErrorPanel, Field, Input, MetaLine, Modal, Select, Textarea } from '../../components/ui';

interface AcademicData {
  academicYear: string;
  departments: Department[];
  sections: Section[];
  subjects: Subject[];
  offerings: any[];
}

function useAcademicData() {
  const [data, setData] = useState<AcademicData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AcademicData>('/api/v1/admin/academic');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load academic structure.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { data, isLoading, isError: Boolean(error), error, refetch };
}

export function AdminHomePage() {
  const [data, setData] = useState<{ counts: Record<string, number>; recentAudit: AuditLogItem[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ counts: Record<string, number>; recentAudit: AuditLogItem[] }>('/api/v1/admin/dashboard');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell title="Admin Dashboard">
      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <p className="text-xs text-slate-500">Active Students</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.counts.activeStudents}</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-500">Lecturers (Pending)</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {data.counts.activeLecturers}{' '}
                <span className="text-sm font-medium text-amber-600 dark:text-amber-400">
                  ({data.counts.pendingLecturers} pending)
                </span>
              </p>
            </Card>
            <Card>
              <p className="text-xs text-slate-500">Pending Password Resets</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.counts.pendingPasswordResets}</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-500">Departments / Subjects</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {data.counts.departments} / {data.counts.subjects}
              </p>
            </Card>
          </div>

          <Card>
            <h2 className="mb-3 text-base font-semibold">Recent Activity</h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.recentAudit.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0 last:pb-0">
                  <div>
                    <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">{a.action}</span>{' '}
                    <span>{a.summary}</span>
                  </div>
                  <span className="font-mono text-xs text-slate-500">{formatDateTime(a.createdAt)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}

export function AdminStudentsPage() {
  const ac = useAcademicData();
  const [students, setStudents] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [secFilter, setSecFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [movingStudent, setMovingStudent] = useState<UserSummary | null>(null);
  const [move, setMove] = useState({ department: '', section: '', studyYear: '', semester: '' });
  const [moveReason, setMoveReason] = useState('');
  const [moveSaving, setMoveSaving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Bulk rollover
  const [rolloverFrom, setRolloverFrom] = useState('5');
  const [rolloverPreview, setRolloverPreview] = useState<any | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ students: UserSummary[] }>('/api/v1/admin/students');
      setStudents(res.students);
    } catch (err: any) {
      setError(err?.message || 'Could not load students.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const depts = ac.data?.departments.filter((d) => d.active) ?? [];
  const secs = ac.data?.sections.filter((s) => s.active) ?? [];

  const filtered = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (q && !s.fullName.toLowerCase().includes(q) && !s.loginId.toLowerCase().includes(q)) return false;
    if (deptFilter && s.enrollment?.departmentCode !== deptFilter) return false;
    if (secFilter && s.enrollment?.sectionCode !== secFilter) return false;
    if (statusFilter && s.status !== statusFilter) return false;
    return true;
  });

  const openMove = (s: UserSummary) => {
    setMovingStudent(s);
    setMoveError(null);
    setMove({
      department: s.enrollment?.departmentCode ?? '',
      section: s.enrollment?.sectionCode ?? '',
      studyYear: s.enrollment?.studyYear ? String(s.enrollment.studyYear) : '',
      semester: s.enrollment?.semester ? String(s.enrollment.semester) : '',
    });
    setMoveReason('');
  };

  const confirmMove = async () => {
    if (!movingStudent) return;
    setMoveSaving(true);
    setMoveError(null);
    try {
      await apiFetch(`/api/v1/admin/students/${movingStudent.id}/move`, {
        method: 'POST',
        body: JSON.stringify({
          department: move.department,
          section: move.section,
          studyYear: Number(move.studyYear),
          semester: Number(move.semester),
          reason: moveReason,
        }),
      });
      setMovingStudent(null);
      await load();
    } catch (err: any) {
      setMoveError(err?.message || 'Could not update student enrollment.');
    } finally {
      setMoveSaving(false);
    }
  };

  const toggleStatus = async (s: UserSummary) => {
    setActionError(null);
    const next = s.status === 'suspended' ? 'active' : 'suspended';
    try {
      await apiFetch(`/api/v1/admin/students/${s.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: next }),
      });
      await load();
    } catch (err: any) {
      setActionError(err?.message || 'Could not update student status.');
    }
  };

  const exportCsv = () => {
    const lines = [
      ['USN', 'Name', 'Department', 'Year', 'Semester', 'Section', 'Status'].join(','),
      ...filtered.map((s) =>
        [
          s.loginId.toUpperCase(),
          `"${s.fullName.replace(/"/g, '""')}"`,
          s.enrollment?.departmentCode ?? '',
          s.enrollment?.studyYear ?? '',
          s.enrollment?.semester ?? '',
          s.enrollment?.sectionCode ?? '',
          s.status,
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jams-students.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const validSems = move.studyYear ? semestersForYear(Number(move.studyYear)) : [];
  const canSaveMove = Boolean(move.department && move.section && move.studyYear && move.semester && moveReason.trim().length >= 3);

  return (
    <AppShell title="Students & Enrollments">
      {ac.isError && (
        <div className="mb-3">
          <Alert tone="warn" title="Could not load department and section filters">
            <Button size="sm" variant="secondary" className="mt-1" onClick={ac.refetch}>Retry</Button>
          </Alert>
        </div>
      )}

      <Card className="mb-4">
        <div className="grid gap-3 sm:grid-cols-5">
          <Input placeholder="Search USN or name…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select aria-label="Filter by department" value={deptFilter} disabled={ac.isLoading} onChange={(e) => setDeptFilter(e.target.value)}>
            <option value="">{ac.isLoading ? 'Loading…' : 'All departments'}</option>
            {depts.map((d) => <option key={d.id} value={d.code}>{d.code}</option>)}
          </Select>
          <Select aria-label="Filter by section" value={secFilter} disabled={ac.isLoading} onChange={(e) => setSecFilter(e.target.value)}>
            <option value="">{ac.isLoading ? 'Loading…' : 'All sections'}</option>
            {secs.map((s) => <option key={s.id} value={s.code}>Section {s.code}</option>)}
          </Select>
          <Select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </Select>
          <Button variant="secondary" onClick={exportCsv}>Export CSV</Button>
        </div>
      </Card>

      <Card className="mb-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Bulk Semester Rollover</h2>
            <p className="text-xs text-slate-500">Preview and promote active students from one semester to the next.</p>
          </div>
          <div className="flex items-center gap-2">
            <Select aria-label="From semester" value={rolloverFrom} onChange={(e) => setRolloverFrom(e.target.value)} className="w-40">
              {[1, 2, 3, 4, 5, 6, 7].map((s) => <option key={s} value={s}>From Sem {s}</option>)}
            </Select>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                setActionError(null);
                try {
                  const res = await apiFetch('/api/v1/admin/students/rollover-preview', {
                    method: 'POST',
                    body: JSON.stringify({ fromSemester: Number(rolloverFrom) }),
                  });
                  setRolloverPreview(res);
                } catch (err: any) {
                  setActionError(err?.message || 'Could not preview semester rollover.');
                }
              }}
            >
              Preview Rollover
            </Button>
          </div>
        </div>
        {rolloverPreview && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
            <span>
              <strong className="tabular-nums">{rolloverPreview.eligibleCount}</strong> student(s) eligible to move from Semester {rolloverPreview.fromSemester} to Semester {rolloverPreview.toSemester} (Year {rolloverPreview.toYear}).
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setRolloverPreview(null)}>Cancel</Button>
              <Button
                size="sm"
                disabled={rolloverPreview.eligibleCount === 0}
                onClick={async () => {
                  setActionError(null);
                  try {
                    await apiFetch('/api/v1/admin/students/rollover', {
                      method: 'POST',
                      body: JSON.stringify({ fromSemester: rolloverPreview.fromSemester }),
                    });
                    setRolloverPreview(null);
                    await load();
                  } catch (err: any) {
                    setActionError(err?.message || 'Could not complete rollover.');
                  }
                }}
              >
                Confirm Rollover
              </Button>
            </div>
          </div>
        )}
      </Card>

      {actionError && <div className="mb-4"><Alert tone="bad">{actionError}</Alert></div>}
      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      {!loading && !error && (
        <Card padding={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">USN</th>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Enrollment</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold uppercase">{s.loginId}</td>
                    <td className="px-4 py-3 font-medium">{s.fullName}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{formatEnrollmentLabel(s.enrollment)}</td>
                    <td className="px-4 py-3 capitalize">{s.status}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openMove(s)}>Change class</Button>
                        <Button size="sm" variant="ghost" onClick={() => toggleStatus(s)}>
                          {s.status === 'suspended' ? 'Activate' : 'Suspend'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(movingStudent)}
        onClose={() => setMovingStudent(null)}
        title={movingStudent ? `Change class: ${movingStudent.fullName}` : 'Change class'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setMovingStudent(null)}>Cancel</Button>
            <Button loading={moveSaving} disabled={!canSaveMove} onClick={confirmMove}>Save</Button>
          </>
        }
      >
        <Alert tone="info">The current enrollment ends and a new one begins. Past submissions and marks are preserved.</Alert>
        {moveError && <div className="mt-3"><Alert tone="bad">{moveError}</Alert></div>}
        {ac.isLoading && <div className="mt-3 h-24 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />}
        {ac.isError && (
          <div className="mt-3">
            <ErrorPanel message={ac.error || undefined} onRetry={ac.refetch} />
          </div>
        )}
        {!ac.isLoading && !ac.isError && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Department" required>
              {(p) => (
                <Select {...p} value={move.department} disabled={!depts.length} onChange={(e) => setMove({ ...move, department: e.target.value })}>
                  <option value="">{depts.length ? 'Select…' : 'No departments'}</option>
                  {depts.map((d) => <option key={d.id} value={d.code}>{d.code}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Section" required>
              {(p) => (
                <Select {...p} value={move.section} disabled={!secs.length} onChange={(e) => setMove({ ...move, section: e.target.value })}>
                  <option value="">{secs.length ? 'Select…' : 'No sections'}</option>
                  {secs.map((s) => <option key={s.id} value={s.code}>{s.code}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Studying year" required>
              {(p) => (
                <Select
                  {...p}
                  value={move.studyYear}
                  onChange={(e) => {
                    const ny = Number(e.target.value);
                    const curSem = Number(move.semester);
                    const keepSem = ny >= 1 && curSem >= ny * 2 - 1 && curSem <= ny * 2;
                    setMove({ ...move, studyYear: e.target.value, semester: keepSem ? move.semester : '' });
                  }}
                >
                  <option value="">Select…</option>
                  {[1, 2, 3, 4].map((yr) => <option key={yr} value={yr}>{yr}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Semester" required>
              {(p) => (
                <Select {...p} value={move.semester} disabled={!validSems.length} onChange={(e) => setMove({ ...move, semester: e.target.value })}>
                  <option value="">{validSems.length ? 'Select…' : 'Choose year first…'}</option>
                  {validSems.map((x) => <option key={x} value={x}>{x}</option>)}
                </Select>
              )}
            </Field>
          </div>
        )}
        <Field label="Reason" required className="mt-3">
          {(p) => <Textarea {...p} value={moveReason} onChange={(e) => setMoveReason(e.target.value)} placeholder="e.g. Promoted to semester 6" />}
        </Field>
      </Modal>
    </AppShell>
  );
}

export function AdminLecturersPage() {
  const [lecturers, setLecturers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ lecturers: any[] }>('/api/v1/admin/lecturers');
      setLecturers(res.lecturers);
    } catch (err: any) {
      setError(err?.message || 'Could not load lecturers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const verify = async (id: string, action: 'approve' | 'reject') => {
    setActionError(null);
    const reason = action === 'reject' ? 'Credentials could not be verified with department roster.' : undefined;
    try {
      await apiFetch(`/api/v1/admin/lecturers/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ action, reason }),
      });
      await load();
    } catch (err: any) {
      setActionError(err?.message || 'Could not update lecturer verification.');
    }
  };

  return (
    <AppShell title="Lecturers & Verification">
      {actionError && <div className="mb-4"><Alert tone="bad">{actionError}</Alert></div>}
      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}
      <div className="space-y-3">
        {lecturers.map((l) => (
          <Card key={l.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <MetaLine parts={[l.employeeId, l.department, l.designation, `Status: ${l.status}`]} />
                <h3 className="mt-1 text-base font-semibold">{l.name}</h3>
                <p className="text-xs text-slate-500">{l.email} · {l.mobile}</p>
              </div>
              <div className="flex gap-2">
                {l.status === 'pending' && (
                  <>
                    <Button size="sm" onClick={() => verify(l.id, 'approve')}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => verify(l.id, 'reject')}>Reject</Button>
                  </>
                )}
                {l.status === 'active' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      setActionError(null);
                      try {
                        await apiFetch(`/api/v1/admin/lecturers/${l.id}/status`, {
                          method: 'POST',
                          body: JSON.stringify({ status: 'suspended' }),
                        });
                        await load();
                      } catch (err: any) {
                        setActionError(err?.message || 'Could not suspend lecturer.');
                      }
                    }}
                  >
                    Suspend
                  </Button>
                )}
                {l.status === 'suspended' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      setActionError(null);
                      try {
                        await apiFetch(`/api/v1/admin/lecturers/${l.id}/status`, {
                          method: 'POST',
                          body: JSON.stringify({ status: 'active' }),
                        });
                        await load();
                      } catch (err: any) {
                        setActionError(err?.message || 'Could not activate lecturer.');
                      }
                    }}
                  >
                    Activate
                  </Button>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}

export function AdminPasswordResetsPage() {
  const [requests, setRequests] = useState<PasswordResetRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [issuedTemp, setIssuedTemp] = useState<{ loginId: string; tempPassword: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ requests: PasswordResetRequest[] }>('/api/v1/admin/password-resets');
      setRequests(res.requests);
    } catch (err: any) {
      setError(err?.message || 'Could not load password reset requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const issueReset = async (r: PasswordResetRequest) => {
    setActionError(null);
    try {
      const res = await apiFetch<{ tempPassword: string }>(`/api/v1/admin/password-resets/${r.id}/issue`, { method: 'POST' });
      setIssuedTemp({ loginId: r.loginId.toUpperCase(), tempPassword: res.tempPassword });
      await load();
    } catch (err: any) {
      setActionError(err?.message || 'Could not issue temporary password.');
    }
  };

  const rejectReset = async (r: PasswordResetRequest) => {
    setActionError(null);
    try {
      await apiFetch(`/api/v1/admin/password-resets/${r.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ notes: 'Please verify identity in person at the office.' }),
      });
      await load();
    } catch (err: any) {
      setActionError(err?.message || 'Could not reject request.');
    }
  };

  return (
    <AppShell title="Password Reset Requests">
      {actionError && <div className="mb-4"><Alert tone="bad">{actionError}</Alert></div>}
      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}
      {!loading && !error && requests.length === 0 && <Alert tone="info">No password reset requests queued.</Alert>}

      <div className="space-y-3">
        {requests.map((r) => (
          <Card key={r.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <MetaLine parts={[r.role.toUpperCase(), r.loginId.toUpperCase(), `Status: ${r.status}`, formatDateTime(r.requestedAt)]} />
                <h3 className="mt-1 text-base font-semibold">{r.fullName}</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{r.reason}</p>
              </div>
              {r.status === 'pending' && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => issueReset(r)}>Issue Temp Password</Button>
                  <Button size="sm" variant="ghost" onClick={() => rejectReset(r)}>Reject</Button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={Boolean(issuedTemp)} onClose={() => setIssuedTemp(null)} title="One-Time Temporary Password">
        {issuedTemp && (
          <div className="space-y-3">
            <Alert tone="warn" title="Shown once only">
              Share this 16-character temporary password securely with <strong>{issuedTemp.loginId}</strong>. They will be required to change it immediately on next login.
            </Alert>
            <div className="flex items-center justify-between rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 font-mono text-sm font-bold dark:border-slate-700 dark:bg-slate-950">
              <span>{issuedTemp.tempPassword}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => navigator.clipboard?.writeText(issuedTemp.tempPassword)}
              >
                Copy
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}

export function AdminAcademicPage() {
  const ac = useAcademicData();
  const [lecturers, setLecturers] = useState<any[]>([]);
  const [lecLoading, setLecLoading] = useState(true);
  const [lecError, setLecError] = useState<string | null>(null);

  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [secCode, setSecCode] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subTitle, setSubTitle] = useState('');
  const [subDept, setSubDept] = useState('');
  const [subSem, setSubSem] = useState('5');

  const [asg, setAsg] = useState({ lecturerId: '', subjectId: '', sectionId: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const loadLecturers = useCallback(async () => {
    setLecLoading(true);
    setLecError(null);
    try {
      const res = await apiFetch<{ lecturers: any[] }>('/api/v1/admin/lecturers');
      setLecturers(res.lecturers);
    } catch (err: any) {
      setLecError(err?.message || 'Could not load lecturers.');
    } finally {
      setLecLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLecturers();
  }, [loadLecturers]);

  const activeLecs = lecturers.filter((l) => l.status === 'active');
  const depts = ac.data?.departments ?? [];
  const secs = ac.data?.sections ?? [];
  const subjects = ac.data?.subjects ?? [];

  return (
    <AppShell title="Academic Structure">
      {ac.isError && <ErrorPanel message={ac.error || undefined} onRetry={ac.refetch} />}
      {formError && <div className="mb-4"><Alert tone="bad">{formError}</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-base font-semibold">Add Department & Section</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setFormError(null);
              try {
                await apiFetch('/api/v1/admin/departments', { method: 'POST', body: JSON.stringify({ code: deptCode, name: deptName }) });
                setDeptCode('');
                setDeptName('');
                ac.refetch();
              } catch (err: any) {
                setFormError(err?.message || 'Could not add department.');
              }
            }}
            className="mb-4 flex flex-wrap gap-2"
          >
            <Input className="w-28" placeholder="Code (ECE)" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} required />
            <Input className="flex-1" placeholder="Full department name" value={deptName} onChange={(e) => setDeptName(e.target.value)} required />
            <Button type="submit" size="sm">Add Dept</Button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setFormError(null);
              try {
                await apiFetch('/api/v1/admin/sections', { method: 'POST', body: JSON.stringify({ code: secCode }) });
                setSecCode('');
                ac.refetch();
              } catch (err: any) {
                setFormError(err?.message || 'Could not add section.');
              }
            }}
            className="flex gap-2"
          >
            <Input className="w-40" placeholder="Section (e.g. E)" value={secCode} onChange={(e) => setSecCode(e.target.value)} required />
            <Button type="submit" size="sm" variant="secondary">Add Section</Button>
          </form>

          <div className="mt-4 text-xs text-slate-500">
            Active: {depts.map((d) => d.code).join(', ')} · Sections: {secs.map((s) => s.code).join(', ')}
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-semibold">Add Subject</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setFormError(null);
              try {
                await apiFetch('/api/v1/admin/subjects', {
                  method: 'POST',
                  body: JSON.stringify({ code: subCode, title: subTitle, departmentId: subDept, semester: Number(subSem) }),
                });
                setSubCode('');
                setSubTitle('');
                ac.refetch();
              } catch (err: any) {
                setFormError(err?.message || 'Could not add subject.');
              }
            }}
            className="space-y-3"
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <Input placeholder="Code (BCS504)" value={subCode} onChange={(e) => setSubCode(e.target.value)} required />
              <Input placeholder="Subject title" value={subTitle} onChange={(e) => setSubTitle(e.target.value)} required />
              <Select aria-label="Subject department" value={subDept} disabled={ac.isLoading || !depts.length} onChange={(e) => setSubDept(e.target.value)} required>
                <option value="">{ac.isLoading ? 'Loading…' : 'Department…'}</option>
                {depts.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
              </Select>
              <Select aria-label="Subject semester" value={subSem} onChange={(e) => setSubSem(e.target.value)}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={s}>Semester {s}</option>)}
              </Select>
            </div>
            <Button type="submit" size="sm" disabled={!subDept}>Add Subject</Button>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="mb-3 text-base font-semibold">Assign Lecturer to Subject & Section</h2>
          {lecError && (
            <div className="mb-3">
              <Alert tone="bad" title="Could not load lecturers">
                <Button size="sm" variant="secondary" className="mt-1" onClick={loadLecturers}>Retry</Button>
              </Alert>
            </div>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setFormError(null);
              try {
                await apiFetch('/api/v1/admin/class-assignments', {
                  method: 'POST',
                  body: JSON.stringify({ ...asg, sectionId: asg.sectionId || null }),
                });
                setAsg({ lecturerId: '', subjectId: '', sectionId: '' });
                ac.refetch();
              } catch (err: any) {
                setFormError(err?.message || 'Could not assign class.');
              }
            }}
            className="grid gap-3 sm:grid-cols-4"
          >
            <Select
              aria-label="Lecturer"
              value={asg.lecturerId}
              disabled={lecLoading || !activeLecs.length}
              onChange={(e) => setAsg({ ...asg, lecturerId: e.target.value })}
              required
            >
              <option value="">{lecLoading ? 'Loading lecturers…' : activeLecs.length ? 'Select lecturer…' : 'No active approved lecturers'}</option>
              {activeLecs.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.employeeId})</option>)}
            </Select>
            <Select
              aria-label="Subject"
              value={asg.subjectId}
              disabled={ac.isLoading || !subjects.length}
              onChange={(e) => setAsg({ ...asg, subjectId: e.target.value })}
              required
            >
              <option value="">{ac.isLoading ? 'Loading subjects…' : 'Select subject…'}</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.title} (S{s.semester})</option>)}
            </Select>
            <Select aria-label="Section" value={asg.sectionId} onChange={(e) => setAsg({ ...asg, sectionId: e.target.value })}>
              <option value="">All sections</option>
              {secs.map((s) => <option key={s.id} value={s.id}>Section {s.code}</option>)}
            </Select>
            <Button type="submit" disabled={!asg.lecturerId || !asg.subjectId}>Assign Class</Button>
          </form>

          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {(ac.data?.offerings ?? []).map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span>
                  <strong>{o.lecturerName}</strong> → <span className="font-mono">{o.subjectCode}</span> {o.subjectTitle}
                </span>
                <MetaLine parts={[o.departmentCode, `Sem ${o.semester}`, o.sectionCode ? `Sec ${o.sectionCode}` : 'All sections']} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}

export function AdminAnnouncementsPage() {
  const ac = useAcademicData();
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scope, setScope] = useState<'college' | 'department' | 'class'>('college');
  const [departmentId, setDepartmentId] = useState('');
  const [semester, setSemester] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await apiFetch<{ items: AnnouncementItem[] }>('/api/v1/admin/announcements');
      setItems(res.items);
    } catch (err: any) {
      setLoadError(err?.message || 'Could not load announcements.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (scope !== 'college' && !departmentId) {
      setFormError('Select a department.');
      return;
    }
    if (scope === 'class' && !semester) {
      setFormError('Select a semester.');
      return;
    }
    if (title.trim().length < 3) {
      setFormError('Title must be at least 3 characters.');
      return;
    }
    if (body.trim().length < 5) {
      setFormError('Message must be at least 5 characters.');
      return;
    }

    setSaving(true);
    try {
      await apiFetch('/api/v1/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          scope,
          departmentId: scope === 'college' ? null : departmentId,
          semester: scope === 'class' ? Number(semester) : null,
          sectionId: scope === 'class' ? sectionId || null : null,
          title: title.trim(),
          body: body.trim(),
        }),
      });
      setTitle('');
      setBody('');
      setFormSuccess('Announcement published.');
      await load();
    } catch (err: any) {
      setFormError(err?.message || 'Could not publish announcement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="College Announcements">
      <Card className="mb-6">
        {ac.isError && <div className="mb-3"><ErrorPanel message={ac.error || undefined} onRetry={ac.refetch} /></div>}
        {formError && <div className="mb-3"><Alert tone="bad">{formError}</Alert></div>}
        {formSuccess && <div className="mb-3"><Alert tone="good">{formSuccess}</Alert></div>}
        <form onSubmit={handlePublish} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Scope">
              {(p) => (
                <Select
                  {...p}
                  value={scope}
                  onChange={(e) => {
                    const nextScope = e.target.value as 'college' | 'department' | 'class';
                    setScope(nextScope);
                    setFormError(null);
                    if (nextScope === 'college') {
                      setDepartmentId('');
                      setSemester('');
                      setSectionId('');
                    } else if (nextScope === 'department') {
                      setSemester('');
                      setSectionId('');
                    }
                  }}
                >
                  <option value="college">College-wide</option>
                  <option value="department">Department</option>
                  <option value="class">Specific Class</option>
                </Select>
              )}
            </Field>
            {scope !== 'college' && (
              <Field label="Department" required>
                {(p) => (
                  <Select {...p} value={departmentId} disabled={ac.isLoading} onChange={(e) => setDepartmentId(e.target.value)} required>
                    <option value="">{ac.isLoading ? 'Loading…' : 'Select…'}</option>
                    {(ac.data?.departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
                  </Select>
                )}
              </Field>
            )}
            {scope === 'class' && (
              <>
                <Field label="Semester" required>
                  {(p) => (
                    <Select {...p} value={semester} onChange={(e) => setSemester(e.target.value)} required>
                      <option value="">Select…</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={s}>Semester {s}</option>)}
                    </Select>
                  )}
                </Field>
                <Field label="Section">
                  {(p) => (
                    <Select {...p} value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
                      <option value="">All sections</option>
                      {(ac.data?.sections ?? []).map((s) => <option key={s.id} value={s.id}>Section {s.code}</option>)}
                    </Select>
                  )}
                </Field>
              </>
            )}
          </div>
          <Field label="Title" required help="Minimum 3 characters.">
            {(p) => <Input {...p} value={title} minLength={3} maxLength={140} onChange={(e) => setTitle(e.target.value)} required />}
          </Field>
          <Field label="Message" required help="Minimum 5 characters.">
            {(p) => <Textarea {...p} value={body} minLength={5} maxLength={2000} onChange={(e) => setBody(e.target.value)} required />}
          </Field>
          <Button type="submit" loading={saving}>Publish Announcement</Button>
        </form>
      </Card>

      {loadError && <div className="mb-4"><ErrorPanel message={loadError} onRetry={load} /></div>}

      <div className="space-y-3">
        {items.map((a) => (
          <Card key={a.id}>
            <MetaLine parts={[a.scope.toUpperCase(), a.departmentCode, a.authorName, formatDate(a.createdAt)]} />
            <h3 className="mt-1 text-base font-semibold">{a.title}</h3>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{a.body}</p>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}

export function AdminCalendarPage() {
  const ac = useAcademicData();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'exam' | 'seminar' | 'holiday' | 'general'>('general');
  const [departmentId, setDepartmentId] = useState('');
  const [startsAt, setStartsAt] = useState(() => new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 16));
  const [location, setLocation] = useState('JNNCE Campus');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await apiFetch<{ events: CalendarEvent[] }>('/api/v1/admin/calendar');
      setEvents(res.events);
    } catch (err: any) {
      setLoadError(err?.message || 'Could not load calendar events.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    if (title.trim().length < 3) {
      setFormError('Event title must be at least 3 characters.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/v1/admin/calendar', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          category,
          departmentId: departmentId || null,
          startsAt,
          endsAt: startsAt,
          location,
        }),
      });
      setTitle('');
      setFormSuccess('Calendar event added and shared with students and faculty.');
      await load();
    } catch (err: any) {
      setFormError(err?.message || 'Could not add calendar event.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Calendar Oversight">
      <Card className="mb-6">
        {formError && <div className="mb-3"><Alert tone="bad">{formError}</Alert></div>}
        {formSuccess && <div className="mb-3"><Alert tone="good">{formSuccess}</Alert></div>}
        <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input placeholder="Event title (min 3 chars)" minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} required />
          <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as any)}>
            <option value="exam">Exam</option>
            <option value="seminar">Seminar</option>
            <option value="holiday">Holiday</option>
            <option value="general">General</option>
          </Select>
          <Select aria-label="Department" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">All Departments</option>
            {(ac.data?.departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
          </Select>
          <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
          <div className="flex gap-2">
            <Input placeholder="Location" value={location} onChange={(e) => setLocation(e.target.value)} />
            <Button type="submit" loading={saving}>Add</Button>
          </div>
        </form>
      </Card>
      {loadError && <div className="mb-4"><ErrorPanel message={loadError} onRetry={load} /></div>}
      <div className="space-y-3">
        {events.map((ev) => (
          <Card key={ev.id}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <MetaLine parts={[ev.category.toUpperCase(), ev.location, ev.departmentCode || 'All Departments']} />
                <h3 className="mt-1 text-base font-semibold">{ev.title}</h3>
              </div>
              <span className="font-mono text-xs text-slate-500">{formatDateTime(ev.startsAt)}</span>
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}

export function AdminAuditPage() {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    apiFetch<{ items: AuditLogItem[]; total: number }>(`/api/v1/admin/audit?page=${page}`)
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((err: any) => {
        setError(err?.message || 'Could not load audit logs.');
      });
  }, [page]);

  return (
    <AppShell title="Audit Logs">
      {error && <div className="mb-4"><Alert tone="bad">{error}</Alert></div>}
      <Card padding={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {items.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{formatDateTime(a.createdAt)}</td>
                  <td className="px-4 py-3 font-mono text-xs">{a.actorRole} · {a.actorLoginId}</td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{a.action}</td>
                  <td className="px-4 py-3">{a.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
        <span className="tabular-nums">Total entries: {total}</span>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button size="sm" variant="secondary" disabled={page * 20 >= total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>
    </AppShell>
  );
}
