import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEventInput, visibleEvents, nextEvent, monthCells, eventsByDay, eventFromDoc, monthEvents, EVENT_TITLE_MAX } from '../../js/lib/events.js';

test('validateEventInput', () => {
  assert.equal(EVENT_TITLE_MAX, 40);
  assert.deepEqual(validateEventInput({ title: ' 기말고사 ', start: '2026-12-15', end: '2026-12-18' }),
    { ok: true, value: { title: '기말고사', start: '2026-12-15', end: '2026-12-18' } });
  assert.deepEqual(validateEventInput({ title: '상담', start: '2026-12-11', end: '' }).value.end, '2026-12-11');
  assert.equal(validateEventInput({ title: '', start: '2026-12-11' }).error, '일정 제목을 입력해 주세요');
  assert.equal(validateEventInput({ title: '가'.repeat(41), start: '2026-12-11' }).error, '일정 제목은 40자까지 쓸 수 있어요');
  assert.equal(validateEventInput({ title: 'a', start: '' }).error, '시작일을 골라 주세요');
  assert.equal(validateEventInput({ title: 'a', start: '2026-02-30' }).error, '날짜 형식이 올바르지 않아요');
  assert.equal(validateEventInput({ title: 'a', start: '2026-12-11', end: '2026/12/12' }).error, '날짜 형식이 올바르지 않아요');
  assert.equal(validateEventInput({ title: 'a', start: '2026-12-11', end: '2026-12-10' }).error, '종료일이 시작일보다 빨라요');
});

test('eventFromDoc', () => {
  const ev = eventFromDoc('e1', { scope: 'all', title: 't', start: '2026-12-15', end: '2026-12-15', createdBy: 'a@s.kr', createdAt: null });
  assert.equal(ev.id, 'e1');
  assert.equal(ev.createdAt, null);
});

test('visibleEvents keeps today, drops yesterday (Review Focus 4)', () => {
  const ev = [
    { id: 'a', scope: 'all', title: '어제끝', start: '2026-12-01', end: '2026-12-09' },
    { id: 'd', scope: 'all', title: '가', start: '2026-12-15', end: '2026-12-18' },
    { id: 'b', scope: '3', title: '오늘끝', start: '2026-12-08', end: '2026-12-10' },
    { id: 'c', scope: '4', title: '다른반', start: '2026-12-12', end: '2026-12-12' },
    { id: 'e', scope: '3', title: '나', start: '2026-12-15', end: '2026-12-15' },
  ];
  assert.deepEqual(visibleEvents(ev, '3', '2026-12-10').map((e) => e.id), ['b', 'd', 'e']);
});

test('nextEvent labels', () => {
  const t = '2026-12-10';
  assert.equal(nextEvent([{ start: '2026-12-10', end: '2026-12-10' }], t).label, '오늘');
  assert.equal(nextEvent([{ start: '2026-12-08', end: '2026-12-11' }], t).label, '진행 중');
  assert.equal(nextEvent([{ start: '2026-12-16', end: '2026-12-16' }], t).label, 'D-6');
  assert.equal(nextEvent([{ start: '2027-01-02', end: '2027-01-02' }], t).label, 'D-23');
  assert.equal(nextEvent([], t), null);
});

test('monthCells', () => {
  const dec = monthCells(2026, 11); // 2026-12-01 화요일
  assert.equal(dec.length, 35);
  assert.deepEqual(dec[0], { key: '2026-11-29', day: 29, inMonth: false, weekday: 0 });
  assert.equal(dec.find((c) => c.key === '2026-12-10').weekday, 4);
  assert.deepEqual(dec.at(-1), { key: '2027-01-02', day: 2, inMonth: false, weekday: 6 });
  assert.equal(monthCells(2026, 4).length, 42); // 2026-05-01 금요일, 31일
  assert.equal(monthCells(2026, 1).length, 28); // 2026-02-01 일요일, 28일
});

test('eventsByDay spans month boundary (Review Focus 3)', () => {
  const byDay = eventsByDay([{ id: 'x', start: '2026-11-28', end: '2026-12-02' }], monthCells(2026, 11));
  for (const k of ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']) assert.equal(byDay.get(k)?.[0].id, 'x', k);
  assert.equal(byDay.get('2026-12-03'), undefined);
});

test('monthEvents keeps this month\'s finished events (Review Focus 3)', () => {
  const ev = (id, scope, title, start, end = start) => ({ id, scope, title, start, end });
  const list = [
    ev('a', 'all', '체험', '2026-11-28', '2026-12-02'),
    ev('b', '3', '상담', '2026-12-09'),
    ev('c', '4', '4반만', '2026-12-09'),
    ev('d', 'all', '지난달', '2026-11-02', '2026-11-03'),
    ev('e', 'all', '내년', '2027-01-10'),
    ev('f', 'all', '가', '2026-12-09'),
  ];
  const got = monthEvents(list, '3', '2026-11-29', '2027-01-02').map((x) => x.id);
  assert.deepEqual(got, ['a', 'f', 'b']);
});
