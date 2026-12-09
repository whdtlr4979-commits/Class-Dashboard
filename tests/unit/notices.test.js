import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateNoticeInput, visibleNotices, pageNotices, noticeFromDoc } from '../../js/lib/notices.js';
import { escapeHtml } from '../../js/lib/escape.js';

test('validateNoticeInput', () => {
  assert.deepEqual(validateNoticeInput({ text: ' 체육복 ', until: '' }), { ok: true, value: { text: '체육복', until: null } });
  assert.deepEqual(validateNoticeInput({ text: 'a', until: '2026-12-12' }), { ok: true, value: { text: 'a', until: '2026-12-12' } });
  assert.equal(validateNoticeInput({ text: '  ', until: '' }).ok, false);
  assert.equal(validateNoticeInput({ text: 'a'.repeat(201), until: '' }).ok, false);
  assert.equal(validateNoticeInput({ text: 'a', until: '2026/12/12' }).ok, false);
});

test('visibleNotices filters by scope and date, newest first', () => {
  const d = (n) => new Date(2026, 11, n);
  const list = [
    { id: 'old', scope: '3', until: '2026-12-08', createdAt: d(1) },
    { id: 'today', scope: '3', until: '2026-12-09', createdAt: d(2) },
    { id: 'all', scope: 'all', until: null, createdAt: d(5) },
    { id: 'other', scope: '4', until: null, createdAt: d(6) },
    { id: 'forever', scope: '3', until: null, createdAt: d(3) },
  ];
  assert.deepEqual(visibleNotices(list, '3', '2026-12-09').map((n) => n.id), ['all', 'forever', 'today']);
});

test('pageNotices', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ id: String(i) }));
  assert.equal(pageNotices(items, 0).pageCount, 3);
  assert.deepEqual(pageNotices(items, 3).items, pageNotices(items, 0).items);
  assert.equal(pageNotices(items, 2).items.length, 2);
  assert.deepEqual(pageNotices([], 4), { items: [], pageCount: 1 });
});

test('noticeFromDoc converts createdAt', () => {
  const n = noticeFromDoc('n', { text: 'a', createdAt: { toDate: () => new Date(5) } });
  assert.equal(n.id, 'n');
  assert.ok(n.createdAt instanceof Date);
});

test('escapeHtml', () => {
  assert.equal(escapeHtml('<b>"&\''), '&lt;b&gt;&quot;&amp;&#39;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});
