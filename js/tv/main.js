// 교실 TV 화면. 로그인하지 않고 자기 반의 시간표·공지·일정·호출을 보여준다.
import {
  doc, collection, query, where, orderBy, onSnapshot, getDoc, getDocs, updateDoc, serverTimestamp,
} from 'firebase/firestore';
import { db, isConfigured } from '../firebase.js';
import { boardSlots, dayKey, dateKey } from '../lib/time.js';
import { callFromDoc, visibleCalls, isOverdue, endFields } from '../lib/calls.js';
import { noticeFromDoc, visibleNotices, pageNotices } from '../lib/notices.js';
import { eventFromDoc, visibleEvents, monthEvents, nextEvent, monthCells, eventsByDay } from '../lib/events.js';
import { escapeHtml } from '../lib/escape.js';
import { renderDate, renderClock, renderBoard, renderPhase, renderNotices, renderCalls, renderCalendar } from './render.js';
import { watchCalendar } from './calendar-fit.js';

const CLASS_KEY = 'dashboard.classId';
const NOTICE_PAGE_MS = 8000;
const EXPIRE_RETRY_MS = 30000;
const OFFLINE_RETRY_MS = 10000;

const $ = (sel) => document.querySelector(sel);

const state = {
  classId: null,
  periods: [],
  timetable: {},
  notices: [],
  events: [],
  calls: [],
  noticePage: 0,
  shownCallKey: null,
  seenCallIds: new Set(),
  expireTried: new Map(),
  offline: false,
  started: false,
  fitCalendar: () => {},
};

function showMessage(text) {
  const el = $('#message');
  el.textContent = text;
  el.hidden = false;
}

// 켜질 때 인터넷이 아직 연결되지 않았으면 "반이 없어요"처럼 잘못 보이지 않게,
// 연결을 기다린다는 안내를 띄우고 잠시 뒤 다시 불러온다.
function retryLater() {
  $('#class-picker').hidden = true;
  showMessage('인터넷 연결을 기다리는 중이에요. 잠시 뒤 다시 시도해요.');
  setTimeout(() => location.reload(), OFFLINE_RETRY_MS);
}

async function showPicker({ closable = false } = {}) {
  const picker = $('#class-picker');
  picker.hidden = false;
  picker.innerHTML = '<h2>이 교실은 몇 반인가요?</h2><div class="picker-buttons">불러오는 중…</div>'
    + (closable ? '<button type="button" class="close">닫기</button>' : '');
  picker.querySelector('button.close')?.addEventListener('click', () => { picker.hidden = true; });
  let snap;
  try {
    snap = await getDocs(query(collection(db, 'classes'), orderBy('order')));
  } catch {
    retryLater();
    return;
  }
  if (snap.empty && snap.metadata.fromCache) {
    retryLater();
    return;
  }
  const buttons = snap.docs
    .map((d) => `<button type="button" data-class-id="${escapeHtml(d.id)}">${escapeHtml(d.data().name)}</button>`)
    .join('');
  picker.querySelector('.picker-buttons').innerHTML = buttons || '아직 등록된 반이 없어요. 교사 화면의 관리 탭에서 반을 추가해 주세요.';
  picker.querySelectorAll('button[data-class-id]').forEach((b) => b.addEventListener('click', () => {
    localStorage.setItem(CLASS_KEY, b.dataset.classId);
    const params = new URLSearchParams(location.search);
    params.delete('class');
    const qs = params.toString();
    location.href = `${location.pathname}${qs ? `?${qs}` : ''}`;
  }));
}

function resolveClassId() {
  const fromUrl = new URLSearchParams(location.search).get('class');
  if (fromUrl) localStorage.setItem(CLASS_KEY, fromUrl);
  return fromUrl || localStorage.getItem(CLASS_KEY);
}

function drawNotices() {
  const list = visibleNotices(state.notices, state.classId, dateKey(new Date()));
  const { items } = pageNotices(list, state.noticePage);
  $('#notices').innerHTML = renderNotices(items);
}

// 날짜가 바뀌면 화면을 새로 불러오므로, 달력은 일정이 바뀔 때만 다시 그린다.
// 칸에는 이번 달에 걸친 일정을 모두(지난 것은 흐리게), 머리의 D-day에는 아직 안 끝난 일정만 쓴다.
function drawCalendar() {
  const now = new Date();
  const todayKey = dateKey(now);
  const list = visibleEvents(state.events, state.classId, todayKey);
  const cells = monthCells(now.getFullYear(), now.getMonth());
  $('#calendar').innerHTML = renderCalendar({
    month0: now.getMonth(),
    todayKey,
    cells,
    byDay: eventsByDay(monthEvents(state.events, state.classId, cells[0].key, cells.at(-1).key), cells),
    next: nextEvent(list, todayKey),
  });
  state.fitCalendar();
}

