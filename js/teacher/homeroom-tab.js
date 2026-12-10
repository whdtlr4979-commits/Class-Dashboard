// 우리 반 탭: 담임이 자기 반 시간표·공지·일정을 관리한다.
// mountNotices 는 관리 탭의 전체 공지에서도 재사용한다.
import {
  collection, doc, query, where, onSnapshot, getDoc, addDoc, updateDoc, deleteDoc, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase.js';
import { DAY_KEYS, dateKey } from '../lib/time.js';
import { validateNoticeInput, noticeFromDoc, NOTICE_MAX } from '../lib/notices.js';
import { escapeHtml as e } from '../lib/escape.js';
import { mountEvents } from './events-card.js';

const DAY_LABELS = { mon: '월', tue: '화', wed: '수', thu: '목', fri: '금' };

export function mountNotices(el, me, scope) {
  el.innerHTML = `
    <h2>${scope === 'all' ? '전체 반 공지 (10개 반 모두에 보여요)' : '우리 반 공지'}</h2>
    <div class="inline-form">
      <input id="notice-text" maxlength="${NOTICE_MAX}" placeholder="공지 내용" autocomplete="off">
      <label>언제까지 <input id="notice-until" type="date"></label>
      <button type="button" id="notice-add" class="primary">올리기</button>
    </div>
    <p class="hint">※ 민감한 내용은 적지 마세요 · 날짜를 비우면 직접 지울 때까지 보여요</p>
    <p id="notice-error" class="error" hidden></p>
    <ul id="notice-list" class="list"></ul>`;

  const $ = (sel) => el.querySelector(sel);
  const showError = (text) => {
    $('#notice-error').textContent = text;
    $('#notice-error').hidden = !text;
  };

  const unsub = onSnapshot(query(collection(db, 'notices'), where('scope', '==', scope)), (snap) => {
    const today = dateKey(new Date());
    const list = snap.docs
      .map((d) => noticeFromDoc(d.id, d.data({ serverTimestamps: 'estimate' })))
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
    $('#notice-list').innerHTML = list.map((n) => {
      const past = n.until && n.until < today;
      const until = n.until ? `~${n.until}` : '기간 없음';
      return `<li data-notice-id="${e(n.id)}" class="${past ? 'is-past' : ''}">`
        + `<span class="text">${e(n.text)} <small>(${until}${past ? ' · 기간 지남' : ''})</small></span>`
        + `<button type="button" class="delete" data-notice-id="${e(n.id)}">삭제</button></li>`;
    }).join('') || '<li class="empty">올린 공지가 없어요</li>';
  });

  $('#notice-list').addEventListener('click', (ev) => {
    const btn = ev.target.closest('button.delete');
    if (!btn) return;
    btn.disabled = true;
    deleteDoc(doc(db, 'notices', btn.dataset.noticeId)).catch(() => {
      btn.disabled = false;
      showError('공지를 지우지 못했어요.');
    });
  });

  $('#notice-add').addEventListener('click', async () => {
    const result = validateNoticeInput({ text: $('#notice-text').value, until: $('#notice-until').value });
    if (!result.ok) {
      showError(result.error);
      return;
    }
    showError('');
    try {
      await addDoc(collection(db, 'notices'), {
        scope, ...result.value, createdBy: me.email, createdAt: serverTimestamp(),
      });
      $('#notice-text').value = '';
      $('#notice-until').value = '';
    } catch {
      showError('공지를 올리지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    }
  });

  return unsub;
}

function mountTimetable(el, me) {
  el.innerHTML = '<h2>우리 반 시간표</h2><div id="tt-grid">불러오는 중…</div>'
    + '<div class="actions"><span id="tt-saved" class="ok" hidden>저장했어요</span>'
    + '<p id="tt-error" class="error" hidden></p>'
    + '<button type="button" id="tt-save" class="primary" disabled>시간표 저장</button></div>'
    + '<p class="hint">칸에는 과목명이나 "선택A"처럼 원하는 글자를 적어요. 수업이 없는 칸은 비워 두세요.</p>';
  const $ = (sel) => el.querySelector(sel);
  let periods = [];

  Promise.all([getDoc(doc(db, 'settings', 'school')), getDoc(doc(db, 'classes', me.homeroom))]).then(([s, c]) => {
    periods = s.data()?.periods ?? [];
    const tt = c.data()?.timetable ?? {};
    if (periods.length === 0) {
      $('#tt-grid').textContent = '관리자가 교시 시각을 먼저 입력해야 해요.';
      return;
    }
    const head = `<tr><th></th>${DAY_KEYS.map((d) => `<th>${DAY_LABELS[d]}</th>`).join('')}</tr>`;
    const rows = periods.map((p, i) => `<tr><th>${p.no}교시</th>${DAY_KEYS.map((d) => (
      `<td><input data-day="${d}" data-index="${i}" maxlength="20" value="${e(tt[d]?.[i] ?? '')}"></td>`
    )).join('')}</tr>`).join('');
    $('#tt-grid').innerHTML = `<table>${head}${rows}</table>`;
    $('#tt-save').disabled = false; // 표가 그려진 뒤에만 저장할 수 있다(빈 시간표로 덮어쓰기 방지).
    $('#tt-grid').addEventListener('input', () => { $('#tt-saved').hidden = true; });
  }).catch(() => { $('#tt-grid').textContent = '시간표를 불러오지 못했어요. 새로 고침해 주세요.'; });

  $('#tt-save').addEventListener('click', async () => {
    const timetable = Object.fromEntries(DAY_KEYS.map((d) => [d, periods.map((_, i) => (
      el.querySelector(`input[data-day="${d}"][data-index="${i}"]`)?.value.trim() ?? ''
    ))]));
    $('#tt-error').hidden = true;
    try {
      await updateDoc(doc(db, 'classes', me.homeroom), { timetable });
      $('#tt-saved').hidden = false;
    } catch {
      $('#tt-error').textContent = '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
      $('#tt-error').hidden = false;
    }
  });
}

export function mount(el, me) {
  const tt = document.createElement('section');
  tt.className = 'card';
  const notices = document.createElement('section');
  notices.className = 'card';
  const events = document.createElement('section');
  events.className = 'card';
  el.append(tt, notices, events);
  mountTimetable(tt, me);
  const unsubNotices = mountNotices(notices, me, me.homeroom);
  const unsubEvents = mountEvents(events, me, me.homeroom);
  return () => {
    unsubNotices();
    unsubEvents();
  };
}
