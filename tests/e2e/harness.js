// E2E 테스트 도구: 정적 서버, 브라우저 페이지, 에뮬레이터 데이터 준비.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, extname, normalize, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc as fsGetDoc } from 'firebase/firestore';

const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const FIREBASE_DIR = join(ROOT, 'node_modules/firebase');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };

export function startServer() {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    try {
      const body = await readFile(join(ROOT, path.endsWith('/') ? `${path}index.html` : path));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ url: `http://localhost:${server.address().port}`, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

export async function newPage(browser, { fixedTime } = {}) {
  const context = await browser.newContext({ timezoneId: 'Asia/Seoul', viewport: { width: 1920, height: 1080 } });
  await context.route('https://www.gstatic.com/firebasejs/**', async (route) => {
    const file = basename(new URL(route.request().url()).pathname);
    route.fulfill({ status: 200, contentType: 'text/javascript', body: await readFile(join(FIREBASE_DIR, file)) });
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => console.error('[pageerror]', err.message));
  if (fixedTime) await page.clock.setFixedTime(fixedTime);
  return page;
}

let envPromise;
function env() {
  envPromise ??= initializeTestEnvironment({ projectId: 'demo-class-dashboard', firestore: {} });
  return envPromise;
}

export async function seed(fn) {
  const e = await env();
  await e.withSecurityRulesDisabled((ctx) => fn(ctx.firestore()));
}

export async function clear() {
  await (await env()).clearFirestore();
}

export async function getDoc(path) {
  let data = null;
  await seed(async (db) => {
    const snap = await fsGetDoc(doc(db, path));
    data = snap.exists() ? snap.data() : null;
  });
  return data;
}

export async function cleanup() {
  if (envPromise) await (await envPromise).cleanup();
}

// 공통 시드 데이터
export const PERIODS = [
  { no: 1, start: '08:40', end: '09:30' },
  { no: 2, start: '09:40', end: '10:30' },
  { no: 3, start: '10:40', end: '11:30' },
  { no: 4, start: '11:40', end: '12:30' },
  { no: 5, start: '13:30', end: '14:20' },
  { no: 6, start: '14:30', end: '15:20' },
];
export const ROW = ['국어', '선택B', '선택A', '국어', '영어', '과학'];
export const WED_1050 = new Date(2026, 11, 9, 10, 50, 30);

// 조건이 참이 될 때까지 기다린다(서버 반영이 로컬 화면보다 늦을 수 있음).
export async function waitFor(fn, { timeout = 5000, interval = 100 } = {}) {
  const until = Date.now() + timeout;
  let last;
  while (Date.now() < until) {
    last = await fn();
    if (last) return last;
    await new Promise((r) => setTimeout(r, interval));
  }
  throw new Error(`waitFor timed out (last: ${JSON.stringify(last)})`);
}
