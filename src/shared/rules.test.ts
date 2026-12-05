import test from 'node:test';
import assert from 'node:assert/strict';
import {
  semestersForYear,
  isValidSemesterForYear,
  validatePasswordPolicy,
  normalizeTheme,
  deriveAssignmentBucket,
  gradeTestAttempt,
  formatEnrollmentLabel,
} from './rules.ts';

test('semestersForYear maps each studying year to its two valid semesters', () => {
  assert.deepEqual(semestersForYear(1), [1, 2]);
  assert.deepEqual(semestersForYear(2), [3, 4]);
  assert.deepEqual(semestersForYear(3), [5, 6]);
  assert.deepEqual(semestersForYear(4), [7, 8]);
  assert.deepEqual(semestersForYear(0), []);
  assert.deepEqual(semestersForYear(5), []);
});

test('isValidSemesterForYear rejects mismatched year and semester pairs', () => {
  assert.equal(isValidSemesterForYear(3, 5), true);
  assert.equal(isValidSemesterForYear(3, 6), true);
  assert.equal(isValidSemesterForYear(2, 5), false);
  assert.equal(isValidSemesterForYear(1, 3), false);
});

test('validatePasswordPolicy enforces complexity rules', () => {
  assert.ok(validatePasswordPolicy('short'));
  assert.ok(validatePasswordPolicy('alllowercase1'));
  assert.ok(validatePasswordPolicy('ALLUPPERCASE1'));
  assert.ok(validatePasswordPolicy('NoNumbersHere'));
  assert.equal(validatePasswordPolicy('Student@2026'), null);
});

test('normalizeTheme only permits light or dark and normalizes legacy values to light', () => {
  assert.equal(normalizeTheme('dark'), 'dark');
  assert.equal(normalizeTheme('light'), 'light');
  assert.equal(normalizeTheme('system'), 'light');
  assert.equal(normalizeTheme('glass'), 'light');
  assert.equal(normalizeTheme('soft'), 'light');
  assert.equal(normalizeTheme(undefined), 'light');
});

test('deriveAssignmentBucket distinguishes given, submitted, and overdue', () => {
  const future = new Date(Date.now() + 86_400_000).toISOString();
  const past = new Date(Date.now() - 86_400_000).toISOString();
  assert.equal(deriveAssignmentBucket(future, false), 'given');
  assert.equal(deriveAssignmentBucket(past, false), 'overdue');
  assert.equal(deriveAssignmentBucket(past, true), 'submitted');
  assert.equal(deriveAssignmentBucket(future, true), 'submitted');
});

test('gradeTestAttempt computes score, totalMarks, and percentage accurately', () => {
  const questions = [
    { id: 'q1', correctIndex: 1, marks: 2 },
    { id: 'q2', correctIndex: 0, marks: 3 },
    { id: 'q3', correctIndex: 2, marks: 5 },
  ];
  assert.deepEqual(gradeTestAttempt(questions, { q1: 1, q2: 2, q3: 2 }), {
    score: 7,
    totalMarks: 10,
    percentage: 70,
  });
});

test('formatEnrollmentLabel formats class string cleanly', () => {
  assert.equal(
    formatEnrollmentLabel({ departmentCode: 'CSE', semester: 3, sectionCode: 'B' }),
    'CSE · Semester 3 · Section B',
  );
  assert.equal(formatEnrollmentLabel(null), 'Unassigned');
});
