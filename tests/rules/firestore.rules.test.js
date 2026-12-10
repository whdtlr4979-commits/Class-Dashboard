import { test, before, beforeEach, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, collection, serverTimestamp, Timestamp,
} from 'firebase/firestore';

let env;
const HOUR = 3600e3;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-class-dashboard',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
after(async () => { await env.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'teachers/admin@s.kr'), { name: '관리자', role: 'admin', homeroom: null });
    await setDoc(doc(db, 'teachers/t3@s.kr'), { name: '삼반담임', role: 'teacher', homeroom: '3' });
    await setDoc(doc(db, 'teachers/t5@s.kr'), { name: '김교사', role: 'teacher', homeroom: null });
    await setDoc(doc(db, 'classes/3'), { name: '3반', order: 3, timetable: {} });
    await setDoc(doc(db, 'classes/4'), { name: '4반', order: 4, timetable: {} });
    await setDoc(doc(db, 'settings/school'), { periods: [] });
    await setDoc(doc(db, 'notices/n1'), { scope: '3', text: 'x', until: null, createdBy: 't3@s.kr', createdAt: Timestamp.now() });
    await setDoc(doc(db, 'events/e1'), { scope: '3', title: 'x', start: '2026-12-15', end: '2026-12-15', createdBy: 't3@s.kr', createdAt: Timestamp.now() });
  });
});

const as = (email) => env.authenticatedContext(email, { email, email_verified: true }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

async function seedCall(id, fields = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `calls/${id}`), {
      classId: '3', target: '12번', message: '교무실로', senderUid: 't3@s.kr', senderName: '삼반담임',
      createdAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() + HOUR),
      status: 'active', endedAt: null, ...fields,
    });
  });
}

function callData(email, name, over = {}) {
  return {
    classId: '3', target: '12번', message: '교무실로', senderUid: email, senderName: name,
    createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + HOUR),
    status: 'active', endedAt: null, ...over,
  };
}

const ended = (status) => ({ status, target: '', message: '', endedAt: serverTimestamp() });

test('anyone can read settings, classes, notices, calls', async () => {
  await seedCall('c1');
  const db = anon();
  await assertSucceeds(getDoc(doc(db, 'settings/school')));
  await assertSucceeds(getDoc(doc(db, 'classes/3')));
  await assertSucceeds(getDoc(doc(db, 'notices/n1')));
  await assertSucceeds(getDoc(doc(db, 'calls/c1')));
});

test('stranger (signed in, not registered) cannot create a call', async () => {
  await assertFails(addDoc(collection(as('x@s.kr'), 'calls'), callData('x@s.kr', 'x')));
});

test('unverified email cannot create a call', async () => {
  const db = env.authenticatedContext('t5@s.kr', { email: 't5@s.kr', email_verified: false }).firestore();
  await assertFails(addDoc(collection(db, 'calls'), callData('t5@s.kr', '김교사')));
});

test('teacher creates valid call', async () => {
  await assertSucceeds(addDoc(collection(as('t5@s.kr'), 'calls'), callData('t5@s.kr', '김교사')));
});

test('call create rejected for invalid fields', async () => {
  const db = as('t5@s.kr');
  const bad = [
    { senderUid: 'someone-else' },
    { senderName: '다른이름' },
    { classId: '99' },
    { target: 'a'.repeat(21) },
    { target: '' },
    { message: 'a'.repeat(101) },
    { expiresAt: Timestamp.fromMillis(Date.now() - HOUR) },
    { expiresAt: Timestamp.fromMillis(Date.now() + 48 * HOUR) },
    { extra: 1 },
    { status: 'confirmed' },
    { endedAt: Timestamp.now() },
    { createdAt: Timestamp.fromMillis(Date.now() - HOUR) },
  ];
  for (const over of bad) {
    await assertFails(addDoc(collection(db, 'calls'), callData('t5@s.kr', '김교사', over)));
  }
});

test('unauthenticated can confirm active call with wiped fields', async () => {
  await seedCall('c1');
  await assertSucceeds(updateDoc(doc(anon(), 'calls/c1'), ended('confirmed')));
});

test('unauthenticated confirm rejected if target not wiped', async () => {
  await seedCall('c1');
  await assertFails(updateDoc(doc(anon(), 'calls/c1'), { ...ended('confirmed'), target: '12번' }));
});

