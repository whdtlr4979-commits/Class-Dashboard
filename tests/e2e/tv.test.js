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
    await setDoc(doc(db, 'events/e1'), { scope: 'all', title: '기말고사', start: '2026-12-15', end: '2026-12-18', createdBy: 'admin@s.kr', createdAt: Timestamp.now() });
    await setDoc(doc(db, 'events/e2'), { scope: '4', title: '4반만', start: '2026-12-11', end: '2026-12-11', createdBy: 'admin@s.kr', createdAt: Timestamp.now() });
  });
});

// 칸 안에서 반쯤 잘린 일정 띠 수. 다 보이거나 통째로 숨은 띠만 허용한다.
function halfClippedChips(page) {
  return page.evaluate(() => [...document.querySelectorAll('#calendar .cal-ev, #calendar .cal-more')].filter((el) => {
    const c = el.closest('.cal-day').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const inside = r.left >= c.left - 0.5 && r.right <= c.right + 0.5 && r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5;
    const outside = r.left >= c.right - 0.5 || r.top >= c.bottom - 0.5;
    return !inside && !outside;
  }).map((el) => el.textContent));
}

// 보이는 띠 수 + "+N"이 그날 일정 수와 맞지 않는 날(숨은 일정이 표시 없이 사라진 날).
function unaccountedDays(page) {
  return page.evaluate(() => [...document.querySelectorAll('#calendar .cal-day[data-count]')].filter((day) => {
    const c = day.getBoundingClientRect();
    const shown = [...day.querySelectorAll('.cal-ev')].filter((el) => el.getBoundingClientRect().left < c.right).length;
    const more = day.querySelector('.cal-more:not([hidden])');
    return shown + (more ? Number(more.textContent.slice(1)) : 0) !== Number(day.dataset.count);
  }).map((day) => day.querySelector('.cal-num').textContent));
}

// 그달 day일 칸에서 통째로 보이는 일정 띠 수.
function visibleChips(page, day) {
  return page.evaluate((d) => {
    const cell = [...document.querySelectorAll('#calendar .cal-day:not(.is-out)')].find((c) => c.querySelector('.cal-num').textContent === String(d));
    const c = cell.getBoundingClientRect();
    return [...cell.querySelectorAll('.cal-ev')].filter((el) => { const r = el.getBoundingClientRect(); return r.left < c.right && r.bottom <= c.bottom + 0.5; }).length;
  }, day);
}

// 칸 밖으로 잘린 날짜 숫자·"+N" (달력이 아주 낮아져도 날짜는 다 보여야 한다).
function clippedDayLabels(page) {
  return page.evaluate(() => [...document.querySelectorAll('#calendar .cal-num, #calendar .cal-more:not([hidden])')].filter((el) => {
    const c = el.closest('.cal-day').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5;
  }).map((el) => el.textContent));
}

function seedEvent(id, title, start, end = start) {
  return seed((db) => setDoc(doc(db, `events/${id}`), { scope: 'all', title, start, end, createdBy: 'admin@s.kr', createdAt: Timestamp.now() }));
}

function seedFiveOn(day) {
  return seed(async (db) => {
    for (let i = 1; i <= 5; i++) await setDoc(doc(db, `events/f${i}`), { scope: 'all', title: `행사 ${i}`, start: day, end: day, createdBy: 'admin@s.kr', createdAt: Timestamp.now() });
  });
}

const tv = (qs = 'class=3') => `${server.url}/index.html?${qs}&emulator=1`;

function seedCall(id, over = {}) {
  return seed((db) => setDoc(doc(db, `calls/${id}`), {
    classId: '3', target: '12번', message: '교무실로', senderUid: 'u5', senderName: '김교사',
    createdAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() + 3600e3),
    status: 'active', endedAt: null, ...over,
  }));
}

test('shows board and notices for class 3', async () => {
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#board .is-current')?.textContent.includes('3교시'));
  const current = await page.textContent('#board .is-current');
  for (const t of ['3교시', '선택A', '40분 남음']) assert.ok(current.includes(t), current);
  assert.equal(await page.locator('#board .is-done').count(), 2);
  assert.ok((await page.textContent('#board .is-next')).includes('국어'));
  assert.equal(await page.locator('#phase').count(), 1);
  assert.equal(await page.locator('#phase').isHidden(), true);
  await page.waitForFunction(() => document.querySelector('#notices')?.textContent.includes('내일 체육복 지참'));
  assert.ok(!(await page.textContent('#notices')).includes('4반 전용'));
  assert.equal(await page.textContent('#clock'), '10:50');
  assert.equal(await page.textContent('#date'), '12월 9일 (수)');
  await page.context().close();
});

