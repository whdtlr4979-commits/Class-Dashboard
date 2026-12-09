import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { startServer, newPage, seed, clear, getDoc, cleanup, waitFor, chromium, PERIODS, ROW, WED_1050 } from './harness.js';

let server;
let browser;

before(async () => {
  server = await startServer();
  browser = await chromium.launch();
});
after(async () => {
  await browser.close();
  await server.close();
  await cleanup();
});

beforeEach(async () => {
  await clear();
  await seed(async (db) => {
    await setDoc(doc(db, 'settings/school'), { periods: PERIODS });
    await setDoc(doc(db, 'classes/3'), { name: '3반', order: 3, timetable: { mon: ROW, tue: ROW, wed: ROW, thu: ROW, fri: ROW } });
    await setDoc(doc(db, 'classes/4'), { name: '4반', order: 4, timetable: {} });
    await setDoc(doc(db, 'teachers/t5@s.kr'), { name: '김교사', role: 'teacher', homeroom: null });
  });
});

async function teacherPage(email) {
  const page = await newPage(browser);
  await page.goto(`${server.url}/teacher.html?emulator=1`);
  await page.waitForFunction(() => typeof window.__testSignIn === 'function');
  await page.evaluate((e) => window.__testSignIn(e), email);
  return page;
}

async function tvPage() {
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(`${server.url}/index.html?class=3&emulator=1`);
  await page.waitForFunction(() => document.querySelector('#class-name')?.textContent === '3반');
  return page;
}

async function sendCall(page, classId, target, message) {
  await page.click(`#call-classes button[data-class-id="${classId}"]`);
  await page.fill('#call-target', target);
  await page.fill('#call-message', message);
  await page.click('#call-send');
}

test('unregistered account sees message', async () => {
  const page = await teacherPage('nobody@s.kr');
  await page.waitForSelector('#unregistered:not([hidden])');
  assert.ok((await page.textContent('#unregistered')).includes('등록되지 않은 계정입니다'));
  assert.equal(await page.$('[data-tab="calls"]'), null);
  await page.context().close();
});

test('teacher sends call; TV shows it; TV confirm shows 확인됨', async () => {
  const tv = await tvPage();
  const page = await teacherPage('t5@s.kr');
  await page.waitForSelector('#call-classes button[data-class-id="3"]');
  await sendCall(page, '3', '12번', '교무실로');
  await tv.waitForFunction(() => document.querySelector('#calls')?.textContent.includes('12번'), null, { timeout: 3000 });
  assert.ok((await tv.textContent('#calls')).includes('김교사 선생님'));
  await page.waitForFunction(() => document.querySelector('#my-calls')?.textContent.includes('확인 안 됨'));
  assert.equal(await page.inputValue('#call-target'), '');
  assert.equal(await page.inputValue('#call-message'), '교무실로');
  await tv.click('#calls button.confirm');
  await page.waitForFunction(() => document.querySelector('#my-calls')?.textContent.includes('확인됨'));
  await tv.context().close();
  await page.context().close();
});

test('teacher cancels call', async () => {
  const tv = await tvPage();
  const page = await teacherPage('t5@s.kr');
  await page.waitForSelector('#call-classes button[data-class-id="3"]');
  await sendCall(page, '3', '7번', '상담실로');
  await tv.waitForFunction(() => document.querySelector('#calls')?.textContent.includes('7번'));
  await page.click('#my-calls button.cancel');
  await page.waitForFunction(() => document.querySelector('#my-calls')?.textContent.includes('취소됨'));
  await tv.waitForFunction(() => document.querySelector('#calls')?.textContent.trim() === '');
  await tv.context().close();
  await page.context().close();
});

test('validation error shown', async () => {
  const page = await teacherPage('t5@s.kr');
  await page.waitForSelector('#call-classes button[data-class-id="3"]');
  await sendCall(page, '3', '   ', '교무실로');
  await page.waitForSelector('#call-error:not([hidden])');
  assert.ok((await page.textContent('#call-error')).includes('학생'));
  assert.ok(!(await page.textContent('#my-calls')).includes('교무실로'));
  await page.context().close();
});

test('teacher without homeroom sees only 호출 tab', async () => {
  const page = await teacherPage('t5@s.kr');
  await page.waitForSelector('[data-tab="calls"]');
  assert.equal(await page.$('[data-tab="homeroom"]'), null);
  assert.equal(await page.$('[data-tab="admin"]'), null);
  assert.ok((await page.textContent('#who')).includes('김교사'));
  await page.context().close();
});

test('old calls are deleted on mount', async () => {
  const yesterday = new Date(Date.now() - 24 * 3600e3);
  await seed((db) => setDoc(doc(db, 'calls/old'), {
    classId: '3', target: '', message: '', senderUid: 'x', senderName: '누군가',
    createdAt: Timestamp.fromDate(yesterday), expiresAt: Timestamp.fromDate(yesterday),
    status: 'confirmed', endedAt: Timestamp.fromDate(yesterday),
  }));
  const page = await teacherPage('t5@s.kr');
  await page.waitForSelector('[data-tab="calls"]');
  await waitFor(async () => (await getDoc('calls/old')) === null);
  await page.context().close();
});

test('opening the calls tab wipes any overdue active call, even from another sender', async () => {
  await seed((db) => setDoc(doc(db, 'calls/stale'), {
    classId: '3', target: '9번', message: '교무실로', senderUid: 'someone-else', senderName: '다른교사',
    // 생성 시각을 지금으로 둬서 자정 직후에도 '어제 호출 삭제'에 걸리지 않게 한다.
    createdAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() - 1000),
    status: 'active', endedAt: null,
  }));
  const page = await teacherPage('t5@s.kr');
  await page.waitForSelector('[data-tab="calls"]');
  const d = await waitFor(async () => { const x = await getDoc('calls/stale'); return x?.status === 'expired' && x; });
  assert.equal(d.target, '');
  assert.equal(d.message, '');
  await page.context().close();
});
