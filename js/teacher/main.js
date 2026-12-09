// 교사 화면: 구글 로그인 → 등록된 교사인지 확인 → 역할에 맞는 탭을 보여준다.
import { onAuthStateChanged, signInWithPopup, signOut, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, isConfigured } from '../firebase.js';
import { normalizeEmail } from '../lib/teachers.js';
import { escapeHtml } from '../lib/escape.js';
import * as callsTab from './calls-tab.js';
import * as homeroomTab from './homeroom-tab.js';
import * as adminTab from './admin-tab.js';

const TABS = [
  { id: 'calls', label: '호출', mod: callsTab, visible: () => true },
  { id: 'homeroom', label: '우리 반', mod: homeroomTab, visible: (me) => !!me.homeroom },
  { id: 'admin', label: '관리', mod: adminTab, visible: (me) => me.role === 'admin' },
];

const $ = (sel) => document.querySelector(sel);
let cleanupTab = null;

function showError(text) {
  const el = $('#page-error');
  el.textContent = text;
  el.hidden = !text;
}

function openTab(id, me) {
  const tab = TABS.find((t) => t.id === id);
  if (typeof cleanupTab === 'function') cleanupTab();
  document.querySelectorAll('#tabs [data-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === id));
  const body = $('#tab-body');
  body.innerHTML = '';
  const el = document.createElement('div');
  body.append(el);
  cleanupTab = tab.mod.mount(el, me);
}

function resetView() {
  if (typeof cleanupTab === 'function') cleanupTab();
  cleanupTab = null;
  $('#tab-body').innerHTML = '';
  $('#tabs').hidden = true;
  $('#tabs').innerHTML = '';
  $('#unregistered').hidden = true;
  $('#signed-out').hidden = true;
  $('#logout').hidden = true;
  $('#who').textContent = '';
  showError('');
}

async function onSignedIn(user) {
  const email = normalizeEmail(user.email);
  const snap = await getDoc(doc(db, 'teachers', email));
  $('#logout').hidden = false;
  if (!snap.exists()) {
    $('#who').textContent = email;
    $('#unregistered').textContent = `등록되지 않은 계정입니다. 관리자에게 이메일 등록을 요청해 주세요. (${email})`;
    $('#unregistered').hidden = false;
    return;
  }
  const data = snap.data();
  const me = { uid: user.uid, email, name: data.name, role: data.role, homeroom: data.homeroom ?? null };
  $('#who').innerHTML = `<b>${escapeHtml(me.name)}</b> 선생님 · ${escapeHtml(email)}`;
  const visible = TABS.filter((t) => t.visible(me));
  $('#tabs').innerHTML = visible.map((t) => `<button type="button" data-tab="${t.id}">${t.label}</button>`).join('');
  $('#tabs').hidden = false;
  $('#tabs').querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab, me)));
  openTab('calls', me);
}

function start() {
  if (!isConfigured) {
    showError('Firebase 설정이 필요해요. docs/SETUP.md 의 안내를 따라 js/config.js 를 채워 주세요.');
    return;
  }
  $('#login').addEventListener('click', () => {
    signInWithPopup(auth, new GoogleAuthProvider()).catch((err) => {
      if (err?.code !== 'auth/popup-closed-by-user') showError('로그인하지 못했어요. 다시 시도해 주세요.');
    });
  });
  $('#logout').addEventListener('click', () => signOut(auth));
  onAuthStateChanged(auth, (user) => {
    resetView();
    if (!user) {
      $('#signed-out').hidden = false;
      return;
    }
    onSignedIn(user).catch(() => showError('계정 정보를 불러오지 못했어요. 새로 고침해 주세요.'));
  });
}

start();
