import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { doc, setDoc } from 'firebase/firestore';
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
    await setDoc(doc(db, 'teachers/admin@s.kr'), { name: '관리자', role: 'admin', homeroom: null });
    await setDoc(doc(db, 'teachers/t3@s.kr'), { name: '삼반담임', role: 'teacher', homeroom: '3' });
  });
});

async function teacherPage(email, tab) {
  const page = await newPage(browser);
  await page.goto(`${server.url}/teacher.html?emulator=1`);
  await page.waitForFunction(() => typeof window.__testSignIn === 'function');
  await page.evaluate((e) => window.__testSignIn(e), email);
  await page.waitForSelector('[data-tab="calls"]');
  if (tab) await page.click(`[data-tab="${tab}"]`);
  return page;
}

async function tvPage() {
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(`${server.url}/index.html?class=3&emulator=1`);
  await page.waitForFunction(() => document.querySelector('#class-name')?.textContent === '3반');
  return page;
}

test('homeroom edits timetable; TV reflects it', async () => {
  const tv = await tvPage();
  const page = await teacherPage('t3@s.kr', 'homeroom');
  const cell = '#tt-grid input[data-day="wed"][data-index="2"]';
  await page.waitForSelector(cell);
  assert.equal(await page.inputValue(cell), '선택A');
  await page.fill(cell, '수학');
  await page.click('#tt-save');
  await page.waitForSelector('#tt-saved:not([hidden])');
  await tv.waitForFunction(() => document.querySelector('#board .is-current')?.textContent.includes('수학'), null, { timeout: 3000 });
  await tv.context().close();
  await page.context().close();
});

test('homeroom adds and deletes notice; TV shows it', async () => {
  const tv = await tvPage();
  const page = await teacherPage('t3@s.kr', 'homeroom');
  await page.waitForSelector('#notice-text');
  await page.fill('#notice-text', '반장 선거 금요일');
  await page.click('#notice-add');
  await tv.waitForFunction(() => document.querySelector('#notices')?.textContent.includes('반장 선거 금요일'));
  await page.waitForSelector('#notice-list li[data-notice-id] button.delete');
  await page.click('#notice-list li[data-notice-id] button.delete');
  await tv.waitForFunction(() => !document.querySelector('#notices')?.textContent.includes('반장 선거 금요일'));
  await tv.context().close();
  await page.context().close();
});

test('homeroom notice validation error', async () => {
  const page = await teacherPage('t3@s.kr', 'homeroom');
  await page.waitForSelector('#notice-text');
  await page.click('#notice-add');
  await page.waitForSelector('#notice-error:not([hidden])');
  await page.context().close();
});

test('admin rejects overlapping periods', async () => {
  const page = await teacherPage('admin@s.kr', 'admin');
  const start2 = '#periods-rows tr:nth-child(2) input.start';
  await page.waitForSelector(start2);
  await page.fill(start2, '09:20');
  await page.click('#periods-save');
  await page.waitForSelector('#periods-error:not([hidden])');
  assert.ok((await page.textContent('#periods-error')).includes('겹'));
  assert.equal((await getDoc('settings/school')).periods[1].start, '09:40');
  await page.context().close();
});

test('admin saves valid periods with an added row', async () => {
  const page = await teacherPage('admin@s.kr', 'admin');
  await page.waitForSelector('#periods-rows tr:nth-child(6)');
  await page.click('#period-add');
  await page.fill('#periods-rows tr:nth-child(7) input.start', '15:30');
  await page.fill('#periods-rows tr:nth-child(7) input.end', '16:20');
  await page.click('#periods-save');
  const s = await waitFor(async () => { const d = await getDoc('settings/school'); return d.periods.length === 7 && d; });
  assert.deepEqual(s.periods[6], { no: 7, start: '15:30', end: '16:20' });
  await page.context().close();
});

test('admin adds teacher with messy email; that teacher can sign in', async () => {
  const page = await teacherPage('admin@s.kr', 'admin');
  await page.waitForSelector('#teacher-email');
  await page.fill('#teacher-email', '  New@S.KR ');
  await page.fill('#teacher-name', '새교사');
  await page.selectOption('#teacher-role', 'teacher');
  await page.selectOption('#teacher-homeroom', '4');
  await page.click('#teacher-add');
  const t = await waitFor(() => getDoc('teachers/new@s.kr'));
  assert.deepEqual(t, { name: '새교사', role: 'teacher', homeroom: '4' });
  const other = await teacherPage('new@s.kr');
  await other.waitForSelector('[data-tab="homeroom"]');
  await other.context().close();
  await page.context().close();
});

test('admin adds class', async () => {
  const page = await teacherPage('admin@s.kr', 'admin');
  await page.waitForSelector('#class-id');
  await page.fill('#class-id', '5');
  await page.fill('#class-name-input', '5반');
  await page.click('#class-add');
  const c = await waitFor(() => getDoc('classes/5'));
  assert.equal(c.name, '5반');
  assert.equal(c.order, 5);
  await page.context().close();
});

test('admin posts 전체 notice; TV shows 전체 badge', async () => {
  const tv = await tvPage();
  const page = await teacherPage('admin@s.kr', 'admin');
  await page.waitForSelector('#notice-text');
  await page.fill('#notice-text', '학년 전체 조회 9시');
  await page.click('#notice-add');
  await tv.waitForFunction(() => document.querySelector('#notices')?.textContent.includes('전체학년 전체 조회 9시'));
  await tv.context().close();
  await page.context().close();
});

test('t3 does not see 관리 tab', async () => {
  const page = await teacherPage('t3@s.kr');
  await page.waitForSelector('[data-tab="homeroom"]');
  assert.equal(await page.$('[data-tab="admin"]'), null);
  await page.context().close();
});

test('homeroom cannot save timetable before periods are loaded (no wipe)', async () => {
  await seed((db) => setDoc(doc(db, 'settings/school'), { periods: [] }));
  const page = await teacherPage('t3@s.kr', 'homeroom');
  await page.waitForFunction(() => document.querySelector('#tt-grid')?.textContent.includes('교시 시각을 먼저'));
  assert.equal(await page.isDisabled('#tt-save'), true);
  assert.deepEqual((await getDoc('classes/3')).timetable.wed, ROW);
  await page.context().close();
});
