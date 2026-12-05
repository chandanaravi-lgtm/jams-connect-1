import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../layouts/AppShell';
import { useAuth } from '../../context/auth';
import { apiFetch, formatDateTime } from '../../lib/api';
import { formatEnrollmentLabel } from '../../shared/rules';
import type { AnnouncementItem, CalendarEvent, StudentAssignment, StudentTestItem } from '../../shared/types';
import { Alert, Card, ErrorPanel, MetaLine } from '../../components/ui';

interface StudentDashboardData {
  counts: {
    pendingAssignments: number;
    overdueAssignments: number;
    openTests: number;
    completedTests: number;
    savedResources: number;
  };
  assignments: StudentAssignment[];
  tests: StudentTestItem[];
  announcements: AnnouncementItem[];
  upcomingEvents: CalendarEvent[];
}

export function StudentHomePage() {
  const { user } = useAuth();
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<StudentDashboardData>('/api/v1/student/dashboard');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell title="Student Dashboard">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Welcome, {user?.fullName}</h2>
          <MetaLine parts={[user?.loginId.toUpperCase(), formatEnrollmentLabel(user?.enrollment)]} />
        </div>
        <Link
          to="/student/assignments"
          className="inline-flex min-h-[2.5rem] items-center rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap"
        >
          View Assignments
        </Link>
      </div>

      {error && <ErrorPanel message={error} onRetry={load} />}

      {loading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
          ))}
        </div>
      )}

      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Assignments</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.counts.pendingAssignments}</p>
              {data.counts.overdueAssignments > 0 && (
                <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400 tabular-nums">
                  {data.counts.overdueAssignments} overdue
                </p>
              )}
            </Card>
            <Card>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Open Tests</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.counts.openTests}</p>
            </Card>
            <Card>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed Tests</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.counts.completedTests}</p>
            </Card>
            <Card>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Saved Resources</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.counts.savedResources}</p>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-semibold">Upcoming Assignments</h3>
                <Link to="/student/assignments" className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400">
                  All assignments
                </Link>
              </div>
              {data.assignments.length === 0 ? (
                <Alert tone="info">No assignments published for your class yet.</Alert>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.assignments.map((a) => (
                    <div key={a.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold">{a.title}</p>
                        <span
                          className={`text-xs font-semibold capitalize ${
                            a.bucket === 'overdue'
                              ? 'text-red-600 dark:text-red-400'
                              : a.bucket === 'submitted'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {a.bucket}
                        </span>
                      </div>
                      <MetaLine parts={[a.subjectCode, `Due ${formatDateTime(a.dueAt)}`, `${a.maxMarks} marks`]} />
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-semibold">Recent Announcements</h3>
                <Link to="/student/announcements" className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400">
                  View all
                </Link>
              </div>
              {data.announcements.length === 0 ? (
                <Alert tone="info">No announcements at this time.</Alert>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.announcements.map((ann) => (
                    <div key={ann.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-sm font-semibold">{ann.title}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{ann.body}</p>
                      <MetaLine parts={[ann.authorName, ann.scope, formatDateTime(ann.createdAt)]} />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold">Upcoming Calendar Events</h3>
              <Link to="/student/calendar" className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400">
                Full calendar
              </Link>
            </div>
            {data.upcomingEvents.length === 0 ? (
              <Alert tone="info">No upcoming calendar events scheduled.</Alert>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.upcomingEvents.map((ev) => (
                  <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="text-sm font-semibold">{ev.title}</p>
                      <MetaLine parts={[ev.category.toUpperCase(), ev.location, ev.departmentCode || 'All Departments']} />
                    </div>
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                      {formatDateTime(ev.startsAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </AppShell>
  );
}
