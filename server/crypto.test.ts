import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, generateTempPassword, hashToken } from './crypto.ts';
import { validatePasswordPolicy } from '../src/shared/rules.ts';

test('hashPassword and verifyPassword use salted scrypt hashes', () => {
  const h1 = hashPassword('Campus#2026');
  const h2 = hashPassword('Campus#2026');
  assert.notEqual(h1, h2);
  assert.equal(verifyPassword('Campus#2026', h1), true);
  assert.equal(verifyPassword('WrongPass1', h1), false);
});

test('generateTempPassword satisfies password policy', () => {
  for (let i = 0; i < 10; i++) {
    const pw = generateTempPassword(16);
    assert.equal(pw.length, 16);
    assert.equal(validatePasswordPolicy(pw), null);
  }
});

test('hashToken returns deterministic 64-char sha256 digest', () => {
  const d = hashToken('sample-token');
  assert.equal(d.length, 64);
  assert.equal(d, hashToken('sample-token'));
});
