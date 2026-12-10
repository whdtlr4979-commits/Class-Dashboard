import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderDate, renderClock, renderBoard, renderPhase, renderNotices, renderCalls, renderCalendar } from '../../js/tv/render.js';
import { monthCells, eventsByDay, visibleEvents, nextEvent, monthEvents } from '../../js/lib/events.js';

const slot = (no, subject, start = '10:40', end = '11:30') => ({ no, subject, start, end });

test('renderDate / renderClock', () => {
  assert.equal(renderDate(new Date(2026, 11, 9, 14, 32)), '12월 9일 (수)');
  assert.equal(renderClock(new Date(2026, 11, 9, 9, 5)), '09:05');
});

test('renderers escape user text (Review Focus 2)', () => {
  const html = renderCalls([{ id: 'x', target: '<img src=x onerror=alert(1)>', message: '"&', senderName: '<b>', createdAt: new Date(2026, 11, 9, 14, 32) }], new Set(['x']));
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img'));
  assert.ok(html.includes('is-new'));
  assert.ok(html.includes('14:32'));
  assert.ok(html.includes('선생님'));
  assert.ok(html.includes('class="confirm"'));
  const n = renderNotices([{ id: '1', scope: 'all', text: '<script>' }]);
  assert.ok(n.includes('&lt;script&gt;'));
  assert.ok(n.includes('전체'));
});

test('empty notices / calls', () => {
  assert.ok(renderNotices([]).includes('공지가 없어요'));
  assert.equal(renderCalls([], new Set()), '');
  assert.ok(!renderNotices([{ id: '1', scope: '3', text: 'a' }]).includes('전체'));
});

const card = (no, subject, state, extra = {}) => ({ ...slot(no, subject), state, ...extra });

test('renderBoard current card', () => {
  const h = renderBoard({ phase: 'class', slots: [
    card(1, '국어', 'done'), card(2, '선택B', 'done'),
    card(3, '선택A', 'current', { minutesLeft: 40, progress: 0.21 }),
    card(4, '국어', 'next'), card(5, '영어', 'waiting'),
  ] });
  assert.equal((h.match(/is-current/g) || []).length, 1);
  for (const t of ['3교시', '선택A', '수업 중', '40분 남음', 'width:21%', '종료', '다음', '대기', 'class="card-time">10:40']) {
    assert.ok(h.includes(t), t);
  }
  assert.equal((h.match(/<li /g) || []).length, 5);
  assert.equal((h.match(/card-progress/g) || []).length, 1);
});

test('renderBoard next in break', () => {
  const h = renderBoard({ phase: 'break', slots: [card(1, '국어', 'done'), card(2, '영어', 'next', { startsIn: 5 })] });
  assert.ok(h.includes('card is-next'));
  assert.ok(h.includes('5분 후 시작'));
  assert.ok(!h.includes('card-progress'));
});

test('renderBoard escapes long subjects (Review Focus 1)', () => {
  const long = '<b>' + '가'.repeat(20);
  const h = renderBoard({ phase: 'class', slots: [card(1, long, 'current', { minutesLeft: 1, progress: 0.5 })] });
  assert.ok(h.includes('&lt;b&gt;' + '가'.repeat(20)));
  assert.ok(!h.includes('<b>'));
});

test('renderBoard empty', () => {
  assert.equal(renderBoard({ phase: 'none', slots: [] }), '');
});

test('renderPhase labels', () => {
  assert.equal(renderPhase('class'), '');
  assert.equal(renderPhase('break'), '쉬는 시간');
  assert.equal(renderPhase('lunch'), '점심시간');
  assert.equal(renderPhase('before'), '수업 시작 전');
  assert.equal(renderPhase('after'), '오늘 수업 끝');
  assert.equal(renderPhase('none'), '오늘은 수업이 없어요');
});

function calendar(events, todayKey = '2026-12-10') {
  const cells = monthCells(2026, 11);
  const visible = visibleEvents(events, '3', todayKey);
  const inMonth = monthEvents(events, '3', cells[0].key, cells.at(-1).key);
  return renderCalendar({ year: 2026, month0: 11, todayKey, cells, byDay: eventsByDay(inMonth, cells), next: nextEvent(visible, todayKey) });
}
const dayCell = (html, day) => html.split('<div class="cal-day').find((c) => new RegExp(`class="cal-num">${day}<`).test(c) && !c.includes('is-out'));

test('renderCalendar marks today, weekends and events', () => {
  const h = calendar([
    { id: 'a', scope: 'all', title: '기말고사', start: '2026-12-15', end: '2026-12-18' },
    { id: 'b', scope: '3', title: '상담', start: '2026-12-10', end: '2026-12-10' },
  ]);
  assert.ok(h.includes('12월'));
  assert.equal((h.match(/is-today/g) || []).length, 1);
  assert.ok(dayCell(h, 10).includes('is-today'));
  assert.ok(dayCell(h, 10).includes('cal-ev is-class'));
  assert.ok(dayCell(h, 16).includes('cal-ev is-all'));
  assert.ok(dayCell(h, 16).includes('기말고사'));
  assert.ok(h.includes('<b>오늘</b> 상담'));
  for (const c of ['is-sun', 'is-sat', 'is-out', 'cal-dow']) assert.ok(h.includes(c), c);
  assert.equal((h.match(/<div class="cal-day/g) || []).length, 35);
});

test('renderCalendar caps chips per day (Review Focus 2)', () => {
  const evs = ['가', '나', '다', '라', '마'].map((t, i) => ({ id: String(i), scope: '3', title: t, start: '2026-12-11', end: '2026-12-11' }));
  const cell = dayCell(calendar(evs), 11);
  assert.equal((cell.match(/class="cal-ev /g) || []).length, 2);
  assert.ok(cell.includes('+3'));
  assert.ok(cell.includes('data-count="5"'));
  assert.ok(!dayCell(calendar(evs), 12).includes('data-count'));
});

test('renderCalendar escapes titles and omits next when none', () => {
  const h = calendar([{ id: 'x', scope: '3', title: '<img>', start: '2026-12-11', end: '2026-12-11' }]);
  assert.ok(h.includes('&lt;img&gt;'));
  assert.ok(!h.includes('<img>'));
  assert.ok(!calendar([]).includes('cal-next'));
});

test('renderCalendar keeps finished events this month, marked past (Review Focus 3)', () => {
  const h = calendar([{ id: 'a', scope: 'all', title: '체험', start: '2026-11-28', end: '2026-12-02' }]);
  assert.ok(dayCell(h, 1).includes('is-past'));
  assert.ok(dayCell(h, 1).includes('체험'));
  assert.ok(!dayCell(h, 10).includes('is-past'));
  assert.ok(!dayCell(h, 11).includes('is-past'));
  assert.ok(!h.includes('cal-next'));
});
