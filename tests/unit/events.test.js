import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEventInput, visibleEvents, nextEvent, monthCells, eventsByDay, eventFromDoc, monthEvents, eventRangeLabel, listOrder, EVENT_TITLE_MAX } from '../../js/lib/events.js';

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

const E = (id, start, end = start, title = id) => ({ id, scope: 'all', title, start, end });

test('validateEventInput caps an event at one year', () => {
  assert.equal(validateEventInput({ title: 'a', start: '2026-03-02', end: '2027-02-28' }).ok, true);
  assert.equal(validateEventInput({ title: 'a', start: '2026-12-01', end: '2027-12-01' }).ok, true);
  assert.equal(validateEventInput({ title: 'a', start: '2026-12-01', end: '2027-12-02' }).error, '일정 기간은 1년을 넘을 수 없어요');
});

test('nextEvent prefers the event whose start is nearest today', () => {
  const long = E('long', '2026-12-01', '2026-12-31');
  const exam = E('exam', '2026-12-15', '2026-12-18');
  const talk = E('talk', '2026-12-10');
  const vac = E('vac', '2026-12-31');
  const pick = (list, t) => { const n = nextEvent(visibleEvents(list, '3', t), t); return n && `${n.label} ${n.event.id}`; };
  assert.equal(pick([long, exam], '2026-12-10'), 'D-5 exam');
  assert.equal(pick([long, exam, talk], '2026-12-10'), '오늘 talk');
  assert.equal(pick([long, exam, vac], '2026-12-16'), '진행 중 exam');
  assert.equal(pick([E('on', '2026-12-08', '2026-12-12'), E('up', '2026-12-12')], '2026-12-10'), 'D-2 up');
  assert.equal(pick([long], '2026-12-20'), '진행 중 long');
});

test('eventRangeLabel shows the year only when it is not this year', () => {
  assert.equal(eventRangeLabel(E('a', '2026-12-15', '2026-12-18'), 2026), '12/15~12/18');
  assert.equal(eventRangeLabel(E('a', '2026-12-31'), 2026), '12/31');
  assert.equal(eventRangeLabel(E('a', '2026-12-31', '2027-01-02'), 2026), '12/31~2027/1/2');
  assert.equal(eventRangeLabel(E('a', '2026-12-01', '2027-12-01'), 2026), '12/1~2027/12/1');
  assert.equal(eventRangeLabel(E('a', '2025-12-30'), 2026), '2025/12/30');
});

test('listOrder puts current and upcoming first, past last (latest first)', () => {
  const list = [E('p1', '2026-11-01'), E('u2', '2026-12-20'), E('p2', '2026-12-01', '2026-12-05'), E('now', '2026-12-08', '2026-12-12'), E('u1', '2026-12-15')];
  assert.deepEqual(listOrder(list, '2026-12-10').map((e) => e.id), ['now', 'u1', 'u2', 'p2', 'p1']);
});