test('board shows phase label in break', async () => {
  const page = await newPage(browser, { fixedTime: new Date(2026, 11, 9, 9, 35) });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#phase')?.textContent === '쉬는 시간');
  assert.equal(await page.locator('#phase').isVisible(), true);
  assert.ok((await page.textContent('#board .is-next')).includes('5분 후 시작'));
  await page.context().close();
});

test('newest of five calls stays fully visible', async () => {
  for (let i = 1; i <= 5; i++) await seedCall(`m${i}`, { target: `${i}번`, createdAt: Timestamp.fromMillis(Date.now() - (10 - i) * 1000) });
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelectorAll('#calls .call').length === 5);
  const box = await page.locator('#calls .call >> nth=4').locator('.confirm').boundingBox();
  const clip = await page.evaluate(() => { const c = document.querySelector('#calls'); return c.scrollHeight - c.clientHeight; });
  assert.ok(box && box.y + box.height <= 1080, JSON.stringify(box));
  assert.equal(clip, 0);
  await page.context().close();
});

test('break countdown is not clipped on an 8-period day', async () => {
  const eight = [...PERIODS, { no: 7, start: '15:30', end: '16:20' }, { no: 8, start: '16:30', end: '17:20' }];
  const row = [...ROW, '창체', '자습'];
  await seed(async (db) => {
    await setDoc(doc(db, 'settings/school'), { periods: eight });
    await setDoc(doc(db, 'classes/3'), { name: '3반', order: 3, timetable: { wed: row } });
  });
  const page = await newPage(browser, { fixedTime: new Date(2026, 11, 9, 12, 40) });
  await page.route('**/*.woff2', (r) => r.abort()); // 글꼴을 못 받은 경우(대체 글꼴이 더 넓다)
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#board .is-next .card-left')?.textContent === '50분 후 시작');
  const over = await page.evaluate(() => {
    const el = document.querySelector('#board .is-next .card-left');
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return Math.max(text.right - box.right, text.bottom - el.closest('.card').getBoundingClientRect().bottom);
  });
  assert.ok(over <= 0.5, `overflow ${over}px`);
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

test('calendar shows today and events', async () => {
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#calendar')?.textContent.includes('기말고사'));
  assert.equal((await page.textContent('#calendar .is-today .cal-num')).trim(), '9');
  assert.ok(!(await page.textContent('#calendar')).includes('4반만'));
  const next = await page.textContent('#calendar .cal-next');
  assert.ok(next.includes('D-6') && next.includes('기말고사'), next);
  await page.context().close();
});

test('layout: calendar and notices above board, no timer', async () => {
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForSelector('#board .is-current');
  assert.equal(await page.locator('#timer').count(), 0);
  const [cal, notices, board] = await Promise.all(['#calendar', '#notices', '#board'].map((s) => page.locator(s).boundingBox()));
  assert.ok(cal.y < board.y && notices.y < board.y, JSON.stringify({ cal, notices, board }));
  assert.ok(cal.x < notices.x);
  await page.context().close();
});

test('six-week month fits (Review Focus 1)', async () => {
  await seed(async (db) => {
    for (const [id, title] of [['m1', '체육대회'], ['m2', '학생회 선거']]) {
      await setDoc(doc(db, `events/${id}`), { scope: 'all', title, start: '2026-05-20', end: '2026-05-20', createdBy: 'admin@s.kr', createdAt: Timestamp.now() });
    }
  });
  const page = await newPage(browser, { fixedTime: new Date(2026, 4, 13, 10, 50) });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#calendar .cal-ev') && document.querySelector('#board .is-current'));
  assert.equal(await page.locator('#calendar .cal-day').count(), 42);
  const gap = await page.evaluate(() => {
    const grid = document.querySelector('#calendar .cal-grid').getBoundingClientRect();
    const panel = document.querySelector('#calendar').closest('.panel').getBoundingClientRect();
    const board = document.querySelector('#board').getBoundingClientRect();
    return { gridInPanel: panel.bottom - grid.bottom, panelAboveBoard: board.top - panel.bottom };
  });
  assert.ok(gap.gridInPanel >= 0 && gap.panelAboveBoard >= 0, JSON.stringify(gap));
  assert.deepEqual(await clippedDayLabels(page), []);
  assert.deepEqual(await halfClippedChips(page), []);
  assert.deepEqual(await unaccountedDays(page), []);
  const box = await page.locator('#board .is-current').boundingBox();
  assert.ok(box.y + box.height <= 1080, JSON.stringify(box));
  await page.context().close();
});

test('a crowded day shows +N fully (Review Focus 2)', async () => {
  await seedFiveOn('2026-12-22');
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#calendar .cal-more')?.textContent === '+3');
  await page.waitForSelector('#board .is-current');
  const inCell = await page.evaluate(() => {
    const m = document.querySelector('#calendar .cal-more');
    const c = m.closest('.cal-day').getBoundingClientRect();
    const r = m.getBoundingClientRect();
    return r.top >= c.top && r.bottom <= c.bottom && r.left >= c.left && r.right <= c.right;
  });
  assert.equal(inCell, true);
  assert.deepEqual(await halfClippedChips(page), []);
  assert.deepEqual(await unaccountedDays(page), []);
  await page.context().close();
});

test('three calls keep board on screen (Review Focus 5)', async () => {
  await seedFiveOn('2026-12-22');
  for (let i = 1; i <= 3; i++) await seedCall(`t${i}`, { target: `${i}번`, createdAt: Timestamp.fromMillis(Date.now() - (10 - i) * 1000) });
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelectorAll('#calls .call').length === 3);
  await page.waitForFunction(() => document.querySelector('#calendar .cal-more') && document.querySelector('#board .is-current'));
  const last = await page.locator('#calls .call >> nth=2').locator('.confirm').boundingBox();
  assert.ok(last.y + last.height <= 1080, JSON.stringify(last));
  const cur = await page.locator('#board .is-current').boundingBox();
  assert.ok(cur && cur.height > 0 && cur.y + cur.height <= last.y, JSON.stringify({ cur, last }));
  assert.deepEqual(await halfClippedChips(page), []);
  assert.deepEqual(await unaccountedDays(page), []);
  await page.context().close();
});

test('day numbers stay whole with five calls in a six-week month', async () => {
  const time = new Date(2026, 4, 13, 10, 50);
  await seedFiveOn('2026-05-20');
  for (let i = 1; i <= 5; i++) {
    await seedCall(`q${i}`, { target: `${i}번`, createdAt: Timestamp.fromMillis(time.getTime() - (10 - i) * 1000), expiresAt: Timestamp.fromMillis(time.getTime() + 3600e3) });
  }
  const page = await newPage(browser, { fixedTime: time });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelectorAll('#calls .call').length === 5 && document.querySelector('#calendar .cal-ev') && document.querySelector('#board .is-current'));
  assert.deepEqual(await clippedDayLabels(page), []);
  assert.deepEqual(await unaccountedDays(page), []);
  const last = await page.locator('#calls .call >> nth=4').locator('.confirm').boundingBox();
  assert.ok(last.y + last.height <= 1080, JSON.stringify(last));
  await page.context().close();
});

