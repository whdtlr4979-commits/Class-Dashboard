// 일정 검증·필터·D-day·달력 칸 계산. Firebase에 의존하지 않는 순수 모듈이다.
// 날짜는 모두 로컬 'YYYY-MM-DD' 문자열이라 문자열 비교가 곧 날짜 비교다.
import { toDate } from './calls.js';
import { dateKey } from './time.js';

export const EVENT_TITLE_MAX = 40;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;
const MAX_SPAN_DAYS = 365; // 시작일부터 1년 뒤 같은 날까지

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
  if (daysBetween(s, e) > MAX_SPAN_DAYS) return { ok: false, error: '일정 기간은 1년을 넘을 수 없어요' };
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

// 머리에 띄울 일정: 시작일이 오늘에 가장 가까운 것. 같은 거리면 앞으로 올 일정을 고른다.
// (한 달 내내 이어지는 긴 일정이 다가오는 시험이나 오늘 일정을 가리지 않게)
export function nextEvent(visible, todayKey) {
  let event = null;
  let best = Infinity;
  for (const ev of visible) {
    const d = daysBetween(todayKey, ev.start);
    const score = Math.abs(d) * 2 + (d < 0 ? 1 : 0);
    if (score < best) { event = ev; best = score; }
  }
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

// 교사 목록의 날짜: 올해가 아닌 날짜에만 연도를 붙인다('12/31~2027/1/2').
export function eventRangeLabel(ev, currentYear) {
  const label = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return y === currentYear ? `${m}/${d}` : `${y}/${m}/${d}`;
  };
  return ev.start === ev.end ? label(ev.start) : `${label(ev.start)}~${label(ev.end)}`;
}

// 교사 목록 순서: 진행 중·다가올 일정(시작일 순) 먼저, 지난 일정은 맨 아래(최근에 끝난 것부터).
export function listOrder(events, todayKey) {
  const live = events.filter((e) => e.end >= todayKey).sort(byStartThenTitle);
  const past = events.filter((e) => e.end < todayKey)
    .sort((a, b) => (a.end > b.end ? -1 : a.end < b.end ? 1 : byStartThenTitle(a, b)));
  return [...live, ...past];
}
