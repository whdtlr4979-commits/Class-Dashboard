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

const STATE_LABEL = { done: '종료', current: '수업 중', next: '다음', waiting: '대기' };
const PHASE_LABEL = {
  class: '', break: '쉬는 시간', lunch: '점심시간', before: '수업 시작 전', after: '오늘 수업 끝', none: '오늘은 수업이 없어요',
};

function renderCard(s) {
  let left = '';
  if (s.state === 'current') {
    left = `<span class="card-left">${s.minutesLeft}분 남음</span>`
      + `<span class="card-progress"><i style="width:${Math.round(s.progress * 100)}%"></i></span>`;
  } else if (s.startsIn != null) {
    left = `<span class="card-left">${s.startsIn}분 후 시작</span>`;
  }
  return `<li class="card is-${s.state}">`
    + `<span class="card-time">${e(s.start)}</span>`
    + `<span class="card-no">${s.no}교시</span>`
    + `<span class="card-subject">${e(s.subject)}</span>`
    + `<span class="card-state">${STATE_LABEL[s.state]}</span>`
    + left
    + '</li>';
}

export function renderBoard(board) {
  return board.slots.map(renderCard).join('');
}

export function renderPhase(phase) {
  return PHASE_LABEL[phase] ?? '';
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
