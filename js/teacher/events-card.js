// 일정 카드: 담임은 우리 반 일정을, 관리자는 전체 학사일정을 올리고 지운다.
// 우리 반 탭과 관리 탭이 함께 쓴다(scope 로 구분).
import {
  collection, doc, query, where, onSnapshot, addDoc, deleteDoc, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase.js';
import { dateKey } from '../lib/time.js';
import { validateEventInput, eventFromDoc, EVENT_TITLE_MAX } from '../lib/events.js';
import { escapeHtml as e } from '../lib/escape.js';

const md = (key) => { const [, m, d] = key.split('-').map(Number); return `${m}/${d}`; };
const span = (ev) => (ev.start === ev.end ? md(ev.start) : `${md(ev.start)}~${md(ev.end)}`);

export function mountEvents(el, me, scope) {
  el.innerHTML = `
    <h2>${scope === 'all' ? '전체 학사일정 (10개 반 모두에 보여요)' : '우리 반 일정'}</h2>
    <div class="inline-form">
      <input id="event-title" maxlength="${EVENT_TITLE_MAX}" placeholder="일정 제목 (예: 2학기 기말고사)" autocomplete="off">
      <label>시작 <input id="event-start" type="date"></label>
      <label>종료 <input id="event-end" type="date"></label>
      <button type="button" id="event-add" class="primary">올리기</button>
    </div>
    <p class="hint">※ 학생 이름 등 민감한 내용은 적지 마세요 · 종료일을 비우면 하루 일정이에요</p>
    <p id="event-error" class="error" hidden></p>
    <ul id="event-list" class="list"></ul>`;

  const $ = (sel) => el.querySelector(sel);
  const showError = (text) => {
    $('#event-error').textContent = text;
    $('#event-error').hidden = !text;
  };

  const unsub = onSnapshot(query(collection(db, 'events'), where('scope', '==', scope)), (snap) => {
    const today = dateKey(new Date());
    const list = snap.docs
      .map((d) => eventFromDoc(d.id, d.data({ serverTimestamps: 'estimate' })))
      .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.title.localeCompare(b.title, 'ko')));
    $('#event-list').innerHTML = list.map((ev) => {
      const past = ev.end < today;
      return `<li data-event-id="${e(ev.id)}" class="${past ? 'is-past' : ''}">`
        + `<span class="text"><b class="when">${span(ev)}</b> ${e(ev.title)}${past ? ' <small>(지난 일정)</small>' : ''}</span>`
        + `<button type="button" class="delete" data-event-id="${e(ev.id)}">삭제</button></li>`;
    }).join('') || '<li class="empty">올린 일정이 없어요</li>';
  });

  $('#event-list').addEventListener('click', (ev) => {
    const btn = ev.target.closest('button.delete');
    if (!btn) return;
    btn.disabled = true;
    deleteDoc(doc(db, 'events', btn.dataset.eventId)).catch(() => {
      btn.disabled = false;
      showError('일정을 지우지 못했어요.');
    });
  });

  $('#event-add').addEventListener('click', async () => {
    const result = validateEventInput({ title: $('#event-title').value, start: $('#event-start').value, end: $('#event-end').value });
    if (!result.ok) {
      showError(result.error);
      return;
    }
    showError('');
    try {
      await addDoc(collection(db, 'events'), {
        scope, ...result.value, createdBy: me.email, createdAt: serverTimestamp(),
      });
      $('#event-title').value = '';
      $('#event-start').value = '';
      $('#event-end').value = '';
    } catch {
      showError('일정을 올리지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    }
  });

  return unsub;
}