function drawCalls(now) {
  const list = visibleCalls(state.calls, now);
  const key = list.map((c) => c.id).join(',');
  if (key === state.shownCallKey) return;
  state.shownCallKey = key;
  const newIds = new Set(list.filter((c) => !state.seenCallIds.has(c.id)).map((c) => c.id));
  list.forEach((c) => state.seenCallIds.add(c.id));
  $('#calls').innerHTML = renderCalls(list, newIds);
}

// 종료 시각이 지난 호출은 내용을 비운다. PC 시계가 서버보다 빠르면 규칙이 거부할 수 있으니
// 실패는 무시하고 잠시 뒤 다시 시도한다.
function expireOverdue(now) {
  for (const c of state.calls) {
    if (!isOverdue(c, now)) continue;
    const last = state.expireTried.get(c.id) ?? 0;
    if (now.getTime() - last < EXPIRE_RETRY_MS) continue;
    state.expireTried.set(c.id, now.getTime());
    updateDoc(doc(db, 'calls', c.id), endFields('expired', serverTimestamp())).catch(() => {});
  }
}

function tick(startDay) {
  const now = new Date();
  if (dateKey(now) !== startDay) {
    location.reload();
    return;
  }
  $('#date').textContent = renderDate(now);
  $('#clock').textContent = renderClock(now);
  const row = state.timetable[dayKey(now)];
  const board = boardSlots(now, state.periods, row);
  $('#board').innerHTML = renderBoard(board);
  const phase = renderPhase(board.phase);
  $('#phase').textContent = phase;
  $('#phase').hidden = !phase;
  drawCalls(now);
  expireOverdue(now);
  $('#conn').hidden = !(state.offline || !navigator.onLine);
}

async function start() {
  $('#change-class').addEventListener('click', () => showPicker({ closable: state.started }));

  if (!isConfigured) {
    showMessage('Firebase 설정이 필요해요. docs/SETUP.md 의 안내를 따라 js/config.js 를 채워 주세요.');
    return;
  }

  state.classId = resolveClassId();
  let classSnap = null;
  if (state.classId) {
    try {
      classSnap = await getDoc(doc(db, 'classes', state.classId));
    } catch {
      retryLater();
      return;
    }
  }
  if (!classSnap?.exists()) {
    await showPicker();
    return;
  }

  state.started = true;
  onSnapshot(doc(db, 'settings', 'school'), (snap) => {
    state.periods = snap.data()?.periods ?? [];
  });
  onSnapshot(doc(db, 'classes', state.classId), { includeMetadataChanges: true }, (snap) => {
    state.offline = snap.metadata.fromCache;
    const data = snap.data() ?? {};
    $('#class-name').textContent = data.name ?? '';
    state.timetable = data.timetable ?? {};
  });
  onSnapshot(query(collection(db, 'notices'), where('scope', 'in', ['all', state.classId])), (snap) => {
    state.notices = snap.docs.map((d) => noticeFromDoc(d.id, d.data()));
    drawNotices();
  });
  state.fitCalendar = watchCalendar($('#calendar'));
  drawCalendar();
  onSnapshot(query(collection(db, 'events'), where('scope', 'in', ['all', state.classId])), (snap) => {
    state.events = snap.docs.map((d) => eventFromDoc(d.id, d.data()));
    drawCalendar();
  });
  onSnapshot(query(collection(db, 'calls'), where('classId', '==', state.classId), where('status', '==', 'active')), (snap) => {
    state.calls = snap.docs.map((d) => callFromDoc(d.id, d.data()));
    drawCalls(new Date());
  });

  $('#calls').addEventListener('click', (ev) => {
    const btn = ev.target.closest('button.confirm');
    if (!btn) return;
    btn.disabled = true;
    updateDoc(doc(db, 'calls', btn.dataset.callId), endFields('confirmed', serverTimestamp()))
      .catch(() => { btn.disabled = false; });
  });

  setInterval(() => {
    state.noticePage += 1;
    drawNotices();
  }, NOTICE_PAGE_MS);

  const startDay = dateKey(new Date());
  tick(startDay);
  setInterval(() => tick(startDay), 1000);
}

start();