test('unauthenticated confirm rejected if call already cancelled', async () => {
  await seedCall('c1', { status: 'cancelled', target: '', message: '' });
  await assertFails(updateDoc(doc(anon(), 'calls/c1'), ended('confirmed')));
});

test('unauthenticated expire rejected before expiresAt', async () => {
  await seedCall('c1');
  await assertFails(updateDoc(doc(anon(), 'calls/c1'), ended('expired')));
});

test('unauthenticated expire succeeds after expiresAt', async () => {
  await seedCall('c1', { expiresAt: Timestamp.fromMillis(Date.now() - 60e3) });
  await assertSucceeds(updateDoc(doc(anon(), 'calls/c1'), ended('expired')));
});

test('unauthenticated cannot cancel', async () => {
  await seedCall('c1');
  await assertFails(updateDoc(doc(anon(), 'calls/c1'), ended('cancelled')));
});

test('only sender can cancel', async () => {
  await seedCall('c1');
  await assertFails(updateDoc(doc(as('t5@s.kr'), 'calls/c1'), ended('cancelled')));
  await assertSucceeds(updateDoc(doc(as('t3@s.kr'), 'calls/c1'), ended('cancelled')));
});

test('unauthenticated cannot change classId or delete call', async () => {
  await seedCall('c1');
  await assertFails(updateDoc(doc(anon(), 'calls/c1'), { ...ended('confirmed'), classId: '4' }));
  await assertFails(deleteDoc(doc(anon(), 'calls/c1')));
});

test('teacher can delete ended call; cannot delete active unexpired call', async () => {
  await seedCall('done', { status: 'confirmed', target: '', message: '' });
  await seedCall('live');
  await seedCall('overdue', { expiresAt: Timestamp.fromMillis(Date.now() - 60e3) });
  const db = as('t5@s.kr');
  await assertSucceeds(deleteDoc(doc(db, 'calls/done')));
  await assertSucceeds(deleteDoc(doc(db, 'calls/overdue')));
  await assertFails(deleteDoc(doc(db, 'calls/live')));
  await assertFails(deleteDoc(doc(as('x@s.kr'), 'calls/done')));
});

test('homeroom t3 updates own timetable only', async () => {
  const db = as('t3@s.kr');
  await assertSucceeds(updateDoc(doc(db, 'classes/3'), { timetable: { wed: ['국어'] } }));
  await assertFails(updateDoc(doc(db, 'classes/4'), { timetable: { wed: ['국어'] } }));
  await assertFails(updateDoc(doc(db, 'classes/3'), { name: '바꿈' }));
  await assertFails(updateDoc(doc(db, 'classes/3'), { timetable: 'x' }));
  await assertFails(updateDoc(doc(as('t5@s.kr'), 'classes/3'), { timetable: {} }));
  await assertFails(updateDoc(doc(anon(), 'classes/3'), { timetable: {} }));
});

test('admin manages classes', async () => {
  const db = as('admin@s.kr');
  await assertSucceeds(setDoc(doc(db, 'classes/5'), { name: '5반', order: 5, timetable: {} }));
  await assertSucceeds(updateDoc(doc(db, 'classes/5'), { name: '오반' }));
  await assertSucceeds(deleteDoc(doc(db, 'classes/5')));
  await assertFails(setDoc(doc(as('t3@s.kr'), 'classes/6'), { name: '6반', order: 6, timetable: {} }));
});

function notice(email, scope, over = {}) {
  return { scope, text: '공지', until: null, createdBy: email, createdAt: serverTimestamp(), ...over };
}

test('notice scopes', async () => {
  await assertSucceeds(addDoc(collection(as('t3@s.kr'), 'notices'), notice('t3@s.kr', '3')));
  await assertFails(addDoc(collection(as('t3@s.kr'), 'notices'), notice('t3@s.kr', '4')));
  await assertFails(addDoc(collection(as('t3@s.kr'), 'notices'), notice('t3@s.kr', 'all')));
  await assertFails(addDoc(collection(as('t5@s.kr'), 'notices'), notice('t5@s.kr', '3')));
  await assertSucceeds(addDoc(collection(as('admin@s.kr'), 'notices'), notice('admin@s.kr', 'all')));
  await assertSucceeds(addDoc(collection(as('admin@s.kr'), 'notices'), notice('admin@s.kr', '4')));
});

