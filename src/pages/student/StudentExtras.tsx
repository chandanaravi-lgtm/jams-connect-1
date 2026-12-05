import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../../layouts/AppShell';
import { apiFetch, formatDate, formatDateTime } from '../../lib/api';
import type { AnnouncementItem, CalendarEvent, DoubtItem, Subject } from '../../shared/types';
import { Alert, Button, Card, ErrorPanel, Field, Input, MetaLine, Select, Textarea } from '../../components/ui';

export function StudentCalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'week' | 'month'>('list');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ events: CalendarEvent[] }>('/api/v1/student/calendar');
      setEvents(res.events);
    } catch (err: any) {
      setError(err?.message || 'Could not load calendar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  const now = new Date();
  const weekEnd = new Date(now.getTime() + 7 * 86_400_000);
  const weekEvents = events.filter((e) => {
    const t = Date.parse(e.startsAt);
    return t >= now.getTime() - 86_400_000 && t <= weekEnd.getTime();
  });
  const monthEvents = events.filter((e) => {
    const d = new Date(e.startsAt);
    return !Number.isNaN(d.getTime()) && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  const shown = view === 'week' ? weekEvents : view === 'month' ? monthEvents : events;

  return (
    <AppShell title="Academic Calendar">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit dark:bg-slate-800/80">
          {(['list', 'week', 'month'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                view === v
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {v} view
            </button>
          ))}
        </div>
        <Button size="sm" variant="secondary" onClick={load} loading={loading}>
          Refresh
        </Button>
      </div>

      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      {!loading && !error && shown.length === 0 && (
        <Alert tone="info">No calendar events in this view.</Alert>
      )}

      <div className="space-y-3">
        {shown.map((ev) => (
          <Card key={ev.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <MetaLine parts={[ev.category.toUpperCase(), ev.location, ev.departmentCode || 'All Departments']} />
                <h2 className="mt-1 text-base font-semibold">{ev.title}</h2>
                {ev.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{ev.description}</p>}
              </div>
              <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                {formatDateTime(ev.startsAt)}
              </span>
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}

interface ProgressResponse {
  subjects: Array<{
    subjectId: string;
    subjectCode: string;
    subjectTitle: string;
    submittedAssignments: number;
    totalAssignments: number;
    averageAssignmentPct: number | null;
    completedTests: number;
    averageTestPct: number | null;
  }>;
  summary: {
    submittedCount: number;
    totalAssignments: number;
    averageAssignmentPct: number;
    averageTestPct: number;
  };
}

export function StudentProgressPage() {
  const [data, setData] = useState<ProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ProgressResponse>('/api/v1/student/progress');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load progress.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell title="Academic Progress">
      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <p className="text-xs text-slate-500 dark:text-slate-400">Assignments Submitted</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {data.summary.submittedCount} / {data.summary.totalAssignments}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-slate-500 dark:text-slate-400">Average Assignment Score</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.summary.averageAssignmentPct}%</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-500 dark:text-slate-400">Average Test Score</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.summary.averageTestPct}%</p>
            </Card>
          </div>

          <Card padding={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Subject</th>
                    <th className="px-4 py-3 text-right font-medium">Assignments</th>
                    <th className="px-4 py-3 text-right font-medium">Assignment Avg</th>
                    <th className="px-4 py-3 text-right font-medium">Tests Completed</th>
                    <th className="px-4 py-3 text-right font-medium">Test Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.subjects.map((s) => (
                    <tr key={s.subjectId}>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs font-semibold">{s.subjectCode}</span> · {s.subjectTitle}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {s.submittedAssignments}/{s.totalAssignments}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {s.averageAssignmentPct != null ? `${s.averageAssignmentPct}%` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{s.completedTests}</td>
                      <td className="px-4 py-3 text-right font-mono">
                        {s.averageTestPct != null ? `${s.averageTestPct}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}

export function StudentAnnouncementsPage() {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: AnnouncementItem[] }>('/api/v1/student/announcements');
      setItems(res.items);
    } catch (err: any) {
      setError(err?.message || 'Could not load announcements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell title="Announcements">
      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}
      {!loading && !error && items.length === 0 && <Alert tone="info">No announcements published yet.</Alert>}
      <div className="space-y-4">
        {items.map((a) => (
          <Card key={a.id}>
            <MetaLine parts={[a.pinned ? 'Pinned' : undefined, a.scope.toUpperCase(), a.subjectCode, a.authorName, formatDate(a.createdAt)]} />
            <h2 className="mt-1 text-base font-semibold">{a.title}</h2>
            <p className="mt-2 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">{a.body}</p>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}

export function StudentDoubtsPage() {
  const [doubts, setDoubts] = useState<DoubtItem[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectsLoading, setSubjectsLoading] = useState(true);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [subjectId, setSubjectId] = useState('');
  const [unit, setUnit] = useState('');
  const [title, setTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const loadSubjects = useCallback(async () => {
    setSubjectsLoading(true);
    setSubjectsError(null);
    try {
      const res = await apiFetch<{ subjects: Subject[] }>('/api/v1/student/subjects');
      setSubjects(res.subjects);
    } catch (err: any) {
      setSubjectsError(err?.message || 'Could not load your subjects.');
    } finally {
      setSubjectsLoading(false);
    }
  }, []);

  const loadDoubts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: DoubtItem[] }>('/api/v1/student/doubts');
      setDoubts(res.items);
    } catch (err: any) {
      setError(err?.message || 'Could not load doubts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubjects();
    loadDoubts();
  }, [loadSubjects, loadDoubts]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/v1/student/doubts', {
        method: 'POST',
        body: JSON.stringify({ subjectId, unit, title, question }),
      });
      setUnit('');
      setTitle('');
      setQuestion('');
      await loadDoubts();
    } catch (err: any) {
      setFormErr(err?.message || 'Could not post doubt.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/v1/student/doubts/${id}`, { method: 'DELETE' });
      await loadDoubts();
    } catch {
      // ignore
    }
  };

  return (
    <AppShell title="Ask a Doubt">
      <Card className="mb-6">
        <h2 className="mb-3 text-base font-semibold">New Question for Faculty</h2>
        {subjectsError && (
          <div className="mb-3">
            <Alert tone="bad" title="Could not load your subjects">
              <Button size="sm" variant="secondary" className="mt-2" onClick={loadSubjects}>
                Retry
              </Button>
            </Alert>
          </div>
        )}
        {formErr && <div className="mb-3"><Alert tone="bad">{formErr}</Alert></div>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Subject" required>
              {(p) => (
                <Select
                  {...p}
                  value={subjectId}
                  disabled={subjectsLoading || !subjects.length}
                  onChange={(e) => setSubjectId(e.target.value)}
                  required
                >
                  <option value="">
                    {subjectsLoading ? 'Loading subjects…' : subjects.length ? 'Select…' : 'No active subjects'}
                  </option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.title}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Unit / Topic" required>
              {(p) => <Input {...p} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. Unit 2 — Deadlocks" required />}
            </Field>
          </div>
          <Field label="Short Title" required>
            {(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Summarize your doubt" required />}
          </Field>
          <Field label="Question Details" required>
            {(p) => <Textarea {...p} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Describe what you tried and where you are stuck" required />}
          </Field>
          <Button type="submit" loading={submitting} disabled={subjectsLoading || !subjects.length}>
            Post Doubt
          </Button>
        </form>
      </Card>

      {error && <ErrorPanel message={error} onRetry={loadDoubts} />}
      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}
      {!loading && !error && doubts.length === 0 && <Alert tone="info">You have not asked any doubts yet.</Alert>}

      <div className="space-y-4">
        {doubts.map((d) => (
          <Card key={d.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <MetaLine parts={[d.subjectCode, d.unit, d.resolved ? 'Resolved' : 'Open', formatDateTime(d.createdAt)]} />
                <h3 className="mt-1 text-base font-semibold">{d.title}</h3>
              </div>
              {d.replies.length === 0 && (
                <Button size="sm" variant="ghost" onClick={() => handleDelete(d.id)}>
                  Delete
                </Button>
              )}
            </div>
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{d.question}</p>

            {d.replies.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                {d.replies.map((rep) => (
                  <div key={rep.id} className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-950">
                    <MetaLine parts={[rep.authorName, formatDateTime(rep.createdAt)]} />
                    <p className="mt-1 text-slate-800 dark:text-slate-200">{rep.body}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
