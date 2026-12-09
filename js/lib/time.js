// 교시·상태·만료 계산. Firebase에 의존하지 않는 순수 모듈이다.

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri'];
export const LUNCH_MIN_GAP = 30;

const WEEK_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const pad = (n) => String(n).padStart(2, '0');

export function parseHM(s) {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
}

export function dateKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dayKey(d) {
  return WEEK_KEYS[d.getDay()];
}

export function endOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 0);
}

export function validatePeriods(periods) {
  for (const p of periods) {
    if (!HM_RE.test(p.start ?? '') || !HM_RE.test(p.end ?? '')) return '시각 형식은 HH:MM 이어야 해요';
  }
  for (const p of periods) {
    if (parseHM(p.start) >= parseHM(p.end)) return '시작 시각이 종료 시각보다 빨라야 해요';
  }
  for (let i = 1; i < periods.length; i++) {
    if (parseHM(periods[i].start) <= parseHM(periods[i - 1].start)) return '교시는 시간 순서대로 입력해 주세요';
  }
  for (let i = 1; i < periods.length; i++) {
    if (parseHM(periods[i].start) < parseHM(periods[i - 1].end)) return '교시 시간이 서로 겹쳐요';
  }
  return null;
}

export function todaySchedule(periods, row) {
  if (!Array.isArray(row) || !Array.isArray(periods)) return [];
  const subjects = periods.map((_, i) => String(row[i] ?? '').trim());
  let last = -1;
  subjects.forEach((s, i) => { if (s) last = i; });
  return periods.slice(0, last + 1).map((p, i) => ({ no: p.no, subject: subjects[i], start: p.start, end: p.end }));
}

function at(now, hm) {
  const m = parseHM(hm);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(m / 60), m % 60, 0, 0);
}

const minutesUntil = (now, target) => Math.ceil((target - now) / 60000);

export function getDayStatus(now, periods, row) {
  if (!DAY_KEYS.includes(dayKey(now))) return { kind: 'noSchedule' };
  const schedule = todaySchedule(periods, row);
  if (schedule.length === 0) return { kind: 'noSchedule' };

  const i = schedule.findIndex((s) => at(now, s.end) > now);
  if (i === -1) return { kind: 'after' };
  const slot = schedule[i];
  const start = at(now, slot.start);
  if (now >= start) {
    return { kind: 'class', current: slot, next: schedule[i + 1] ?? null, minutesLeft: minutesUntil(now, at(now, slot.end)) };
  }
  if (i === 0) return { kind: 'before', next: slot, minutesLeft: minutesUntil(now, start) };
  const gap = parseHM(slot.start) - parseHM(schedule[i - 1].end);
  return { kind: 'break', lunch: gap >= LUNCH_MIN_GAP, next: slot, minutesLeft: minutesUntil(now, start) };
}

export function computeExpiry(now, periods, row) {
  if (!DAY_KEYS.includes(dayKey(now))) return endOfDay(now);
  const schedule = todaySchedule(periods, row);
  const i = schedule.findIndex((s) => at(now, s.end) > now);
  if (i === -1 || !schedule[i + 1]) return endOfDay(now);
  return at(now, schedule[i + 1].start);
}

// 전광판 카드 줄: 교시마다 종료/수업 중/다음/대기 상태를 붙인다.
export function boardSlots(now, periods, row) {
  const status = getDayStatus(now, periods, row);
  if (status.kind === 'noSchedule') return { phase: 'none', slots: [] };
  const schedule = todaySchedule(periods, row);
  const pick = status.kind === 'class' ? status.current : status.next;
  const pivot = pick ? schedule.findIndex((s) => s.no === pick.no) : schedule.length;
  const phase = status.kind === 'break' ? (status.lunch ? 'lunch' : 'break') : status.kind;

  const slots = schedule.map((s, i) => {
    const slot = { ...s };
    if (i < pivot) slot.state = 'done';
    else if (i === pivot && phase === 'class') {
      const start = at(now, s.start);
      const end = at(now, s.end);
      slot.state = 'current';
      slot.minutesLeft = status.minutesLeft;
      slot.progress = Math.min(1, Math.max(0, (now - start) / (end - start)));
    } else if (i === pivot) {
      slot.state = 'next';
      slot.startsIn = status.minutesLeft;
    } else if (i === pivot + 1 && phase === 'class') slot.state = 'next';
    else slot.state = 'waiting';
    return slot;
  });
  return { phase, slots };
}
