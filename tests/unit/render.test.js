import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderDate, renderClock, renderBoard, renderPhase, renderNotices, renderCalls } from '../../js/tv/render.js';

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
