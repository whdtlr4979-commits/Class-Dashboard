// TV 화면 HTML 문자열 생성. 사용자 입력은 모두 escapeHtml 을 거친다.
import { escapeHtml as e } from '../lib/escape.js';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n) => String(n).padStart(2, '0');

export function renderDate(now) {
  return `${now.getMonth() + 1}월 ${now.getDate()}일 (${WEEK[now.getDay()]})`;
}

export function renderClock(now) {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

const slotName = (s) => (s.subject ? `${s.no}교시 ${e(s.subject)}` : `${s.no}교시`);
const nextLine = (s) => (s ? `<div class="status-next">다음: ${slotName(s)}</div>` : '');

export function renderStatus(status) {
  switch (status.kind) {
    case 'class':
      return `<div class="status-main">지금 <strong>${slotName(status.current)}</strong></div>`
        + `<div class="status-left">끝나기까지 ${status.minutesLeft}분</div>`
        + nextLine(status.next);
    case 'break':
      return `<div class="status-main"><strong>${status.lunch ? '점심시간' : '쉬는 시간'}</strong></div>`
        + `<div class="status-left">${status.next.no}교시까지 ${status.minutesLeft}분</div>`
        + nextLine(status.next);
    case 'before':
      return '<div class="status-main"><strong>수업 시작 전</strong></div>'
        + `<div class="status-left">${status.next.no}교시까지 ${status.minutesLeft}분</div>`
        + nextLine(status.next);
    case 'after':
      return '<div class="status-main"><strong>오늘 수업 끝</strong></div>';
    default:
      return '<div class="status-main"><strong>오늘은 수업이 없어요</strong></div>';
  }
}

export function renderTimetableRow(schedule, currentNo) {
  return schedule
    .map((s) => `<li class="slot${s.no === currentNo ? ' is-current' : ''}"><span class="no">${s.no}</span>${e(s.subject)}</li>`)
    .join('');
}

export function renderNotices(items) {
  if (items.length === 0) return '<li class="empty">공지가 없어요</li>';
  return items
    .map((n) => `<li>${n.scope === 'all' ? '<span class="badge">전체</span>' : ''}<span class="text">${e(n.text)}</span></li>`)
    .join('');
}

export function renderCalls(calls, newIds) {
  return calls
    .map((c) => {
      const id = e(c.id);
      const time = c.createdAt ? renderClock(c.createdAt) : '';
      return `<div class="call${newIds.has(c.id) ? ' is-new' : ''}" data-call-id="${id}">`
        + `<span class="call-text">📣 <b>${e(c.target)}</b> · ${e(c.message)} · ${time} · ${e(c.senderName)} 선생님</span>`
        + `<button class="confirm" data-call-id="${id}">확인</button></div>`;
    })
    .join('');
}
