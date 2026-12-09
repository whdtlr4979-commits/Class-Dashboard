import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateCallInput, endFields, visibleCalls, isOverdue, callFromDoc, toDate } from '../../js/lib/calls.js';

test('validateCallInput trims and bounds', () => {
  assert.deepEqual(validateCallInput({ classId: '3', target: ' 12번 ', message: ' 교무실로 ' }),
    { ok: true, value: { classId: '3', target: '12번', message: '교무실로' } });
  assert.equal(validateCallInput({ classId: '', target: '12', message: 'x' }).ok, false);
  assert.equal(validateCallInput({ classId: '3', target: '  ', message: 'x' }).ok, false);
  assert.equal(validateCallInput({ classId: '3', target: 'a'.repeat(21), message: 'x' }).ok, false);
  assert.equal(validateCallInput({ classId: '3', target: '1', message: 'a'.repeat(101) }).ok, false);
  assert.equal(validateCallInput({ classId: '3', target: '1', message: '' }).ok, false);
  assert.equal(typeof validateCallInput({ classId: '3', target: '', message: 'x' }).error, 'string');
});

test('endFields wipes personal fields', () => {
  assert.deepEqual(endFields('confirmed', 'TS'), { status: 'confirmed', target: '', message: '', endedAt: 'TS' });
});

test('visibleCalls hides overdue even if still active in DB (Review Focus 1)', () => {
  const now = new Date(2026, 11, 9, 11, 0);
  const mk = (id, status, created, expires) => ({ id, status, createdAt: new Date(2026, 11, 9, ...created), expiresAt: new Date(2026, 11, 9, ...expires) });
  const calls = [mk('b', 'active', [10, 50], [11, 40]), mk('a', 'active', [10, 40], [11, 40]),
    mk('old', 'active', [9, 0], [10, 59]), mk('done', 'confirmed', [10, 0], [11, 40])];
  assert.deepEqual(visibleCalls(calls, now).map((c) => c.id), ['a', 'b']);
  assert.equal(isOverdue(calls[2], now), true);
  assert.equal(isOverdue(calls[0], now), false);
  assert.equal(isOverdue({ ...calls[2], status: 'confirmed' }, now), false);
});

test('callFromDoc converts timestamps', () => {
  const ts = { toDate: () => new Date(0) };
  const c = callFromDoc('x', { createdAt: ts, expiresAt: ts, endedAt: null, status: 'active' });
  assert.equal(c.id, 'x');
  assert.ok(c.createdAt instanceof Date);
  assert.ok(c.expiresAt instanceof Date);
  assert.equal(c.endedAt, null);
  assert.equal(toDate(undefined), null);
});
