import type { ThemeMode, TextSize, TestQuestion } from './types.ts';

export function semestersForYear(studyYear: number): number[] {
  if (!Number.isInteger(studyYear) || studyYear < 1 || studyYear > 4) {
    return [];
  }
  return [studyYear * 2 - 1, studyYear * 2];
}

export function isValidSemesterForYear(studyYear: number, semester: number): boolean {
  return semestersForYear(studyYear).includes(semester);
}

export function validatePasswordPolicy(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  return null;
}

export function normalizeTheme(raw: string | null | undefined): ThemeMode {
  return raw === 'dark' ? 'dark' : 'light';
}

export function normalizeTextSize(raw: string | null | undefined): TextSize {
  return raw === 'large' ? 'large' : 'normal';
}

export function deriveAssignmentBucket(
  dueAt: string,
  hasSubmission: boolean,
  nowMs: number = Date.now(),
): 'given' | 'submitted' | 'overdue' {
  if (hasSubmission) return 'submitted';
  const dueMs = Date.parse(dueAt);
  if (Number.isFinite(dueMs) && nowMs > dueMs) return 'overdue';
  return 'given';
}

export function gradeTestAttempt(
  questions: Pick<TestQuestion, 'id' | 'correctIndex' | 'marks'>[],
  answers: Record<string, number>,
): { score: number; totalMarks: number; percentage: number } {
  let score = 0;
  let totalMarks = 0;
  for (const q of questions) {
    const qMarks = Math.max(0, q.marks);
    totalMarks += qMarks;
    if (answers[q.id] === q.correctIndex) {
      score += qMarks;
    }
  }
  const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 100) : 0;
  return { score, totalMarks, percentage };
}

export function formatEnrollmentLabel(enrollment?: {
  departmentCode: string;
  semester: number;
  sectionCode: string;
} | null): string {
  if (!enrollment) return 'Unassigned';
  return `${enrollment.departmentCode} · Semester ${enrollment.semester} · Section ${enrollment.sectionCode}`;
}
