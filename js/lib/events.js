// 일정 검증·필터·D-day·달력 칸 계산. Firebase에 의존하지 않는 순수 모듈이다.
// 날짜는 모두 로컬 'YYYY-MM-DD' 문자열이라 문자열 비교가 곧 날짜 비교다.
import { toDate } from './calls.js';
import { dateKey } from './time.js';

export const EVENT_TITLE_MAX = 40;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;

function isRealDate(s) {
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d)) === s;
}

export function validateEventInput({ title, start, end }) {
  const t = String(title ?? '').trim();
  const s = String(start ?? '').trim();
  const e = String(end ?? '').trim() || s;
  if (!t) return { ok: false, error: '일정 제목을 입력해 주세요' };
  if (t.length > EVENT_TITLE_MAX) return { ok: false, error: `일정 제목은 ${EVENT_TITLE_MAX}자까지 쓸 수 있어요` };
  if (!s) return { ok: false, error: '시작일을 골라 주세요' };
  if (!isRealDate(s) || !isRealDate(e)) return { ok: false, error: '날짜 형식이 올바르지 않아요' };
  if (e < s) return { ok: false, error: '종료일이 시작일보다 빨라요' };
  return { ok: true, value: { title: t, start: s, end: e } };
}

export function eventFromDoc(id, data) {
  return { id, ...data, createdAt: toDate(data.createdAt) };
}

const byStartThenTitle = (a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.title.localeCompare(b.title, 'ko'));

export function visibleEvents(events, classId, todayKey) {
  return events
    .filter((e) => e.scope === 'all' || e.scope === classId)
    .filter((e) => e.end >= todayKey)
    .sort(byStartThenTitle);
}

// 달력에 그릴 일정: 이 반에 보이는 것 중 화면에 보이는 날짜 범위[firstKey, lastKey]에 걸친 것(이미 끝난 것 포함).
export function monthEvents(events, classId, firstKey, lastKey) {
  return events
    .filter((e) => e.scope === 'all' || e.scope === classId)
    .filter((e) => e.end >= firstKey && e.start <= lastKey)
    .sort(byStartThenTitle);
}

function daysBetween(fromKey, toKey) {
  const [a, b] = [fromKey, toKey].map((k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); });
  return Math.round((b - a) / DAY_MS);
}

export function nextEvent(visible, todayKey) {
  const event = visible[0];
  if (!event) return null;
  let label;
  if (event.start === todayKey) label = '오늘';
  else if (event.start < todayKey) label = '진행 중';
  else label = `D-${daysBetween(todayKey, event.start)}`;
  return { event, label };
}

export function monthCells(year, month0) {
  const first = new Date(year, month0, 1);
  const daysInMonth = new Date(year, month0 + 1, 0).getDate();
  const lead = first.getDay();
  const total = Math.ceil((lead + daysInMonth) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(year, month0, 1 - lead + i);
    return { key: dateKey(d), day: d.getDate(), inMonth: d.getMonth() === month0, weekday: d.getDay() };
  });
}

export function eventsByDay(events, cells) {
  const map = new Map();
  for (const cell of cells) {
    const list = events.filter((e) => e.start <= cell.key && cell.key <= e.end);
    if (list.length) map.set(cell.key, list);
  }
  return map;
}
