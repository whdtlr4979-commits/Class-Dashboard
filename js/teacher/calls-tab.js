// 호출 탭: 반을 고르고 번호·이름을 직접 입력해 호출을 보낸다. 학생 명단은 없다.
import {
  collection, doc, query, where, orderBy, onSnapshot, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase.js';
import { computeExpiry, dateKey, dayKey } from '../lib/time.js';
import { validateCallInput, endFields, callFromDoc, isOverdue, CALL_LIMITS } from '../lib/calls.js';
import { escapeHtml as e } from '../lib/escape.js';

const pad = (n) => String(n).padStart(2, '0');
const hm = (d) => (d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '');

function statusLabel(call, now) {
  if (call.status === 'active') return isOverdue(call, now) ? '자동 종료' : '확인 안 됨';
  return { confirmed: '확인됨', cancelled: '취소됨', expired: '자동 종료' }[call.status] ?? call.status;
}

const EXPIRE_RETRY_MS = 30000;

// 정리 작업: (1) 종료 시각이 지났는데 아직 내용이 남은 호출은 보낸 사람·반과 상관없이 모두 비우고,
// (2) 지난 날짜의 호출 문서를 지운다. TV가 꺼져 있어도 학생 정보가 남지 않게 하는 보조 장치다.
async function cleanupCalls() {
  const now = new Date();
  const active = await getDocs(query(collection(db, 'calls'), where('status', '==', 'active')));
  await Promise.all(active.docs.map((d) => {
    const c = callFromDoc(d.id, d.data());
    if (!isOverdue(c, now)) return null;
    return updateDoc(d.ref, endFields('expired', serverTimestamp())).catch(() => {});
  }));
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const snap = await getDocs(query(collection(db, 'calls'), where('createdAt', '<', Timestamp.fromDate(midnight))));
  await Promise.all(snap.docs.map((d) => {
    const c = callFromDoc(d.id, d.data());
    if (c.status === 'active' && !isOverdue(c, now)) return null;
    return deleteDoc(d.ref).catch(() => {});
  }));
}

export function mount(el, me) {
  el.innerHTML = `
    <section class="card">
      <h2>학생 호출</h2>
      <div class="field">
        <span class="label">반</span>
        <div id="call-classes" class="chips">불러오는 중…</div>
      </div>
      <label class="field">
        <span class="label">학생</span>
        <input id="call-target" maxlength="${CALL_LIMITS.target}" placeholder="12번 또는 이름" autocomplete="off">
      </label>
      <label class="field">
        <span class="label">메시지</span>
        <input id="call-message" maxlength="${CALL_LIMITS.message}" placeholder="교무실(2층)로 와주세요" autocomplete="off">
      </label>
      <p class="hint">※ 학생 이름 외 민감한 내용(사유 등)은 적지 마세요</p>
      <p id="call-error" class="error" hidden></p>
      <div class="actions"><button type="button" id="call-send" class="primary">호출 보내기</button></div>
    </section>
    <section class="card">
      <h2>오늘 보낸 호출</h2>
      <ul id="my-calls" class="list"></ul>
    </section>`;

  const $ = (sel) => el.querySelector(sel);
  const classNames = new Map();
  let selected = null;
  let myCalls = [];
  const expireTried = new Map();

  const showError = (text) => {
    $('#call-error').textContent = text;
    $('#call-error').hidden = !text;
  };

  getDocs(query(collection(db, 'classes'), orderBy('order'))).then((snap) => {
    snap.docs.forEach((d) => classNames.set(d.id, d.data().name));
    $('#call-classes').innerHTML = snap.docs
      .map((d) => `<button type="button" data-class-id="${e(d.id)}">${e(d.data().name)}</button>`)
      .join('') || '등록된 반이 없어요';
    $('#call-classes').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      selected = b.dataset.classId;
      $('#call-classes').querySelectorAll('button').forEach((x) => x.classList.toggle('is-selected', x === b));
    }));
    drawList();
  }).catch(() => showError('반 목록을 불러오지 못했어요. 새로 고침해 주세요.'));

  function drawList() {
    const now = new Date();
    const today = dateKey(now);
    const list = myCalls
      .filter((c) => c.createdAt && dateKey(c.createdAt) === today)
      .sort((a, b) => b.createdAt - a.createdAt);
    $('#my-calls').innerHTML = list.map((c) => {
      const live = c.status === 'active' && !isOverdue(c, now);
      const who = c.target ? ` ${e(c.target)}` : '';
      return `<li data-call-id="${e(c.id)}" class="${live ? 'is-live' : ''}">`
        + `<span>${e(classNames.get(c.classId) ?? c.classId)}${who} · ${hm(c.createdAt)} · <b>${statusLabel(c, now)}</b></span>`
        + `${live ? `<button type="button" class="cancel" data-call-id="${e(c.id)}">취소</button>` : ''}</li>`;
    }).join('') || '<li class="empty">오늘 보낸 호출이 없어요</li>';

    // 내 호출 중 종료 시각이 지난 것은 내용을 비운다(실패하면 무시).
    list.filter((c) => isOverdue(c, now) && now - (expireTried.get(c.id) ?? 0) >= EXPIRE_RETRY_MS).forEach((c) => {
      expireTried.set(c.id, now.getTime());
      updateDoc(doc(db, 'calls', c.id), endFields('expired', serverTimestamp())).catch(() => {});
    });
  }

  $('#my-calls').addEventListener('click', (ev) => {
    const btn = ev.target.closest('button.cancel');
    if (!btn) return;
    btn.disabled = true;
    updateDoc(doc(db, 'calls', btn.dataset.callId), endFields('cancelled', serverTimestamp()))
      .catch(() => { btn.disabled = false; });
  });

  $('#call-send').addEventListener('click', async () => {
    const result = validateCallInput({ classId: selected ?? '', target: $('#call-target').value, message: $('#call-message').value });
    if (!result.ok) {
      showError(result.error);
      return;
    }
    showError('');
    const btn = $('#call-send');
    btn.disabled = true;
    try {
      const { classId, target, message } = result.value;
      const [settings, cls] = await Promise.all([getDoc(doc(db, 'settings', 'school')), getDoc(doc(db, 'classes', classId))]);
      const now = new Date();
      const row = cls.data()?.timetable?.[dayKey(now)];
      const expiresAt = computeExpiry(now, settings.data()?.periods ?? [], row);
      await addDoc(collection(db, 'calls'), {
        classId, target, message,
        senderUid: me.uid, senderName: me.name,
        createdAt: serverTimestamp(), expiresAt: Timestamp.fromDate(expiresAt),
        status: 'active', endedAt: null,
      });
      $('#call-target').value = '';
      $('#call-target').focus();
    } catch {
      showError('호출을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      btn.disabled = false;
    }
  });

  const unsub = onSnapshot(query(collection(db, 'calls'), where('senderUid', '==', me.uid)), (snap) => {
    myCalls = snap.docs.map((d) => callFromDoc(d.id, d.data({ serverTimestamps: 'estimate' })));
    drawList();
  });
  const timer = setInterval(drawList, 30000);
  cleanupCalls().catch(() => {});

  return () => {
    unsub();
    clearInterval(timer);
  };
}