test('notice create rejected for invalid fields', async () => {
  const db = as('t3@s.kr');
  for (const over of [{ text: 'a'.repeat(201) }, { text: '' }, { until: '2026/12/12' }, { createdBy: 'admin@s.kr' }, { extra: 1 }]) {
    await assertFails(addDoc(collection(db, 'notices'), notice('t3@s.kr', '3', over)));
  }
  await assertSucceeds(addDoc(collection(db, 'notices'), notice('t3@s.kr', '3', { until: '2026-12-12' })));
});

test('notice delete by scope owner; no update', async () => {
  await assertFails(updateDoc(doc(as('t3@s.kr'), 'notices/n1'), { text: 'y' }));
  await assertFails(deleteDoc(doc(as('t5@s.kr'), 'notices/n1')));
  await assertSucceeds(deleteDoc(doc(as('t3@s.kr'), 'notices/n1')));
});

const ev = (email, scope, over = {}) => ({
  scope, title: '상담 주간', start: '2026-12-15', end: '2026-12-18', createdBy: email, createdAt: serverTimestamp(), ...over,
});

test('event scopes', async () => {
  await assertSucceeds(getDoc(doc(anon(), 'events/e1')));
  await assertSucceeds(addDoc(collection(as('t3@s.kr'), 'events'), ev('t3@s.kr', '3')));
  await assertFails(addDoc(collection(as('t3@s.kr'), 'events'), ev('t3@s.kr', '4')));
  await assertFails(addDoc(collection(as('t3@s.kr'), 'events'), ev('t3@s.kr', 'all')));
  await assertFails(addDoc(collection(as('t5@s.kr'), 'events'), ev('t5@s.kr', '3')));
  await assertFails(addDoc(collection(anon(), 'events'), ev('t3@s.kr', '3')));
  await assertSucceeds(addDoc(collection(as('admin@s.kr'), 'events'), ev('admin@s.kr', 'all')));
  await assertSucceeds(addDoc(collection(as('admin@s.kr'), 'events'), ev('admin@s.kr', '4')));
});

test('event create rejected for invalid fields', async () => {
  const db = as('t3@s.kr');
  const bad = [{ title: '' }, { title: '가'.repeat(41) }, { start: '2026/12/15' }, { end: '2026-12-14' },
    { createdBy: 'other@s.kr' }, { extra: 1 }, { createdAt: Timestamp.now() }];
  for (const over of bad) await assertFails(addDoc(collection(db, 'events'), ev('t3@s.kr', '3', over)));
  const { end, ...noEnd } = ev('t3@s.kr', '3');
  await assertFails(addDoc(collection(db, 'events'), noEnd));
  await assertSucceeds(addDoc(collection(db, 'events'), ev('t3@s.kr', '3', { end: '2026-12-15', start: '2026-12-15', title: '가'.repeat(40) })));
});

test('event delete by scope owner; no update', async () => {
  await assertFails(updateDoc(doc(as('t3@s.kr'), 'events/e1'), { title: 'y' }));
  await assertFails(deleteDoc(doc(as('t5@s.kr'), 'events/e1')));
  await assertSucceeds(deleteDoc(doc(as('t3@s.kr'), 'events/e1')));
});

test('only admin writes settings and teachers', async () => {
  await assertFails(setDoc(doc(as('t3@s.kr'), 'settings/school'), { periods: [] }));
  await assertSucceeds(setDoc(doc(as('admin@s.kr'), 'settings/school'), { periods: [] }));
  await assertFails(setDoc(doc(as('t3@s.kr'), 'teachers/t3@s.kr'), { name: 'x', role: 'admin', homeroom: null }));
  await assertSucceeds(setDoc(doc(as('admin@s.kr'), 'teachers/new@s.kr'), { name: 'x', role: 'teacher', homeroom: null }));
  await assertSucceeds(deleteDoc(doc(as('admin@s.kr'), 'teachers/new@s.kr')));
});

test('teacher reads own teachers doc; cannot read others; admin reads all', async () => {
  await assertSucceeds(getDoc(doc(as('t3@s.kr'), 'teachers/t3@s.kr')));
  await assertSucceeds(getDoc(doc(as('x@s.kr'), 'teachers/x@s.kr'))); // 없는 문서라도 자기 것은 조회 가능
  await assertFails(getDoc(doc(as('t3@s.kr'), 'teachers/t5@s.kr')));
  await assertFails(getDoc(doc(anon(), 'teachers/t5@s.kr')));
  await assertSucceeds(getDoc(doc(as('admin@s.kr'), 'teachers/t5@s.kr')));
});
