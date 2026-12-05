import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../../layouts/AppShell';
import { apiFetch, formatDateTime } from '../../lib/api';
import type { StudentTestItem } from '../../shared/types';
import { Alert, Button, Card, ErrorPanel, MetaLine } from '../../components/ui';

export function StudentTestsPage() {
  const [tests, setTests] = useState<StudentTestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTest, setActiveTest] = useState<StudentTestItem | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: StudentTestItem[] }>('/api/v1/student/tests');
      setTests(res.items);
    } catch (err: any) {
      setError(err?.message || 'Could not load tests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmitAttempt = useCallback(
    async (testId: string, finalAnswers: Record<string, number>) => {
      setSubmitting(true);
      try {
        await apiFetch(`/api/v1/student/tests/${testId}/submit`, {
          method: 'POST',
          body: JSON.stringify({ answers: finalAnswers }),
        });
        setActiveTest(null);
        await load();
      } catch (err: any) {
        setError(err?.message || 'Could not submit test.');
      } finally {
        setSubmitting(false);
      }
    },
    [load],
  );

  useEffect(() => {
    if (!activeTest || activeTest.status === 'completed') return;
    if (remainingSec <= 0) return;
    const id = window.setInterval(() => {
      setRemainingSec((s) => {
        if (s <= 1) {
          handleSubmitAttempt(activeTest.id, answers);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeTest, remainingSec, answers, handleSubmitAttempt]);

  const startTest = async (t: StudentTestItem) => {
    try {
      const res = await apiFetch<{ attempt: { startedAt: string; answers: Record<string, number> } }>(
        `/api/v1/student/tests/${t.id}/start`,
        { method: 'POST' },
      );
      const elapsedSec = Math.floor((Date.now() - Date.parse(res.attempt.startedAt)) / 1000);
      const left = Math.max(10, t.durationMinutes * 60 - elapsedSec);
      setAnswers(res.attempt.answers || {});
      setRemainingSec(left);
      setActiveTest(t);
    } catch (err: any) {
      setError(err?.message || 'Could not start test.');
    }
  };

  const selectOption = (qId: string, idx: number) => {
    const next = { ...answers, [qId]: idx };
    setAnswers(next);
    if (activeTest && activeTest.status !== 'completed') {
      apiFetch(`/api/v1/student/tests/${activeTest.id}/attempt`, {
        method: 'PUT',
        body: JSON.stringify({ answers: next }),
      }).catch(() => {});
    }
  };

  if (activeTest) {
    const isReview = activeTest.status === 'completed';
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;
    return (
      <AppShell title={activeTest.title}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <MetaLine parts={[activeTest.subjectCode, `${activeTest.questionCount} questions`, `${activeTest.totalMarks} marks`]} />
          <div className="flex items-center gap-3">
            {!isReview && (
              <span className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-900">
                Time left: {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </span>
            )}
            <Button variant="secondary" onClick={() => setActiveTest(null)}>
              {isReview ? 'Back to tests' : 'Exit for now'}
            </Button>
          </div>
        </div>

        <div className="space-y-4">
          {(activeTest.questions || []).map((q, qIdx) => {
            const picked = isReview ? activeTest.attempt?.answers?.[q.id] : answers[q.id];
            return (
              <Card key={q.id}>
                <p className="text-sm font-semibold">
                  Q{qIdx + 1}. {q.prompt} <span className="font-mono text-xs text-slate-500">({q.marks} marks)</span>
                </p>
                <div className="mt-3 space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const checked = picked === optIdx;
                    const isCorrect = isReview && q.correctIndex === optIdx;
                    const isWrongPick = isReview && checked && q.correctIndex !== optIdx;
                    return (
                      <label
                        key={optIdx}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                          isCorrect
                            ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                            : isWrongPick
                              ? 'border-red-500 bg-red-50/70 dark:bg-red-950/30'
                              : checked
                                ? 'border-blue-600 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/30'
                                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={checked}
                          disabled={isReview}
                          onChange={() => selectOption(q.id, optIdx)}
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>

        {!isReview && (
          <div className="mt-6 flex justify-end">
            <Button loading={submitting} onClick={() => handleSubmitAttempt(activeTest.id, answers)}>
              Submit Test
            </Button>
          </div>
        )}
      </AppShell>
    );
  }

  return (
    <AppShell title="Tests & Quizzes">
      {error && <ErrorPanel message={error} onRetry={load} />}
      {loading && <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      {!loading && !error && tests.length === 0 && (
        <Alert tone="info">No tests scheduled for your class yet.</Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {tests.map((t) => (
          <Card key={t.id} className="flex flex-col justify-between">
            <div>
              <MetaLine parts={[t.subjectCode, `${t.durationMinutes} min`, `${t.totalMarks} marks`]} />
              <h2 className="mt-1 text-base font-semibold">{t.title}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.description}</p>
              <div className="mt-2">
                <MetaLine parts={[`Window ends ${formatDateTime(t.endsAt)}`, `Status: ${t.status.replace('_', ' ')}`]} />
              </div>
              {t.attempt?.submittedAt && (
                <p className="mt-3 text-sm font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                  Score: {t.attempt.score} / {t.totalMarks} ({t.attempt.percentage}%)
                </p>
              )}
            </div>
            <div className="mt-4 flex justify-end">
              {(t.status === 'open' || t.status === 'in_progress') && (
                <Button onClick={() => startTest(t)}>
                  {t.status === 'in_progress' ? 'Resume Test' : 'Start Test'}
                </Button>
              )}
              {t.status === 'completed' && (
                <Button variant="secondary" onClick={() => setActiveTest(t)}>
                  Review Answers
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
