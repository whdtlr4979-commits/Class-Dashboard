// 공지 검증·필터·페이지. Firebase에 의존하지 않는 순수 모듈이다.
import { toDate } from './calls.js';

export const NOTICE_MAX = 200;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateNoticeInput({ text, until }) {
  const t = String(text ?? '').trim();
  const u = String(until ?? '').trim();
  if (!t) return { ok: false, error: '공지 내용을 입력해 주세요' };
  if (t.length > NOTICE_MAX) return { ok: false, error: `공지는 ${NOTICE_MAX}자까지 쓸 수 있어요` };
  if (u && !DATE_RE.test(u)) return { ok: false, error: '날짜 형식이 올바르지 않아요' };
  return { ok: true, value: { text: t, until: u || null } };
}

export function noticeFromDoc(id, data) {
  return { id, ...data, createdAt: toDate(data.createdAt) };
}

export function visibleNotices(notices, classId, todayKey) {
  return notices
    .filter((n) => n.scope === 'all' || n.scope === classId)
    .filter((n) => !n.until || n.until >= todayKey)
    .sort((a, b) => (b.createdAt?.getTime?.() ?? 0) - (a.createdAt?.getTime?.() ?? 0));
}

export function pageNotices(notices, page, size = 5) {
  const pageCount = Math.max(1, Math.ceil(notices.length / size));
  const p = ((page % pageCount) + pageCount) % pageCount;
  return { items: notices.slice(p * size, p * size + size), pageCount };
}
