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
    await setDoc(doc(db, 'notices/n1'), { scope: 'all', text: '내일 체육복 지참', until: null, createdBy: 'admin@s.kr', createdAt: Timestamp.now() });
    await setDoc(doc(db, 'notices/n2'), { scope: '4', text: '4반 전용', until: null, createdBy: 'admin@s.kr', createdAt: Timestamp.now() });
  });
});

const tv = (qs = 'class=3') => `${server.url}/index.html?${qs}&emulator=1`;

function seedCall(id, over = {}) {
  return seed((db) => setDoc(doc(db, `calls/${id}`), {
    classId: '3', target: '12번', message: '교무실로', senderUid: 'u5', senderName: '김교사',
    createdAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() + 3600e3),
    status: 'active', endedAt: null, ...over,
  }));
}

test('shows status, timetable and notices for class 3', async () => {
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#status')?.textContent.includes('3교시 선택A'));
  const status = await page.textContent('#status');
  assert.ok(status.includes('끝나기까지 40분'), status);
  assert.equal((await page.textContent('#timetable .is-current')).trim(), '3선택A');
  await page.waitForFunction(() => document.querySelector('#notices')?.textContent.includes('내일 체육복 지참'));
  assert.ok(!(await page.textContent('#notices')).includes('4반 전용'));
  assert.equal(await page.textContent('#clock'), '10:50');
  assert.equal(await page.textContent('#date'), '12월 9일 (수)');
  await page.context().close();
});

test('remembers class and shows picker for unknown class', async () => {
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#class-name')?.textContent === '3반');
  await page.goto(`${server.url}/index.html?emulator=1`);
  await page.waitForFunction(() => document.querySelector('#class-name')?.textContent === '3반');
  await page.goto(tv('class=99'));
  await page.waitForSelector('#class-picker:not([hidden]) button[data-class-id="4"]');
  await page.click('#class-picker button[data-class-id="4"]');
  await page.waitForFunction(() => document.querySelector('#class-name')?.textContent === '4반');
  await page.context().close();
});

test('shows active call band and confirm wipes fields', async () => {
  await seedCall('c1');
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#calls')?.textContent.includes('12번'));
  assert.ok((await page.textContent('#calls')).includes('김교사 선생님'));
  await page.click('#calls button.confirm');
  await page.waitForFunction(() => document.querySelector('#calls')?.textContent.trim() === '');
  const data = await waitFor(async () => { const d = await getDoc('calls/c1'); return d?.status === 'confirmed' && d; });
  assert.equal(data.status, 'confirmed');
  assert.equal(data.target, '');
  assert.equal(data.message, '');
  await page.context().close();
});

test('hides overdue call', async () => {
  await seedCall('late', { target: '7번', expiresAt: Timestamp.fromDate(new Date(2026, 11, 9, 10, 0)) });
  await seedCall('live', { target: '12번' });
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#calls')?.textContent.includes('12번'));
  assert.ok(!(await page.textContent('#calls')).includes('7번'));
  await page.context().close();
});

test('timer opens and counts', async () => {
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.click('#timer');
  await page.waitForSelector('#timer.is-open');
  await page.click('#timer button[data-preset="60"]');
  await page.click('#timer-start');
  const shown = await page.textContent('#timer-display');
  assert.ok(['01:00', '00:59'].includes(shown), shown);
  await page.context().close();
});

test('TV recovers when backend is unreachable at load (no false "no classes")', async () => {
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.route('http://127.0.0.1:8080/**', (route) => route.abort());
  await page.goto(tv());
  await page.waitForSelector('#message:not([hidden])', { timeout: 20000 });
  assert.ok((await page.textContent('#message')).includes('연결'));
  assert.ok(!(await page.textContent('body')).includes('등록된 반이 없어요'));
  await page.unroute('http://127.0.0.1:8080/**');
  await page.waitForFunction(() => document.querySelector('#class-name')?.textContent === '3반', null, { timeout: 30000 });
  await page.context().close();
});

test('class picker opened from ⚙ can be closed without changing class', async () => {
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#class-name')?.textContent === '3반');
  await page.click('#change-class');
  await page.waitForSelector('#class-picker:not([hidden]) button.close');
  await page.click('#class-picker button.close');
  await page.waitForSelector('#class-picker', { state: 'hidden' });
  assert.equal(await page.textContent('#class-name'), '3반');
  await page.context().close();
});
