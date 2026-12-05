import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppShell } from '../../layouts/AppShell';
import { useAuth } from '../../context/auth';
import { apiFetch, formatDate, formatDateTime, uploadFile } from '../../lib/api';
import type { AnnouncementItem, CalendarEvent, ClassOffering, DoubtItem, FileRef } from '../../shared/types';
import { Alert, Button, Card, ErrorPanel, Field, FileViewerModal, Input, MetaLine, Modal, Select, Textarea } from '../../components/ui';

function useLecturerClasses() {
  const [classes, setClasses] = useState<ClassOffering[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ classes: ClassOffering[] }>('/api/v1/lecturer/classes');
      setClasses(res.classes);
    } catch (err: any) {
      setError(err?.message || 'Could not load your assigned classes.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { classes, isLoading, isError: Boolean(error), error, refetch };
}

function AudiencePicker({
  value,
  onChange,
  classesState,
}: {
  value: string;
  onChange: (val: string) => void;
  classesState: ReturnType<typeof useLecturerClasses>;
}) {
  if (classesState.isLoading) {
    return <div className="h-10 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />;
  }
  if (classesState.isError) {
    return <ErrorPanel message={classesState.error || undefined} onRetry={classesState.refetch} />;
  }
  if (!classesState.classes.length) {
    return (
      <Alert tone="warn" title="No classes assigned">
        Ask the college administrator to assign a subject and class to your profile first.
      </Alert>
    );
  }
  return (
    <Field label="Target Class" required>
      {(p) => (
        <Select {...p} value={value} onChange={(e) => onChange(e.target.value)} required>
          <option value="">Select…</option>
          {classesState.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.subject.code} · {c.subject.title} — {c.departmentCode} Sem {c.semester} {c.section ? `Sec ${c.section}` : 'All sections'}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export function LecturerHomePage() {
  const { user } = useAuth();
  const [data, setData] = useState<{ counts: Record<string, number>; classes: ClassOffering[]; upcomingEvents?: CalendarEvent[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ counts: Record<string, number>; classes: ClassOffering[]; upcomingEvents?: CalendarEvent[] }>('/api/v1/lecturer/dashboard');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load lecturer dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell title="Lecturer Dashboard">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">{user?.fullName}</h2>
          <MetaLine parts={[user?.loginId.toUpperCase(), user?.lecturerProfile?.departmentCode, user?.lecturerProfile?.designation]} />
        </div>
        <Link
          to="/lecturer/resources?new=1"
          className="inline-flex min-h-[2.5rem] items-center rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap"
        >
          Publish Resource
        </Link>
      </div>

      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <p className="text-xs text-slate-500">Assigned Classes</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.counts.classes}</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-500">Pending Evaluations</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.counts.pendingEvaluations}</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-500">Open Doubts</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.counts.openDoubts}</p>
            </Card>
            <Card>
              <p className="text-xs text-slate-500">Published Tests</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{data.counts.tests}</p>
            </Card>
          </div>

          <Card>
            <h3 className="mb-3 text-base font-semibold">Your Assigned Classes</h3>
            {data.classes.length === 0 ? (
              <Alert tone="info">No classes assigned yet.</Alert>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.classes.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="text-sm font-semibold">
                        <span className="font-mono">{c.subject.code}</span> · {c.subject.title}
                      </p>
                      <MetaLine parts={[c.departmentCode, `Semester ${c.semester}`, c.section ? `Section ${c.section}` : 'All sections', c.academicYear]} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold">Upcoming Calendar Events</h3>
              <Link to="/lecturer/calendar" className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400">
                Full calendar
              </Link>
            </div>
            {!data.upcomingEvents || data.upcomingEvents.length === 0 ? (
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

export function LecturerResourcesPage() {
  const [searchParams] = useSearchParams();
  const [creating, setCreating] = useState(searchParams.get('new') === '1');
  const classesState = useLecturerClasses();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [classId, setClassId] = useState('');
  const [kind, setKind] = useState<'notes' | 'question_paper' | 'video'>('notes');
  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState('Unit 1');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: any[] }>('/api/v1/lecturer/resources');
      setItems(res.items);
    } catch (err: any) {
      setError(err?.message || 'Could not load resources.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setSaving(true);
    try {
      let fileId: string | null = null;
      if (file && kind !== 'video') {
        const up = await uploadFile(file);
        fileId = up.id;
      }
      await apiFetch('/api/v1/lecturer/resources', {
        method: 'POST',
        body: JSON.stringify({ classId, kind, title, unit, academicYear, description, videoUrl: kind === 'video' ? videoUrl : null, fileId }),
      });
      setCreating(false);
      setTitle('');
      setDescription('');
      setVideoUrl('');
      setFile(null);
      await load();
    } catch (err: any) {
      setFormErr(err?.message || 'Could not publish resource.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Course Resources">
      <div className="mb-5 flex justify-end">
        <Button onClick={() => setCreating((v) => !v)}>{creating ? 'Close form' : 'Publish Resource'}</Button>
      </div>

      {creating && (
        <Card className="mb-6">
          <h2 className="mb-4 text-base font-semibold">Upload Study Resource</h2>
          {formErr && <div className="mb-3"><Alert tone="bad">{formErr}</Alert></div>}
          <form onSubmit={handleCreate} className="space-y-4">
            <AudiencePicker value={classId} onChange={setClassId} classesState={classesState} />
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Type" required>
                {(p) => (
                  <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as any)}>
                    <option value="notes">Lecture Notes</option>
                    <option value="question_paper">Question Paper</option>
                    <option value="video">Video Lecture</option>
                  </Select>
                )}
              </Field>
              <Field label="Unit / Section" required>
                {(p) => <Input {...p} value={unit} onChange={(e) => setUnit(e.target.value)} required />}
              </Field>
              <Field label="Academic Year" required>
                {(p) => <Input {...p} value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} required />}
              </Field>
            </div>
            <Field label="Title" required>
              {(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} required />}
            </Field>
            <Field label="Description">
              {(p) => <Textarea {...p} value={description} onChange={(e) => setDescription(e.target.value)} />}
            </Field>
            {kind === 'video' ? (
              <Field label="Video URL" required>
                {(p) => <Input {...p} type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://..." required />}
              </Field>
            ) : (
              <Field label="Document File (PDF, TXT, DOCX, Image)">
                {(p) => <input {...p} type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />}
              </Field>
            )}
            <Button type="submit" loading={saving} disabled={!classId}>
              Publish
            </Button>
          </form>
        </Card>
      )}

      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      <div className="grid gap-4 md:grid-cols-2">
        {items.map((r) => (
          <Card key={r.id}>
            <MetaLine parts={[r.subjectCode, r.kind.replace('_', ' '), r.unit, r.academicYear]} />
            <h3 className="mt-1 text-base font-semibold">{r.title}</h3>
            {r.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{r.description}</p>}
            <div className="mt-2">
              <MetaLine parts={[`${r.departmentCode} Sem ${r.semester}`, formatDate(r.createdAt)]} />
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}

export function LecturerAssignmentsPage() {
  const classesState = useLecturerClasses();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueAt, setDueAt] = useState(() => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 16));
  const [maxMarks, setMaxMarks] = useState('20');
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const [rosterAsg, setRosterAsg] = useState<any | null>(null);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [evalTarget, setEvalTarget] = useState<any | null>(null);
  const [marks, setMarks] = useState('');
  const [reward, setReward] = useState('');
  const [remarks, setRemarks] = useState('');
  const [fbFile, setFbFile] = useState<File | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evalErr, setEvalErr] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ file: FileRef; title: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: any[] }>('/api/v1/lecturer/assignments');
      setItems(res.items);
    } catch (err: any) {
      setError(err?.message || 'Could not load assignments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setSaving(true);
    try {
      await apiFetch('/api/v1/lecturer/assignments', {
        method: 'POST',
        body: JSON.stringify({ classId, title, instructions, dueAt, maxMarks: Number(maxMarks) }),
      });
      setCreating(false);
      setTitle('');
      setInstructions('');
      await load();
    } catch (err: any) {
      setFormErr(err?.message || 'Could not create assignment.');
    } finally {
      setSaving(false);
    }
  };

  const openRoster = async (asg: any) => {
    setRosterAsg(asg);
    try {
      const res = await apiFetch<{ submissions: any[] }>(`/api/v1/lecturer/assignments/${asg.id}/submissions`);
      setSubmissions(res.submissions);
    } catch (err: any) {
      setError(err?.message || 'Could not load submissions.');
    }
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalTarget) return;
    setEvalErr(null);
    setEvaluating(true);
    try {
      let feedbackFileId: string | undefined;
      if (fbFile) {
        const up = await uploadFile(fbFile);
        feedbackFileId = up.id;
      }
      await apiFetch(`/api/v1/lecturer/submissions/${evalTarget.id}/evaluate`, {
        method: 'POST',
        body: JSON.stringify({ marks: Number(marks), reward: reward || null, remarks, feedbackFileId, release: true }),
      });
      setEvalTarget(null);
      setFbFile(null);
      if (rosterAsg) await openRoster(rosterAsg);
      await load();
    } catch (err: any) {
      setEvalErr(err?.message || 'Could not save evaluation.');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <AppShell title="Manage Assignments">
      <div className="mb-5 flex justify-end">
        <Button onClick={() => setCreating((v) => !v)}>{creating ? 'Close form' : 'Create Assignment'}</Button>
      </div>

      {creating && (
        <Card className="mb-6">
          {formErr && <div className="mb-3"><Alert tone="bad">{formErr}</Alert></div>}
          <form onSubmit={handleCreate} className="space-y-4">
            <AudiencePicker value={classId} onChange={setClassId} classesState={classesState} />
            <Field label="Assignment Title" required>
              {(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} required />}
            </Field>
            <Field label="Instructions" required>
              {(p) => <Textarea {...p} value={instructions} onChange={(e) => setInstructions(e.target.value)} required />}
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Due Date & Time" required>
                {(p) => <Input {...p} type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required />}
              </Field>
              <Field label="Maximum Marks" required>
                {(p) => <Input {...p} type="number" min={1} max={200} value={maxMarks} onChange={(e) => setMaxMarks(e.target.value)} required />}
              </Field>
            </div>
            <Button type="submit" loading={saving} disabled={!classId}>
              Publish Assignment
            </Button>
          </form>
        </Card>
      )}

      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      <div className="space-y-4">
        {items.map((a) => (
          <Card key={a.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <MetaLine parts={[a.subjectCode, `${a.departmentCode} Sem ${a.semester}`, `Due ${formatDateTime(a.dueAt)}`]} />
                <h3 className="mt-1 text-base font-semibold">{a.title}</h3>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {a.submissionCount} submissions · {a.evaluatedCount} evaluated · Max {a.maxMarks} marks
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => openRoster(a)}>
                Submissions ({a.submissionCount})
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={Boolean(rosterAsg)} onClose={() => setRosterAsg(null)} title={rosterAsg ? `Submissions: ${rosterAsg.title}` : 'Submissions'} maxWidth="max-w-2xl">
        {submissions.length === 0 ? (
          <Alert tone="info">No student submissions received yet.</Alert>
        ) : (
          <div className="space-y-3">
            {submissions.map((s) => (
              <div key={s.id} className="rounded-lg border border-slate-200 p-3.5 text-sm dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">
                    {s.studentName} <span className="font-mono text-xs text-slate-500">({s.studentUsn})</span>
                  </p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEvalTarget(s);
                      setMarks(String(s.evaluation?.marks ?? ''));
                      setReward(s.evaluation?.reward ?? '');
                      setRemarks(s.evaluation?.remarks ?? '');
                    }}
                  >
                    {s.evaluation ? 'Edit Evaluation' : 'Grade & Release'}
                  </Button>
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">{s.note}</p>
                {s.file && (
                  <Button size="sm" variant="ghost" className="mt-2" onClick={() => setViewing({ file: s.file, title: s.file.name })}>
                    View file ({s.file.name})
                  </Button>
                )}
                {s.evaluation && (
                  <p className="mt-2 text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                    Released: {s.evaluation.marks}/{rosterAsg?.maxMarks} · {s.evaluation.remarks}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(evalTarget)}
        onClose={() => setEvalTarget(null)}
        title={evalTarget ? `Evaluate ${evalTarget.studentName}` : 'Evaluate'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEvalTarget(null)}>Cancel</Button>
            <Button type="submit" form="eval-form" loading={evaluating}>Release Evaluation</Button>
          </>
        }
      >
        <form id="eval-form" onSubmit={handleEvaluate} className="space-y-3">
          {evalErr && <Alert tone="bad">{evalErr}</Alert>}
          <Field label={`Marks (0–${rosterAsg?.maxMarks ?? 20})`} required>
            {(p) => <Input {...p} type="number" min={0} max={rosterAsg?.maxMarks ?? 200} value={marks} onChange={(e) => setMarks(e.target.value)} required />}
          </Field>
          <Field label="Recognition / Tag (Optional)">
            {(p) => <Input {...p} value={reward} onChange={(e) => setReward(e.target.value)} placeholder="e.g. Top Submission" />}
          </Field>
          <Field label="Remarks">
            {(p) => <Textarea {...p} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}
          </Field>
          <Field label="Reviewed Feedback File (Optional)">
            {(p) => <input {...p} type="file" onChange={(e) => setFbFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />}
          </Field>
        </form>
      </Modal>

      <FileViewerModal file={viewing?.file ?? null} title={viewing?.title} onClose={() => setViewing(null)} />
    </AppShell>
  );
}

export function LecturerTestsPage() {
  const classesState = useLecturerClasses();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('15');
  const [prompt, setPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIndex, setCorrectIndex] = useState('0');
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr(null);
    try {
      const res = await apiFetch<{ items: any[] }>('/api/v1/lecturer/tests');
      setItems(res.items);
    } catch (err: any) {
      setLoadErr(err?.message || 'Could not load tests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setSaving(true);
    try {
      await apiFetch('/api/v1/lecturer/tests', {
        method: 'POST',
        body: JSON.stringify({
          classId,
          title,
          description,
          durationMinutes: Number(durationMinutes),
          startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
          questions: [{ prompt, options: [optA, optB, optC, optD], correctIndex: Number(correctIndex), marks: 5 }],
        }),
      });
      setCreating(false);
      setTitle('');
      setPrompt('');
      await load();
    } catch (err: any) {
      setFormErr(err?.message || 'Could not publish quiz.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Manage Tests">
      <div className="mb-5 flex justify-end">
        <Button onClick={() => setCreating((v) => !v)}>{creating ? 'Close builder' : 'New Quiz'}</Button>
      </div>

      {loadErr && <div className="mb-4"><ErrorPanel message={loadErr} onRetry={load} /></div>}

      {creating && (
        <Card className="mb-6">
          {formErr && <div className="mb-3"><Alert tone="bad">{formErr}</Alert></div>}
          <form onSubmit={handleCreate} className="space-y-4">
            <AudiencePicker value={classId} onChange={setClassId} classesState={classesState} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Quiz Title" required>{(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} required />}</Field>
              <Field label="Duration (minutes)" required>{(p) => <Input {...p} type="number" min={5} value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} required />}</Field>
            </div>
            <Field label="Description">{(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
            <Field label="Question 1" required>{(p) => <Input {...p} value={prompt} onChange={(e) => setPrompt(e.target.value)} required />}</Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input placeholder="Option A" value={optA} onChange={(e) => setOptA(e.target.value)} required />
              <Input placeholder="Option B" value={optB} onChange={(e) => setOptB(e.target.value)} required />
              <Input placeholder="Option C" value={optC} onChange={(e) => setOptC(e.target.value)} required />
              <Input placeholder="Option D" value={optD} onChange={(e) => setOptD(e.target.value)} required />
            </div>
            <Field label="Correct Option">
              {(p) => (
                <Select {...p} value={correctIndex} onChange={(e) => setCorrectIndex(e.target.value)}>
                  <option value="0">Option A</option>
                  <option value="1">Option B</option>
                  <option value="2">Option C</option>
                  <option value="3">Option D</option>
                </Select>
              )}
            </Field>
            <Button type="submit" loading={saving} disabled={!classId}>Publish Quiz</Button>
          </form>
        </Card>
      )}

      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      <div className="grid gap-4 md:grid-cols-2">
        {items.map((t) => (
          <Card key={t.id}>
            <MetaLine parts={[t.subjectCode, `${t.durationMinutes} min`, `${t.totalMarks} marks`]} />
            <h3 className="mt-1 text-base font-semibold">{t.title}</h3>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              {t.attemptCount} attempts{t.averagePct != null ? ` · Avg ${t.averagePct}%` : ''}
            </p>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}

export function LecturerAnnouncementsPage() {
  const classesState = useLecturerClasses();
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await apiFetch<{ items: AnnouncementItem[] }>('/api/v1/lecturer/announcements');
      setItems(res.items);
    } catch (err: any) {
      setLoadError(err?.message || 'Could not load announcements.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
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
      await apiFetch('/api/v1/lecturer/announcements', {
        method: 'POST',
        body: JSON.stringify({ classId, title: title.trim(), body: body.trim() }),
      });
      setTitle('');
      setBody('');
      await load();
    } catch (err: any) {
      setFormError(err?.message || 'Could not publish announcement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Class Announcements">
      <Card className="mb-6">
        <h2 className="mb-3 text-base font-semibold">Post Class Notice</h2>
        {formError && <div className="mb-3"><Alert tone="bad">{formError}</Alert></div>}
        <form onSubmit={handlePost} className="space-y-3">
          <AudiencePicker value={classId} onChange={setClassId} classesState={classesState} />
          <Field label="Title" required help="Minimum 3 characters.">
            {(p) => <Input {...p} value={title} minLength={3} maxLength={140} onChange={(e) => setTitle(e.target.value)} required />}
          </Field>
          <Field label="Message" required help="Minimum 5 characters.">
            {(p) => <Textarea {...p} value={body} minLength={5} maxLength={1500} onChange={(e) => setBody(e.target.value)} required />}
          </Field>
          <Button type="submit" loading={saving} disabled={!classId}>Publish Announcement</Button>
        </form>
      </Card>
      {loadError && <div className="mb-4"><ErrorPanel message={loadError} onRetry={load} /></div>}
      <div className="space-y-3">
        {items.map((a) => (
          <Card key={a.id}>
            <MetaLine parts={[a.scope.toUpperCase(), a.subjectCode, a.authorName, formatDate(a.createdAt)]} />
            <h3 className="mt-1 text-base font-semibold">{a.title}</h3>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{a.body}</p>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}

export function LecturerDoubtsPage() {
  const [doubts, setDoubts] = useState<DoubtItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: DoubtItem[] }>('/api/v1/lecturer/doubts');
      setDoubts(res.items);
    } catch (err: any) {
      setError(err?.message || 'Could not load doubts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sendReply = async (id: string) => {
    setReplyError(null);
    const body = (replyText[id] || '').trim();
    if (body.length < 3) {
      setReplyError('Reply must be at least 3 characters.');
      return;
    }
    try {
      await apiFetch(`/api/v1/lecturer/doubts/${id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body, resolve: true }),
      });
      setReplyText((prev) => ({ ...prev, [id]: '' }));
      await load();
    } catch (err: any) {
      setReplyError(err?.message || 'Could not post reply.');
    }
  };

  return (
    <AppShell title="Student Doubts">
      {replyError && <div className="mb-4"><Alert tone="bad">{replyError}</Alert></div>}
      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}
      {!loading && !error && doubts.length === 0 && <Alert tone="info">No student questions in your subjects.</Alert>}
      <div className="space-y-4">
        {doubts.map((d) => (
          <Card key={d.id}>
            <MetaLine parts={[d.subjectCode, d.unit, `${d.studentName} (${d.studentUsn})`, d.resolved ? 'Resolved' : 'Open']} />
            <h3 className="mt-1 text-base font-semibold">{d.title}</h3>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{d.question}</p>
            {d.replies.map((r) => (
              <div key={r.id} className="mt-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-950">
                <MetaLine parts={[r.authorName, formatDateTime(r.createdAt)]} />
                <p className="mt-1">{r.body}</p>
              </div>
            ))}
            <div className="mt-3 flex gap-2">
              <Input
                aria-label={`Reply to ${d.title}`}
                value={replyText[d.id] || ''}
                onChange={(e) => setReplyText((prev) => ({ ...prev, [d.id]: e.target.value }))}
                placeholder="Write an answer…"
              />
              <Button size="sm" onClick={() => sendReply(d.id)}>Reply</Button>
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}

export function LecturerProgressPage() {
  const classesState = useLecturerClasses();
  const [classId, setClassId] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!classId && classesState.classes.length > 0) {
      setClassId(classesState.classes[0].id);
    }
  }, [classId, classesState.classes]);

  useEffect(() => {
    if (!classId) return;
    setLoading(true);
    apiFetch<{ students: any[] }>(`/api/v1/lecturer/progress?classId=${encodeURIComponent(classId)}`)
      .then((res) => setRows(res.students))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [classId]);

  return (
    <AppShell title="Class Progress">
      {classesState.isError && (
        <div className="mb-3">
          <ErrorPanel message={classesState.error || undefined} onRetry={classesState.refetch} />
        </div>
      )}
      <div className="mb-4 max-w-xl">
        <Select
          aria-label="Select class"
          value={classId}
          disabled={classesState.isLoading || !classesState.classes.length}
          onChange={(e) => setClassId(e.target.value)}
        >
          <option value="">
            {classesState.isLoading ? 'Loading classes…' : classesState.classes.length ? 'Choose a class…' : 'No classes assigned'}
          </option>
          {classesState.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.subject.code} · {c.subject.title} — Sem {c.semester} {c.section ? `Sec ${c.section}` : 'All sections'}
            </option>
          ))}
        </Select>
      </div>

      {loading && <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      {!loading && classId && (
        <Card padding={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">USN</th>
                  <th className="px-4 py-3 font-medium">Section</th>
                  <th className="px-4 py-3 text-right font-medium">Assignments</th>
                  <th className="px-4 py-3 text-right font-medium">Tests Avg</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      No students enrolled in this class yet.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.studentId}>
                      <td className="px-4 py-3 font-medium">{r.fullName}</td>
                      <td className="px-4 py-3 font-mono text-xs">{r.usn}</td>
                      <td className="px-4 py-3">{r.sectionCode}</td>
                      <td className="px-4 py-3 text-right font-mono">{r.submittedAssignments}/{r.totalAssignments}</td>
                      <td className="px-4 py-3 text-right font-mono">{r.averageTestPct != null ? `${r.averageTestPct}%` : '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </AppShell>
  );
}

export function LecturerCalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'week' | 'month'>('list');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ events: CalendarEvent[] }>('/api/v1/lecturer/calendar');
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