test('past events this month stay on the calendar (Review Focus 3)', async () => {
  await seedEvent('p1', '체험학습', '2026-12-01', '2026-12-02');
  const page = await newPage(browser, { fixedTime: WED_1050 });
  await page.goto(tv());
  await page.waitForFunction(() => document.querySelector('#calendar')?.textContent.includes('기말고사'));
  assert.ok((await page.textContent('#calendar')).includes('체험학습'));
  assert.ok((await page.textContent('#calendar .cal-next')).includes('기말고사'));
  await page.context().close();
});

test('event titles stay readable in tight layouts (Review Focus 1, 5)', async () => {
  const at = async (time, calls, day) => {
    for (let i = 1; i <= calls; i++) {
      await seedCall(`r${i}`, { target: `${i}번`, createdAt: Timestamp.fromMillis(time.getTime() - (10 - i) * 1000), expiresAt: Timestamp.fromMillis(time.getTime() + 3600e3) });
    }
    const page = await newPage(browser, { fixedTime: time });
    await page.goto(tv());
    await page.waitForFunction((n) => document.querySelectorAll('#calls .call').length === n && document.querySelector('#calendar .cal-ev') && document.querySelector('#board li'), calls);
    const shown = await visibleChips(page, day);
    const size = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#calendar .cal-ev')).fontSize));
    await page.context().close();
    return { shown, size };
  };
  await seedEvent('m1', '체육대회', '2026-05-20');
  await seedEvent('m2', '학생회 선거', '2026-05-20');
  const mayClass = await at(new Date(2026, 4, 13, 10, 50), 0, 20);
  assert.equal(mayClass.shown, 2, '6-week month in class: both events');
  assert.ok(mayClass.size >= 21, `chip text ${mayClass.size}px`);
  assert.ok((await at(new Date(2026, 4, 13, 9, 35), 1, 20)).shown >= 1, '6-week month, break, 1 call');
  assert.ok((await at(new Date(2026, 11, 9, 9, 35), 2, 15)).shown >= 1, '5-week month, break, 2 calls');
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
