import { useCallback, useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { AppShell } from '../../layouts/AppShell';
import { apiFetch, formatDate } from '../../lib/api';
import type { FileRef, ResourceItem, Subject } from '../../shared/types';
import { Alert, Button, Card, ErrorPanel, FileViewerModal, MetaLine, Select } from '../../components/ui';

export function StudentResourcesPage({ savedOnly = false }: { savedOnly?: boolean }) {
  const [items, setItems] = useState<ResourceItem[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [kindFilter, setKindFilter] = useState<'all' | 'notes' | 'question_paper' | 'video'>('all');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [viewing, setViewing] = useState<{ file: FileRef; title: string } | null>(null);

  const loadSubjects = useCallback(async () => {
    setSubjectsError(null);
    try {
      const res = await apiFetch<{ subjects: Subject[] }>('/api/v1/student/subjects');
      setSubjects(res.subjects);
    } catch (err: any) {
      setSubjectsError(err?.message || 'Could not load the subject filter list.');
    }
  }, []);

  const loadResources = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: ResourceItem[] }>('/api/v1/student/resources');
      setItems(res.items);
    } catch (err: any) {
      setError(err?.message || 'Could not load resources.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubjects();
    loadResources();
  }, [loadSubjects, loadResources]);

  const toggleBookmark = async (id: string) => {
    try {
      const res = await apiFetch<{ bookmarked: boolean }>(`/api/v1/student/bookmarks/${id}`, { method: 'POST' });
      setItems((prev) => prev.map((r) => (r.id === id ? { ...r, bookmarked: res.bookmarked } : r)));
    } catch {
      // ignore
    }
  };

  const academicYears = Array.from(new Set(items.map((r) => r.academicYear))).sort().reverse();
  const filtered = items.filter((r) => {
    if (savedOnly && !r.bookmarked) return false;
    if (kindFilter !== 'all' && r.kind !== kindFilter) return false;
    if (subjectFilter && r.subjectId !== subjectFilter) return false;
    if (yearFilter && r.academicYear !== yearFilter) return false;
    return true;
  });

  return (
    <AppShell title={savedOnly ? 'Saved Resources' : 'Study Resources'}>
      {subjectsError && (
        <div className="mb-3">
          <Alert tone="warn" title="Subject filter unavailable">
            <span>{subjectsError}</span>
            <Button size="sm" variant="secondary" className="ml-3" onClick={loadSubjects}>
              Retry
            </Button>
          </Alert>
        </div>
      )}

      <Card className="mb-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Select aria-label="Resource type" value={kindFilter} onChange={(e) => setKindFilter(e.target.value as any)}>
            <option value="all">All types</option>
            <option value="notes">Lecture Notes</option>
            <option value="question_paper">Question Papers</option>
            <option value="video">Video Lectures</option>
          </Select>

          <Select aria-label="Filter by subject" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {s.title}
              </option>
            ))}
          </Select>

          <Select aria-label="Filter by academic year" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
            <option value="">All academic years</option>
            {academicYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {error && <ErrorPanel message={error} onRetry={loadResources} />}
      {loading && <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />}

      {!loading && !error && filtered.length === 0 && (
        <Alert tone="info">
          {savedOnly ? 'You have not saved any study resources yet.' : 'No resources match the selected filters.'}
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((r) => (
          <Card key={r.id} className="flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3">
                <MetaLine parts={[r.subjectCode, r.kind.replace('_', ' '), r.unit, r.academicYear]} />
                <button
                  type="button"
                  onClick={() => toggleBookmark(r.id)}
                  aria-label={r.bookmarked ? `Remove bookmark for ${r.title}` : `Bookmark ${r.title}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                >
                  {r.bookmarked ? <BookmarkCheck className="h-4 w-4 text-blue-700 dark:text-blue-400" /> : <Bookmark className="h-4 w-4" />}
                </button>
              </div>
              <h2 className="mt-1 text-base font-semibold">{r.title}</h2>
              {r.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{r.description}</p>}
              <div className="mt-2">
                <MetaLine parts={[r.authorName, formatDate(r.createdAt)]} />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {r.file && (
                <Button size="sm" variant="secondary" onClick={() => setViewing({ file: r.file!, title: r.title })}>
                  Open {r.kind === 'question_paper' ? 'paper' : 'document'}
                </Button>
              )}
              {r.videoUrl && (
                <a
                  href={r.videoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[2.25rem] items-center rounded-lg bg-blue-700 px-3 text-xs font-medium text-white hover:bg-blue-800"
                >
                  Watch lecture video
                </a>
              )}
            </div>
          </Card>
        ))}
      </div>

      <FileViewerModal file={viewing?.file ?? null} title={viewing?.title} onClose={() => setViewing(null)} />
    </AppShell>
  );
}
