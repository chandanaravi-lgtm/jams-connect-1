import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../../layouts/AppShell';
import { apiFetch, formatDateTime, uploadFile } from '../../lib/api';
import type { FileRef, StudentAssignment } from '../../shared/types';
import { Alert, Button, Card, ErrorPanel, Field, FileViewerModal, MetaLine, Modal, Textarea } from '../../components/ui';

export function StudentAssignmentsPage() {
  const [items, setItems] = useState<StudentAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'given' | 'submitted' | 'overdue'>('all');

  const [submittingFor, setSubmittingFor] = useState<StudentAssignment | null>(null);
  const [note, setNote] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  const [viewing, setViewing] = useState<{ file: FileRef; title: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: StudentAssignment[] }>('/api/v1/student/assignments');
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

  const filtered = tab === 'all' ? items : items.filter((a) => a.bucket === tab);

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittingFor) return;
    setSubmitErr(null);
    setSubmitting(true);
    try {
      let fileId: string | null = null;
      if (selectedFile) {
        const uploaded = await uploadFile(selectedFile);
        fileId = uploaded.id;
      }
      await apiFetch(`/api/v1/student/assignments/${submittingFor.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ note, fileId }),
      });
      setSubmittingFor(null);
      setNote('');
      setSelectedFile(null);
      await load();
    } catch (err: any) {
      setSubmitErr(err?.message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Assignments">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800/80">
          {(['all', 'given', 'submitted', 'overdue'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                tab === t
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      {!loading && !error && filtered.length === 0 && (
        <Alert tone="info">No assignments found in this category.</Alert>
      )}

      <div className="space-y-4">
        {filtered.map((a) => {
          const canSubmit = (!a.submission || a.allowResubmit) && (a.bucket !== 'overdue' || a.allowLate);
          return (
            <Card key={a.id}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <MetaLine parts={[a.subjectCode, a.subjectTitle, a.lecturerName]} />
                  <h2 className="mt-1 text-lg font-semibold">{a.title}</h2>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{a.instructions}</p>
                  <div className="mt-2">
                    <MetaLine
                      parts={[
                        `Due ${formatDateTime(a.dueAt)}`,
                        `Max ${a.maxMarks} marks`,
                        `Status: ${a.bucket}`,
                      ]}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {a.attachment && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setViewing({ file: a.attachment!, title: a.attachment!.name })}
                    >
                      View brief
                    </Button>
                  )}
                  {canSubmit && (
                    <Button
                      size="sm"
                      onClick={() => {
                        setSubmittingFor(a);
                        setNote(a.submission?.note || '');
                        setSelectedFile(null);
                        setSubmitErr(null);
                      }}
                    >
                      {a.submission ? 'Resubmit' : 'Submit work'}
                    </Button>
                  )}
                </div>
              </div>

              {a.submission && (
                <div className="mt-4 border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
                  <p className="font-medium">
                    Your submission ({formatDateTime(a.submission.submittedAt)}
                    {a.submission.isLate ? ' · Late' : ''})
                  </p>
                  {a.submission.note && <p className="mt-1 text-slate-600 dark:text-slate-300">{a.submission.note}</p>}
                  {a.submission.file && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-2"
                      onClick={() => setViewing({ file: a.submission!.file!, title: a.submission!.file!.name })}
                    >
                      Open submitted file ({a.submission.file.name})
                    </Button>
                  )}
                </div>
              )}

              {a.evaluation && (
                <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold tabular-nums">
                      Evaluation: {a.evaluation.marks} / {a.maxMarks} marks
                      {a.evaluation.reward ? ` · ${a.evaluation.reward}` : ''}
                    </p>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Released {formatDateTime(a.evaluation.evaluatedAt)}
                    </span>
                  </div>
                  {a.evaluation.remarks && <p className="mt-1 text-slate-700 dark:text-slate-300">{a.evaluation.remarks}</p>}
                  {(a.evaluation.feedbackFile || a.evaluation.feedbackFileId) && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-2"
                      onClick={() =>
                        setViewing({
                          file: a.evaluation!.feedbackFile ?? {
                            id: a.evaluation!.feedbackFileId!,
                            name: 'Reviewed file',
                            mimeType: 'application/pdf',
                            size: 0,
                          },
                          title: a.evaluation!.feedbackFile?.name ?? 'Reviewed file',
                        })
                      }
                    >
                      Open reviewed file
                    </Button>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Modal
        open={Boolean(submittingFor)}
        onClose={() => setSubmittingFor(null)}
        title={submittingFor ? `Submit: ${submittingFor.title}` : 'Submit Assignment'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSubmittingFor(null)}>
              Cancel
            </Button>
            <Button type="submit" form="submit-asg-form" loading={submitting}>
              Submit Assignment
            </Button>
          </>
        }
      >
        <form id="submit-asg-form" onSubmit={handleSubmitWork} className="space-y-4">
          {submitErr && <Alert tone="bad">{submitErr}</Alert>}
          <Field label="Submission Notes" required>
            {(p) => (
              <Textarea
                {...p}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Summarize your solution or attach a document below"
              />
            )}
          </Field>
          <Field label="Attachment (PDF, TXT, DOCX, or Image, max 4 MB)">
            {(p) => (
              <input
                {...p}
                type="file"
                accept=".pdf,.txt,.csv,.docx,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-slate-50 dark:text-slate-300 dark:file:border-slate-700 dark:file:bg-slate-800 dark:file:text-slate-100"
              />
            )}
          </Field>
        </form>
      </Modal>

      <FileViewerModal
        file={viewing?.file ?? null}
        title={viewing?.title}
        onClose={() => setViewing(null)}
      />
    </AppShell>
  );
}
