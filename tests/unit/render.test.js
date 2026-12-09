import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderDate, renderClock, renderStatus, renderTimetableRow, renderNotices, renderCalls } from '../../js/tv/render.js';

const slot = (no, subject, start = '10:40', end = '11:30') => ({ no, subject, start, end });

test('renderDate / renderClock', () => {
  assert.equal(renderDate(new Date(2026, 11, 9, 14, 32)), '12월 9일 (수)');
  assert.equal(renderClock(new Date(2026, 11, 9, 9, 5)), '09:05');
});

test('renderStatus class', () => {
  const h = renderStatus({ kind: 'class', current: slot(3, '선택A'), next: slot(4, '국어'), minutesLeft: 13 });
  assert.ok(h.includes('지금 <strong>3교시 선택A</strong>'));
  assert.ok(h.includes('끝나기까지 13분'));
  assert.ok(h.includes('다음: 4교시 국어'));
  const last = renderStatus({ kind: 'class', current: slot(6, '과학'), next: null, minutesLeft: 5 });
  assert.ok(!last.includes('다음:'));
});

test('renderStatus break / lunch / before / after / none', () => {
  const b = renderStatus({ kind: 'break', lunch: false, next: slot(2, '영어'), minutesLeft: 5 });
  assert.ok(b.includes('쉬는 시간')); assert.ok(b.includes('2교시까지 5분')); assert.ok(b.includes('다음: 2교시 영어'));
  assert.ok(renderStatus({ kind: 'break', lunch: true, next: slot(5, '영어'), minutesLeft: 30 }).includes('점심시간'));
  const before = renderStatus({ kind: 'before', next: slot(1, '국어'), minutesLeft: 10 });
  assert.ok(before.includes('수업 시작 전')); assert.ok(before.includes('1교시까지 10분'));
  assert.ok(renderStatus({ kind: 'after' }).includes('오늘 수업 끝'));
  assert.ok(renderStatus({ kind: 'noSchedule' }).includes('오늘은 수업이 없어요'));
});

test('renderStatus omits empty subject', () => {
  const h = renderStatus({ kind: 'class', current: slot(2, ''), next: null, minutesLeft: 1 });
  assert.ok(h.includes('<strong>2교시</strong>'));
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
  const s = renderStatus({ kind: 'class', current: slot(1, '<i>'), next: null, minutesLeft: 1 });
  assert.ok(s.includes('&lt;i&gt;'));
  const row = renderTimetableRow([slot(1, '<u>')], null);
  assert.ok(row.includes('&lt;u&gt;'));
});

test('empty notices / calls', () => {
  assert.ok(renderNotices([]).includes('공지가 없어요'));
  assert.equal(renderCalls([], new Set()), '');
  assert.ok(!renderNotices([{ id: '1', scope: '3', text: 'a' }]).includes('전체'));
});

test('timetable row marks current', () => {
  const h = renderTimetableRow([slot(1, '국어', '08:40', '09:30'), slot(2, '영어', '09:40', '10:30')], 2);
  assert.equal((h.match(/is-current/g) || []).length, 1);
  assert.ok(/is-current"><span class="no">2<\/span>영어/.test(h));
});
