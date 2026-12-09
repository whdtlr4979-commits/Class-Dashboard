import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHM, dateKey, dayKey, validatePeriods, todaySchedule, getDayStatus, computeExpiry, boardSlots } from '../../js/lib/time.js';

const P = [
  { no: 1, start: '08:40', end: '09:30' },
  { no: 2, start: '09:40', end: '10:30' },
  { no: 3, start: '10:40', end: '11:30' },
  { no: 4, start: '11:40', end: '12:30' },
  { no: 5, start: '13:30', end: '14:20' },
  { no: 6, start: '14:30', end: '15:20' },
];
const ROW = ['국어', '선택B', '선택A', '국어', '영어', '과학'];
const at = (h, m, s = 0) => new Date(2026, 11, 9, h, m, s); // 2026-12-09 수요일

test('parseHM / dateKey / dayKey', () => {
  assert.equal(parseHM('08:40'), 520);
  assert.equal(dateKey(at(9, 0)), '2026-12-09');
  assert.equal(dayKey(at(9, 0)), 'wed');
});

test('validatePeriods', () => {
  assert.equal(validatePeriods(P), null);
  assert.match(validatePeriods([{ no: 1, start: '09:00', end: '09:00' }]), /시작/);
  assert.match(validatePeriods([P[1], P[0]]), /순서/);
  assert.match(validatePeriods([{ no: 1, start: '08:40', end: '09:45' }, P[1]]), /겹/);
  assert.match(validatePeriods([{ no: 1, start: '8:4', end: '09:30' }]), /형식/);
});

test('todaySchedule trims after last filled cell and pads short rows', () => {
  assert.equal(todaySchedule(P, ['국어', '', '영어', '', '', '']).length, 3);
  assert.equal(todaySchedule(P, ['국어', '영어']).length, 2); // 행이 짧음 (Review Focus 5)
  assert.deepEqual(todaySchedule(P, undefined), []);
});

test('getDayStatus', () => {
  assert.deepEqual(getDayStatus(at(8, 30), P, ROW), { kind: 'before', next: { no: 1, subject: '국어', start: '08:40', end: '09:30' }, minutesLeft: 10 });
  const cls = getDayStatus(at(10, 50, 30), P, ROW);
  assert.equal(cls.kind, 'class');
  assert.equal(cls.current.no, 3);
  assert.equal(cls.next.no, 4);
  assert.equal(cls.minutesLeft, 40); // 39.5분 → 올림
  assert.deepEqual(getDayStatus(at(9, 35), P, ROW), { kind: 'break', lunch: false, next: { no: 2, subject: '선택B', start: '09:40', end: '10:30' }, minutesLeft: 5 });
  assert.equal(getDayStatus(at(12, 45), P, ROW).lunch, true);
  assert.equal(getDayStatus(at(15, 20), P, ROW).kind, 'after');
  assert.equal(getDayStatus(at(11, 0), P, ['국어', '영어']).kind, 'after'); // 짧은 행
  assert.equal(getDayStatus(new Date(2026, 11, 12, 10, 0), P, ROW).kind, 'noSchedule'); // 토요일
  assert.equal(getDayStatus(at(10, 0), [], ROW).kind, 'noSchedule');
  assert.equal(getDayStatus(at(14, 40), P, ROW).next, null); // 마지막 교시
});

test('computeExpiry', () => {
  assert.deepEqual(computeExpiry(at(10, 50), P, ROW), at(11, 40)); // 3교시 중 → 4교시 시작
  assert.deepEqual(computeExpiry(at(10, 35), P, ROW), at(11, 40)); // 3교시 앞 쉬는 시간 → 4교시 시작
  assert.deepEqual(computeExpiry(at(7, 50), P, ROW), at(9, 40)); // 첫 교시 전 → 2교시 시작
  assert.deepEqual(computeExpiry(at(14, 40), P, ROW), at(23, 59, 59)); // 마지막 교시 중
  assert.deepEqual(computeExpiry(at(16, 0), P, ROW), at(23, 59, 59)); // 수업 후
  assert.deepEqual(computeExpiry(new Date(2026, 11, 12, 10, 0), P, ROW), new Date(2026, 11, 12, 23, 59, 59)); // 주말
});

test('boardSlots during class', () => {
  const b = boardSlots(at(10, 50, 30), P, ROW);
  assert.equal(b.phase, 'class');
  assert.deepEqual(b.slots.map((s) => s.state), ['done', 'done', 'current', 'next', 'waiting', 'waiting']);
  assert.equal(b.slots[2].minutesLeft, 40);
  assert.ok(Math.abs(b.slots[2].progress - 0.21) < 0.001);
  assert.equal(b.slots[3].startsIn, undefined);
  assert.equal(b.slots[2].subject, '선택A');
  assert.equal(b.slots[2].start, '10:40');
});

test('boardSlots in break highlights next (Review Focus 5)', () => {
  const b = boardSlots(at(9, 35), P, ROW);
  assert.equal(b.phase, 'break');
  assert.deepEqual(b.slots.map((s) => s.state).slice(0, 3), ['done', 'next', 'waiting']);
  assert.equal(b.slots[1].startsIn, 5);
  assert.equal(b.slots[1].minutesLeft, undefined);
});

test('boardSlots lunch / before / after / none', () => {
  assert.equal(boardSlots(at(12, 45), P, ROW).phase, 'lunch');
  const before = boardSlots(at(8, 30), P, ROW);
  assert.equal(before.phase, 'before'); assert.equal(before.slots[0].state, 'next'); assert.equal(before.slots[0].startsIn, 10);
  const after = boardSlots(at(15, 30), P, ROW);
  assert.equal(after.phase, 'after'); assert.ok(after.slots.every((s) => s.state === 'done'));
  assert.deepEqual(boardSlots(new Date(2026, 11, 12, 10, 0), P, ROW), { phase: 'none', slots: [] }); // Review Focus 2
  assert.deepEqual(boardSlots(at(10, 0), P, []), { phase: 'none', slots: [] });
});
