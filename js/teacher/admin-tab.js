// 관리 탭: 교시 시각, 반 목록, 교사 등록, 전체 공지.
import {
  collection, doc, query, orderBy, onSnapshot, getDoc, setDoc, deleteDoc,
} from 'firebase/firestore';
import { db } from '../firebase.js';
import { validatePeriods } from '../lib/time.js';
import { validateTeacherInput } from '../lib/teachers.js';
import { escapeHtml as e } from '../lib/escape.js';
import { mountNotices } from './homeroom-tab.js';
import { mountEvents } from './events-card.js';

function card(el) {
  const s = document.createElement('section');
  s.className = 'card';
  el.append(s);
  return s;
}

function setMsg(node, text) {
  node.textContent = text;
  node.hidden = !text;
}

function mountPeriods(el) {
  el.innerHTML = `
    <h2>교시 시각 (모든 반 공통)</h2>
    <table><thead><tr><th>교시</th><th>시작</th><th>종료</th><th></th></tr></thead><tbody id="periods-rows"></tbody></table>
    <p id="periods-error" class="error" hidden></p>
    <div class="actions">
      <span id="periods-saved" class="ok" hidden>저장했어요</span>
      <button type="button" id="period-add" class="secondary">교시 추가</button>
      <button type="button" id="periods-save" class="primary">교시 저장</button>
    </div>`;
  const $ = (sel) => el.querySelector(sel);
  const rowHtml = (p) => `<tr><td class="no"></td>`
    + `<td><input class="start" type="time" value="${e(p.start)}"></td>`
    + `<td><input class="end" type="time" value="${e(p.end)}"></td>`
    + '<td><button type="button" class="remove">삭제</button></td></tr>';
  const renumber = () => el.querySelectorAll('#periods-rows tr').forEach((tr, i) => { tr.querySelector('.no').textContent = `${i + 1}교시`; });

  getDoc(doc(db, 'settings', 'school')).then((snap) => {
    $('#periods-rows').innerHTML = (snap.data()?.periods ?? []).map(rowHtml).join('');
    renumber();
  });
  $('#period-add').addEventListener('click', () => {
    $('#periods-rows').insertAdjacentHTML('beforeend', rowHtml({ start: '', end: '' }));
    renumber();
  });
  $('#periods-rows').addEventListener('click', (ev) => {
    if (!ev.target.closest('button.remove')) return;
    ev.target.closest('tr').remove();
    renumber();
  });
  $('#periods-save').addEventListener('click', async () => {
    setMsg($('#periods-saved'), '');
    const periods = [...el.querySelectorAll('#periods-rows tr')].map((tr, i) => ({
      no: i + 1, start: tr.querySelector('.start').value, end: tr.querySelector('.end').value,
    }));
    const err = validatePeriods(periods);
    if (err) {
      setMsg($('#periods-error'), err);
      return;
    }
    setMsg($('#periods-error'), '');
    try {
      await setDoc(doc(db, 'settings', 'school'), { periods });
      setMsg($('#periods-saved'), '저장했어요');
    } catch {
      setMsg($('#periods-error'), '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    }
  });
}

function mountClasses(el, classes) {
  el.innerHTML = `
    <h2>반 목록</h2>
    <table><thead><tr><th>번호</th><th>이름</th><th></th></tr></thead><tbody id="classes-rows"></tbody></table>
    <div class="inline-form">
      <input id="class-id" placeholder="반 번호 (예: 3)" autocomplete="off">
      <input id="class-name-input" placeholder="표시 이름 (예: 2학년 3반)" autocomplete="off">
      <button type="button" id="class-add" class="primary">반 추가</button>
    </div>
    <p id="class-error" class="error" hidden></p>`;
  const $ = (sel) => el.querySelector(sel);

  classes.subscribe((list) => {
    $('#classes-rows').innerHTML = list.map((c) => `<tr><td>${e(c.id)}</td><td>${e(c.name)}</td>`
      + `<td><button type="button" class="remove" data-class-id="${e(c.id)}">삭제</button></td></tr>`).join('');
  });

  $('#classes-rows').addEventListener('click', async (ev) => {
    const btn = ev.target.closest('button.remove');
    if (!btn) return;
    if (!window.confirm(`${btn.dataset.classId}반을 삭제할까요? 그 반의 시간표도 함께 지워져요.`)) return;
    await deleteDoc(doc(db, 'classes', btn.dataset.classId)).catch(() => setMsg($('#class-error'), '삭제하지 못했어요.'));
  });

  $('#class-add').addEventListener('click', async () => {
    const id = $('#class-id').value.trim();
    const name = $('#class-name-input').value.trim();
    if (!id || id.includes('/') || id.length > 20) return setMsg($('#class-error'), '반 번호를 확인해 주세요');
    if (!name) return setMsg($('#class-error'), '표시 이름을 입력해 주세요');
    const list = classes.current();
    if (list.some((c) => c.id === id)) return setMsg($('#class-error'), '이미 있는 반 번호예요');
    const n = Number(id);
    const order = Number.isInteger(n) ? n : Math.max(0, ...list.map((c) => c.order ?? 0)) + 1;
    setMsg($('#class-error'), '');
    try {
      await setDoc(doc(db, 'classes', id), { name, order, timetable: {} });
      $('#class-id').value = '';
      $('#class-name-input').value = '';
    } catch {
      setMsg($('#class-error'), '반을 추가하지 못했어요.');
    }
    return undefined;
  });
}

function mountTeachers(el, me, classes) {
  el.innerHTML = `
    <h2>교사 등록</h2>
    <p class="hint">등록된 이메일로 로그인한 선생님만 호출을 보낼 수 있어요. 담임 반을 지정하면 그 반의 시간표와 공지를 관리해요.</p>
    <table><thead><tr><th>이메일</th><th>이름</th><th>역할</th><th>담임</th><th></th></tr></thead><tbody id="teachers-rows"></tbody></table>
    <div class="inline-form">
      <input id="teacher-email" placeholder="구글 계정 이메일" autocomplete="off">
      <input id="teacher-name" placeholder="이름" maxlength="20" autocomplete="off">
      <select id="teacher-role"><option value="teacher">교사</option><option value="admin">관리자</option></select>
      <select id="teacher-homeroom"></select>
      <button type="button" id="teacher-add" class="primary">저장</button>
    </div>
    <p id="teacher-error" class="error" hidden></p>`;
  const $ = (sel) => el.querySelector(sel);
  let teachers = [];
  let classNames = new Map();

  const draw = () => {
    $('#teachers-rows').innerHTML = teachers.map((t) => `<tr data-email="${e(t.email)}"><td>${e(t.email)}</td><td>${e(t.name)}</td>`
      + `<td>${t.role === 'admin' ? '관리자' : '교사'}</td><td>${e(t.homeroom ? (classNames.get(t.homeroom) ?? t.homeroom) : '-')}</td>`
      + `<td><button type="button" class="edit">수정</button> <button type="button" class="remove">삭제</button></td></tr>`).join('');
  };

  classes.subscribe((list) => {
    classNames = new Map(list.map((c) => [c.id, c.name]));
    const keep = $('#teacher-homeroom').value;
    $('#teacher-homeroom').innerHTML = '<option value="">담임 아님</option>'
      + list.map((c) => `<option value="${e(c.id)}">${e(c.name)}</option>`).join('');
    $('#teacher-homeroom').value = keep;
    draw();
  });

  const unsub = onSnapshot(collection(db, 'teachers'), (snap) => {
    teachers = snap.docs.map((d) => ({ email: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    draw();
  });

  $('#teachers-rows').addEventListener('click', async (ev) => {
    const tr = ev.target.closest('tr[data-email]');
    if (!tr) return;
    const t = teachers.find((x) => x.email === tr.dataset.email);
    if (ev.target.closest('button.edit')) {
      $('#teacher-email').value = t.email;
      $('#teacher-name').value = t.name;
      $('#teacher-role').value = t.role;
      $('#teacher-homeroom').value = t.homeroom ?? '';
    } else if (ev.target.closest('button.remove')) {
      if (t.email === me.email) return setMsg($('#teacher-error'), '자기 계정은 삭제할 수 없어요');
      if (!window.confirm(`${t.name} 선생님 등록을 삭제할까요?`)) return undefined;
      await deleteDoc(doc(db, 'teachers', t.email)).catch(() => setMsg($('#teacher-error'), '삭제하지 못했어요.'));
    }
    return undefined;
  });

  $('#teacher-add').addEventListener('click', async () => {
    const result = validateTeacherInput({
      email: $('#teacher-email').value, name: $('#teacher-name').value,
      role: $('#teacher-role').value, homeroom: $('#teacher-homeroom').value,
    });
    if (!result.ok) return setMsg($('#teacher-error'), result.error);
    const { email, name, role, homeroom } = result.value;
    if (email === me.email && role !== 'admin') return setMsg($('#teacher-error'), '자기 관리자 권한은 해제할 수 없어요');
    setMsg($('#teacher-error'), '');
    try {
      await setDoc(doc(db, 'teachers', email), { name, role, homeroom });
      ['#teacher-email', '#teacher-name'].forEach((s) => { $(s).value = ''; });
      $('#teacher-role').value = 'teacher';
      $('#teacher-homeroom').value = '';
    } catch {
      setMsg($('#teacher-error'), '저장하지 못했어요.');
    }
    return undefined;
  });

  return unsub;
}

// 반 목록을 한 번 구독해 두 카드가 같이 쓴다.
function classesStore() {
  let list = [];
  const subs = [];
  const unsub = onSnapshot(query(collection(db, 'classes'), orderBy('order')), (snap) => {
    list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    subs.forEach((fn) => fn(list));
  });
  return {
    subscribe(fn) { subs.push(fn); fn(list); },
    current: () => list,
    unsub,
  };
}

export function mount(el, me) {
  const classes = classesStore();
  mountPeriods(card(el));
  mountClasses(card(el), classes);
  const unsubTeachers = mountTeachers(card(el), me, classes);
  const unsubNotices = mountNotices(card(el), me, 'all');
  const unsubEvents = mountEvents(card(el), me, 'all');
  return () => {
    classes.unsub();
    unsubTeachers();
    unsubNotices();
    unsubEvents();
  };
}
