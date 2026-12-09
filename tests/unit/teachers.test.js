import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEmail, validateTeacherInput } from '../../js/lib/teachers.js';

test('normalizeEmail (Review Focus 4)', () => {
  assert.equal(normalizeEmail('  Kim@School.KR '), 'kim@school.kr');
});

test('validateTeacherInput', () => {
  assert.deepEqual(validateTeacherInput({ email: ' A@S.kr', name: ' 김교사 ', role: 'teacher', homeroom: '' }),
    { ok: true, value: { email: 'a@s.kr', name: '김교사', role: 'teacher', homeroom: null } });
  assert.equal(validateTeacherInput({ email: 'a@s.kr', name: 'x', role: 'admin', homeroom: '3' }).value.homeroom, '3');
  assert.equal(validateTeacherInput({ email: 'not-an-email', name: 'x', role: 'teacher', homeroom: '' }).ok, false);
  assert.equal(validateTeacherInput({ email: 'a@s.kr', name: '  ', role: 'teacher', homeroom: '' }).ok, false);
  assert.equal(validateTeacherInput({ email: 'a@s.kr', name: 'a'.repeat(21), role: 'teacher', homeroom: '' }).ok, false);
  assert.equal(validateTeacherInput({ email: 'a@s.kr', name: 'x', role: 'student', homeroom: '' }).ok, false);
});
