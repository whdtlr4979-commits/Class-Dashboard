# 학급 대시보드 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 10개 학급 교실 TV용 대시보드(시간표·공지·호출·타이머)와, 교무실에서 호출·공지·시간표를 관리하는 교사 화면을 만든다.

**Architecture:** 빌드 단계 없는 정적 웹페이지 두 개(`index.html` TV, `teacher.html` 교사)를 GitHub Pages로 배포하고, 데이터는 Firestore에 둔다. 서버 코드는 없으며 권한은 모두 `firestore.rules`로 강제한다. 시간 계산·입력 검증·HTML 생성은 Firebase에 의존하지 않는 순수 모듈(`js/lib`, `js/tv/render.js`, `js/tv/timer.js`)로 분리해 Node에서 단위 테스트한다.

**Tech Stack:** 순수 HTML/CSS/JS(ES modules), Firebase JS SDK 13.4.0(gstatic CDN, import map), Firestore, Firebase Auth(Google), Node 22 `node:test`, firebase-tools 15.x 에뮬레이터, `@firebase/rules-unit-testing` 6.x, Playwright(사전 설치본).

**Spec:** `docs/superpowers/specs/2026-12-09-class-dashboard-design.md`

## Global Constraints

- 학생 명단은 어디에도 저장하지 않는다. 저장소에 학생 정보를 넣지 않는다(공개 저장소).
- 무료(Spark) 요금제 전용: Cloud Functions 사용 금지. 모든 권한은 `firestore.rules`로 강제한다.
- TV 화면은 로그인하지 않는다. `settings`, `classes`, `notices`, `calls`는 누구나 읽을 수 있다는 전제로 둔다.
- 호출이 끝나면(confirmed/cancelled/expired) 같은 쓰기에서 `target`, `message`를 `''`로 비운다.
- 시간대는 Asia/Seoul이고 각 PC의 로컬 시계를 쓴다. 테스트는 `TZ=Asia/Seoul`로 실행한다.
- Firebase SDK URL은 `https://www.gstatic.com/firebasejs/13.4.0/firebase-{app,firestore,auth}.js`이고, HTML의 import map에서 `firebase/app`, `firebase/firestore`, `firebase/auth`로 연결한다.
- 소리 없음: 호출 알림음은 없다. 타이머 소리는 스위치로만 켜며 기본은 꺼짐이다.
- 화면 문구는 한국어로 쓴다. 이 계획에 적힌 문구는 그대로 쓴다.
- 입력 길이: 호출 학생 칸 1–20자, 호출 메시지 1–100자, 공지 1–200자, 교사 이름 1–20자.
- 점심시간 판정: 교시 사이 간격이 30분 이상이면 점심시간이다(`LUNCH_MIN_GAP = 30`).
- 에뮬레이터 프로젝트 ID는 `demo-class-dashboard`이다.

## Review Focus

1. **TV PC 시계가 서버보다 빠를 때** 자동 종료 쓰기가 규칙에서 거부될 수 있다. 이때도 TV는 `expiresAt`이 지난 호출을 로컬에서 숨기고, 거부된 쓰기는 조용히 무시한 뒤 다음 틱에 다시 시도해야 한다. 오류가 반복 표시되면 안 된다. → Task 2 `visibleCalls` 테스트, Task 6 에러 무시.
2. **긴 글이나 HTML이 섞인 공지·호출**은 이스케이프되어 글자로 보이고, 레이아웃을 깨지 않아야 한다(줄임 처리). → Task 4 이스케이프 테스트.
3. **관리자가 교시를 순서 없이, 겹치게, 또는 시작≥종료로 입력**하면 저장이 거부되고 이유가 표시되어야 한다. → Task 1 `validatePeriods` 테스트.
4. **교사 이메일을 대문자나 공백을 섞어 입력**해도 그 교사가 로그인할 수 있어야 한다(문서 ID는 소문자·trim). → Task 2 `normalizeEmail` 테스트.
5. **담임이 시간표를 6교시까지 저장한 뒤 관리자가 7교시를 추가**한 경우처럼 시간표 행이 교시 수보다 짧으면, 없는 칸은 빈 칸으로 보고 오류가 나면 안 된다. → Task 1 `getDayStatus` 테스트.

---

## 파일 구조

```
index.html                 TV 페이지
teacher.html               교사 페이지
.nojekyll
css/tv.css
css/teacher.css
js/config.js               firebaseConfig (설치 시 사용자가 채움)
js/firebase.js             앱/DB/Auth 초기화, 에뮬레이터 연결
js/lib/time.js             교시·상태·만료 계산 (순수)
js/lib/calls.js            호출 검증·표시·종료 필드 (순수)
js/lib/notices.js          공지 검증·필터·페이지 (순수)
js/lib/teachers.js         교사 입력 검증 (순수)
js/lib/escape.js           escapeHtml (순수)
js/tv/render.js            TV HTML 문자열 생성 (순수)
js/tv/timer.js             타이머 모델 (순수)
js/tv/timer-view.js        타이머 DOM
js/tv/main.js              TV 연결·구독·루프
js/teacher/main.js         로그인·역할·탭
js/teacher/calls-tab.js    호출 탭
js/teacher/homeroom-tab.js 우리 반 탭
js/teacher/admin-tab.js    관리 탭
firestore.rules
firestore.indexes.json
firebase.json
package.json
tests/unit/*.test.js
tests/rules/firestore.rules.test.js
tests/e2e/harness.js
tests/e2e/*.test.js
docs/SETUP.md
README.md
```

## 데이터 모델 (모든 태스크 공통)

```
settings/school   { periods: [{ no: 1, start: "08:40", end: "09:30" }, ...] }
classes/{classId} { name: "3반", order: 3, timetable: { mon: [..], tue: [..], wed: [..], thu: [..], fri: [..] } }
notices/{id}      { scope: "all" | classId, text, until: "YYYY-MM-DD" | null, createdBy: email, createdAt: Timestamp }
calls/{id}        { classId, target, message, senderUid, senderName, createdAt: Timestamp,
                    expiresAt: Timestamp, status: "active"|"confirmed"|"cancelled"|"expired", endedAt: Timestamp|null }
teachers/{email}  { name, role: "admin"|"teacher", homeroom: classId | null }
```

`timetable[day][i]`는 `periods[i]`의 과목이다. 행이 짧거나 칸이 비어 있으면(`''`나 공백만 있으면) 수업이 없는 것으로 본다.

---

### Task 1: 프로젝트 뼈대 + 시간 계산 모듈

**Files:**
- Create: `package.json`, `.gitignore`, `.nojekyll`, `js/lib/time.js`
- Test: `tests/unit/time.test.js`

**Interfaces:**
- Produces (`js/lib/time.js`):
  - `DAY_KEYS: ['mon','tue','wed','thu','fri']`
  - `LUNCH_MIN_GAP = 30`
  - `parseHM(s: string): number` 자정부터 센 분
  - `dateKey(d: Date): string` `'YYYY-MM-DD'` 로컬 날짜
  - `dayKey(d: Date): 'sun'|'mon'|...|'sat'`
  - `endOfDay(d: Date): Date` 그날 23:59:59.000
  - `validatePeriods(periods): string | null` 오류 문구 또는 null
  - `todaySchedule(periods, row: string[]|undefined): Slot[]` 마지막으로 채워진 칸까지 자른 목록. `Slot = { no, subject, start, end }`이고 빈 칸의 subject는 `''`
  - `getDayStatus(now: Date, periods, row): Status`
    - `{ kind: 'noSchedule' }` 주말, periods가 비었을 때, 또는 채워진 칸이 없을 때
    - `{ kind: 'before', next: Slot, minutesLeft }`
    - `{ kind: 'class', current: Slot, next: Slot|null, minutesLeft }`
    - `{ kind: 'break', lunch: boolean, next: Slot, minutesLeft }`
    - `{ kind: 'after' }`
  - `computeExpiry(now: Date, periods, row): Date`

- [ ] **Step 1: 뼈대 만들기**

`package.json`: `"type": "module"`, `"private": true`. devDependencies는 `firebase@13.4.0`, `firebase-tools@^15.38.1`, `@firebase/rules-unit-testing@^6.0.0`이다. 스크립트:

```json
"test": "TZ=Asia/Seoul node --test \"tests/unit/**/*.test.js\"",
"test:rules": "firebase emulators:exec --only firestore --project demo-class-dashboard \"node --test tests/rules/firestore.rules.test.js\"",
"test:e2e": "firebase emulators:exec --only firestore,auth --project demo-class-dashboard \"TZ=Asia/Seoul node --test --test-concurrency=1 \\\"tests/e2e/**/*.test.js\\\"\""
```

`.gitignore`에는 `node_modules/`, `*.log`, `.firebase/`를 넣는다. `.nojekyll`은 빈 파일이다. 그다음 `npm install`을 실행한다.

- [ ] **Step 2: 실패하는 테스트 작성** (`tests/unit/time.test.js`)

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHM, dateKey, dayKey, validatePeriods, todaySchedule, getDayStatus, computeExpiry } from '../../js/lib/time.js';

const P = [
  { no: 1, start: '08:40', end: '09:30' },
  { no: 2, start: '09:40', end: '10:30' },
  { no: 3, start: '10:40', end: '11:30' },
  { no: 4, start: '11:40', end: '12:30' },
  { no: 5, start: '13:30', end: '14:20' },
  { no: 6, start: '14:30', end: '15:20' },
];
const ROW = ['국어', '선택B', '선택A', '국어', '영어', '과학'];
const at = (h, m, s = 0) => new Date(2026, 11, 9, h, m, s); // 2026-12-09 수요일

test('parseHM / dateKey / dayKey', () => {
  assert.equal(parseHM('08:40'), 520);
  assert.equal(dateKey(at(9, 0)), '2026-12-09');
  assert.equal(dayKey(at(9, 0)), 'wed');
});

test('validatePeriods', () => {
  assert.equal(validatePeriods(P), null);
  assert.match(validatePeriods([{ no: 1, start: '09:00', end: '09:00' }]), /시작/);
  assert.match(validatePeriods([P[1], P[0]]), /순서/);
  assert.match(validatePeriods([{ no: 1, start: '08:40', end: '09:45' }, P[1]]), /겹/);
  assert.match(validatePeriods([{ no: 1, start: '8:4', end: '09:30' }]), /형식/);
});

test('todaySchedule trims after last filled cell and pads short rows', () => {
  assert.equal(todaySchedule(P, ['국어', '', '영어', '', '', '']).length, 3);
  assert.equal(todaySchedule(P, ['국어', '영어']).length, 2);   // 행이 짧음 (Review Focus 5)
  assert.deepEqual(todaySchedule(P, undefined), []);
});

test('getDayStatus', () => {
  assert.deepEqual(getDayStatus(at(8, 30), P, ROW), { kind: 'before', next: { no: 1, subject: '국어', start: '08:40', end: '09:30' }, minutesLeft: 10 });
  const cls = getDayStatus(at(10, 50, 30), P, ROW);
  assert.equal(cls.kind, 'class');
  assert.equal(cls.current.no, 3);
  assert.equal(cls.next.no, 4);
  assert.equal(cls.minutesLeft, 40);                         // 39.5분 → 올림
  assert.deepEqual(getDayStatus(at(9, 35), P, ROW), { kind: 'break', lunch: false, next: { no: 2, subject: '선택B', start: '09:40', end: '10:30' }, minutesLeft: 5 });
  assert.equal(getDayStatus(at(12, 45), P, ROW).lunch, true);
  assert.equal(getDayStatus(at(15, 20), P, ROW).kind, 'after');
  assert.equal(getDayStatus(at(11, 0), P, ['국어', '영어']).kind, 'after');   // 짧은 행
  assert.equal(getDayStatus(new Date(2026, 11, 12, 10, 0), P, ROW).kind, 'noSchedule'); // 토요일
  assert.equal(getDayStatus(at(10, 0), [], ROW).kind, 'noSchedule');
  assert.equal(getDayStatus(at(14, 40), P, ROW).next, null);  // 마지막 교시
});

test('computeExpiry', () => {
  assert.deepEqual(computeExpiry(at(10, 50), P, ROW), at(11, 40));   // 3교시 중 → 4교시 시작
  assert.deepEqual(computeExpiry(at(10, 35), P, ROW), at(11, 40));   // 3교시 앞 쉬는 시간 → 4교시 시작
  assert.deepEqual(computeExpiry(at(7, 50), P, ROW), at(9, 40));     // 첫 교시 전 → 2교시 시작
  assert.deepEqual(computeExpiry(at(14, 40), P, ROW), at(23, 59, 59)); // 마지막 교시 중
  assert.deepEqual(computeExpiry(at(16, 0), P, ROW), at(23, 59, 59));  // 수업 후
  assert.deepEqual(computeExpiry(new Date(2026, 11, 12, 10, 0), P, ROW), new Date(2026, 11, 12, 23, 59, 59)); // 주말
});
```

- [ ] **Step 3: 실패 확인**

Run: `npm test`
Expected: FAIL (`Cannot find module .../js/lib/time.js`)

- [ ] **Step 4: `js/lib/time.js` 구현**

`computeExpiry`: `todaySchedule` 기준으로 `end > now`인 첫 슬롯의 인덱스를 `i`라 한다. `schedule[i+1]`이 있으면 그 시작 시각을 돌려주고, 없으면 `endOfDay(now)`를 돌려준다. `minutesLeft = Math.ceil((목표 시각 - now) / 60000)`이다. `validatePeriods`는 형식 → 시작<종료 → 순서 → 겹침 순으로 검사하며, 오류 문구는 각각 "시각 형식은 HH:MM 이어야 해요", "시작 시각이 종료 시각보다 빨라야 해요", "교시는 시간 순서대로 입력해 주세요", "교시 시간이 서로 겹쳐요"를 쓴다(테스트의 정규식과 맞아야 함).

- [ ] **Step 5: 통과 확인**

Run: `npm test`
Expected: 모든 테스트 PASS

- [ ] **Step 6: Commit** — `feat: project scaffold and timetable time logic`

---

### Task 2: 호출·공지·교사 입력 모듈

**Files:**
- Create: `js/lib/calls.js`, `js/lib/notices.js`, `js/lib/teachers.js`, `js/lib/escape.js`
- Test: `tests/unit/calls.test.js`, `tests/unit/notices.test.js`, `tests/unit/teachers.test.js`

**Interfaces:**
- Produces:
  - `escapeHtml(s: unknown): string` (`& < > " '` 치환, null/undefined는 `''`)
  - `toDate(v): Date|null` (`v?.toDate ? v.toDate() : v ?? null`) — `calls.js`에서 export
  - `validateCallInput({classId, target, message}) → { ok: true, value } | { ok: false, error }` (trim 후 검사)
  - `endFields(status, endedAt) → { status, target: '', message: '', endedAt }`
  - `callFromDoc(id, data) → { id, ...data, createdAt: Date, expiresAt: Date, endedAt: Date|null }`
  - `isOverdue(call, now: Date): boolean` (`status === 'active' && expiresAt <= now`)
  - `visibleCalls(calls, now) → calls` (active이면서 overdue가 아닌 것, createdAt 오름차순)
  - `validateNoticeInput({text, until}) → { ok, value: { text, until: string|null } } | { ok: false, error }`
  - `noticeFromDoc(id, data) → { id, ...data, createdAt: Date }`
  - `visibleNotices(notices, classId, todayKey) → notices` (scope가 `'all'`이거나 classId이고, until이 null이거나 `>= todayKey`인 것, createdAt 내림차순)
  - `pageNotices(notices, page, size = 5) → { items, pageCount }` (page는 pageCount로 나눈 나머지를 쓴다, 공지가 없으면 pageCount = 1)
  - `normalizeEmail(s): string` (trim + toLowerCase)
  - `validateTeacherInput({email, name, role, homeroom}) → { ok, value } | { ok: false, error }` (email은 normalize 후 `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` 검사, role은 `'admin'|'teacher'`, homeroom은 `''`이면 null)

- [ ] **Step 1: 실패하는 테스트 작성**

`calls.test.js`:
```js
test('validateCallInput trims and bounds', () => {
  assert.deepEqual(validateCallInput({ classId: '3', target: ' 12번 ', message: ' 교무실로 ' }),
    { ok: true, value: { classId: '3', target: '12번', message: '교무실로' } });
  assert.equal(validateCallInput({ classId: '', target: '12', message: 'x' }).ok, false);
  assert.equal(validateCallInput({ classId: '3', target: '  ', message: 'x' }).ok, false);
  assert.equal(validateCallInput({ classId: '3', target: 'a'.repeat(21), message: 'x' }).ok, false);
  assert.equal(validateCallInput({ classId: '3', target: '1', message: 'a'.repeat(101) }).ok, false);
});
test('endFields wipes personal fields', () => {
  assert.deepEqual(endFields('confirmed', 'TS'), { status: 'confirmed', target: '', message: '', endedAt: 'TS' });
});
test('visibleCalls hides overdue even if still active in DB (Review Focus 1)', () => {
  const now = new Date(2026, 11, 9, 11, 0);
  const mk = (id, status, created, expires) => ({ id, status, createdAt: new Date(2026, 11, 9, ...created), expiresAt: new Date(2026, 11, 9, ...expires) });
  const calls = [mk('b', 'active', [10, 50], [11, 40]), mk('a', 'active', [10, 40], [11, 40]),
                 mk('old', 'active', [9, 0], [10, 59]), mk('done', 'confirmed', [10, 0], [11, 40])];
  assert.deepEqual(visibleCalls(calls, now).map(c => c.id), ['a', 'b']);
  assert.equal(isOverdue(calls[2], now), true);
});
test('callFromDoc converts timestamps', () => {
  const ts = { toDate: () => new Date(0) };
  const c = callFromDoc('x', { createdAt: ts, expiresAt: ts, endedAt: null, status: 'active' });
  assert.equal(c.id, 'x'); assert.ok(c.createdAt instanceof Date); assert.equal(c.endedAt, null);
});
```
`notices.test.js`: `validateNoticeInput`는 빈 글, 201자, `until: '2026/12/12'`일 때 `ok:false`, `until: ''`일 때 `until: null`이 되는지 확인한다. `visibleNotices`는 다음을 확인한다: 다른 반 공지 제외, `'all'` 포함, until `'2026-12-08'` 제외, `'2026-12-09'` 포함(당일 포함), 정렬은 createdAt 내림차순. `pageNotices`는 12개를 size 5로 나누면 pageCount 3, page 3은 page 0과 같은 항목, 빈 배열이면 `{ items: [], pageCount: 1 }`인지 확인한다.
`teachers.test.js`: `normalizeEmail('  Kim@School.KR ')`는 `'kim@school.kr'`이다(Review Focus 4). `validateTeacherInput`은 잘못된 이메일, 빈 이름, role `'student'`일 때 거부하는지, homeroom `''`가 null이 되는지 확인한다.
`escapeHtml`은 `notices.test.js`에서 `'<b>"&\''`를 `'&lt;b&gt;&quot;&amp;&#39;'`로 바꾸는지 확인한다.

- [ ] **Step 2: 실패 확인** — `npm test` → FAIL (모듈 없음)
- [ ] **Step 3: 네 모듈 구현** (Interfaces대로, 오류 문구는 한국어로)
- [ ] **Step 4: 통과 확인** — `npm test` → 모든 테스트 PASS
- [ ] **Step 5: Commit** — `feat: call, notice and teacher input logic`

---

### Task 3: Firestore 보안 규칙

**Files:**
- Create: `firestore.rules`, `firestore.indexes.json` (`{"indexes":[],"fieldOverrides":[]}`), `firebase.json`
- Test: `tests/rules/firestore.rules.test.js`

**Interfaces:**
- Produces: 규칙(Task 6–8이 이 규칙을 지키는 쓰기만 한다). `firebase.json`:
  ```json
  { "firestore": { "rules": "firestore.rules", "indexes": "firestore.indexes.json" },
    "emulators": { "firestore": { "port": 8080 }, "auth": { "port": 9099 }, "ui": { "enabled": false } } }
  ```

규칙 함수(이름 고정):
- `signedIn()`: `request.auth != null && request.auth.token.email_verified == true`
- `me()`: `get(/databases/$(database)/documents/teachers/$(request.auth.token.email)).data`
- `isTeacher()`: `signedIn() && exists(.../teachers/$(request.auth.token.email))`
- `isAdmin()`: `isTeacher() && me().role == 'admin'`
- `isHomeroomOf(c)`: `isTeacher() && me().homeroom == c`

허용 목록(이 외는 모두 거부):
- `settings/{doc}`: read는 모두, write는 `isAdmin()`
- `classes/{c}`: read는 모두. create/delete는 `isAdmin()`. update는 `isAdmin()`, 또는 `isHomeroomOf(c)`이면서 `affectedKeys().hasOnly(['timetable'])`이고 `timetable is map`
- `notices/{id}`: read는 모두. create는 `text`가 1–200자 문자열, `until`이 null이거나 `^\d{4}-\d{2}-\d{2}$`, `createdBy == request.auth.token.email`, `createdAt == request.time`이고, 다시 `scope == 'all'`이면 `isAdmin()`, 아니면 `isAdmin() || isHomeroomOf(scope)`. delete는 resource의 scope 기준으로 같은 권한 검사. update는 금지(지우고 다시 올림)
- `calls/{id}`: read는 모두
  - create: `isTeacher()`이고, 키가 정확히 `classId,target,message,senderUid,senderName,createdAt,expiresAt,status,endedAt`이고, `senderUid == request.auth.uid`, `senderName == me().name`, `status == 'active'`, `endedAt == null`, `createdAt == request.time`, `expiresAt > request.time && expiresAt < request.time + duration.value(1, 'd')`, target 1–20자, message 1–100자, `exists(classes/classId)`
  - update는 공통으로 `resource.data.status == 'active'`이고, `affectedKeys().hasOnly(['status','target','message','endedAt'])`이고, 새 값이 `target == '' && message == '' && endedAt == request.time`이어야 한다. 그 위에 다음 중 하나:
    - 취소: `status == 'cancelled' && request.auth.uid == resource.data.senderUid`
    - 확인(로그인 불필요): `status == 'confirmed'`
    - 자동 종료(로그인 불필요): `status == 'expired' && request.time > resource.data.expiresAt`
  - delete: `isTeacher() && (resource.data.status != 'active' || request.time > resource.data.expiresAt)`
- `teachers/{email}`: read는 `signedIn() && (request.auth.token.email == email || isAdmin())`, write는 `isAdmin()`

- [ ] **Step 1: 실패하는 규칙 테스트 작성**

`initializeTestEnvironment({ projectId: 'demo-class-dashboard', firestore: { rules: readFileSync('firestore.rules','utf8') } })`를 쓰고, `beforeEach`에서 `clearFirestore()` 후 `withSecurityRulesDisabled`로 다음을 넣는다: `teachers/admin@s.kr`(admin), `teachers/t3@s.kr`(teacher, homeroom '3'), `teachers/t5@s.kr`(teacher, homeroom null), `classes/3`, `classes/4`. 컨텍스트는 `authenticatedContext(uid, { email, email_verified: true })`와 `unauthenticatedContext()`를 쓴다. 테스트 이름과 기대 결과:

- `anyone can read settings, classes, notices, calls` → assertSucceeds
- `stranger (signed in, not registered) cannot create a call` → assertFails
- `teacher creates valid call` → assertSucceeds (`createdAt: serverTimestamp()`, `expiresAt: Timestamp.fromMillis(Date.now()+3600e3)`, `endedAt: null`)
- `call create rejected: wrong senderUid / wrong senderName / unknown class / target 21자 / expiresAt in past / expiresAt 2일 뒤 / extra field / status confirmed` → 각각 assertFails
- `unauthenticated can confirm active call with wiped fields` → assertSucceeds
- `unauthenticated confirm rejected if target not wiped` → assertFails
- `unauthenticated confirm rejected if call already cancelled` → assertFails
- `unauthenticated expire rejected before expiresAt` → assertFails; `succeeds after expiresAt` (`expiresAt`가 과거인 active 문서를 규칙 끄고 넣은 뒤) → assertSucceeds
- `only sender can cancel` (t5가 t3의 호출 취소 → fails, t3 → succeeds)
- `unauthenticated cannot change classId or delete call` → assertFails
- `teacher can delete ended call; cannot delete active unexpired call`
- `homeroom t3 can update classes/3 timetable; cannot update classes/4; cannot change classes/3 name`
- `t3 can create notice scope '3'; cannot create scope '4' or 'all'; admin can create 'all'`
- `notice create rejected: text 201자 / until '2026/12/12' / createdBy 다른 이메일`
- `only admin writes settings and teachers`
- `teacher reads own teachers doc; cannot read others; admin reads all`

- [ ] **Step 2: 실패 확인**

Run: `npm run test:rules`
Expected: 규칙 파일이 없거나 빈 규칙이라 테스트 다수 FAIL (첫 실행 때 Firestore 에뮬레이터 jar를 내려받음)

- [ ] **Step 3: `firestore.rules` 구현** (`rules_version = '2'`, 위 허용 목록대로)
- [ ] **Step 4: 통과 확인** — `npm run test:rules` → 모든 테스트 PASS
- [ ] **Step 5: Commit** — `feat: firestore security rules with emulator tests`

---

### Task 4: TV 화면 렌더러

**Files:**
- Create: `js/tv/render.js`
- Test: `tests/unit/render.test.js`

**Interfaces:**
- Consumes: Task 1의 `Status`, `Slot`; Task 2의 `escapeHtml`
- Produces (모두 HTML 문자열을 반환):
  - `renderDate(now: Date): string` → `'12월 9일 (수)'` (일월화수목금토)
  - `renderClock(now: Date): string` → `'14:32'`
  - `renderStatus(status): string` 출력 문구:
    - class → `지금 <strong>{no}교시 {subject}</strong>`, `끝나기까지 {m}분`, 다음 슬롯이 있으면 `다음: {no}교시 {subject}`
    - break → `쉬는 시간` 또는 `점심시간`, `{no}교시까지 {m}분`, `다음: {no}교시 {subject}`
    - before → `수업 시작 전`, `1교시까지 {m}분`(next.no 사용), `다음: ...`
    - after → `오늘 수업 끝`
    - noSchedule → `오늘은 수업이 없어요`
    - subject가 `''`이면 과목명 없이 `{no}교시`만 쓴다
  - `renderTimetableRow(schedule: Slot[], currentNo: number|null): string` 각 칸은 `<li class="slot[ is-current]"><span class="no">{no}</span>{subject}</li>`
  - `renderNotices(items): string` 각 항목은 `<li>`이고, scope `'all'`이면 `<span class="badge">전체</span>`를 앞에 붙인다. 비어 있으면 `<li class="empty">공지가 없어요</li>`
  - `renderCalls(calls, newIds: Set<string>): string` 각 호출은 `<div class="call[ is-new]" data-call-id="{id}">📣 <b>{target}</b> · {message} · {HH:MM} · {senderName} 선생님 <button class="confirm" data-call-id="{id}">확인</button></div>`. 비어 있으면 `''`

- [ ] **Step 1: 실패하는 테스트 작성**

각 문구를 `includes`로 검사한다(위 문구 그대로). 추가로 다음을 확인한다.
```js
test('renderers escape user text (Review Focus 2)', () => {
  const html = renderCalls([{ id: 'x', target: '<img src=x onerror=alert(1)>', message: '"&', senderName: '<b>', createdAt: new Date(2026,11,9,14,32) }], new Set(['x']));
  assert.ok(!html.includes('<img')); assert.ok(html.includes('&lt;img')); assert.ok(html.includes('is-new'));
  assert.ok(html.includes('14:32'));
  const n = renderNotices([{ id: '1', scope: 'all', text: '<script>' }]);
  assert.ok(n.includes('&lt;script&gt;')); assert.ok(n.includes('전체'));
});
test('timetable row marks current', () => {
  const h = renderTimetableRow([{ no: 1, subject: '국어', start: '08:40', end: '09:30' }, { no: 2, subject: '영어', start: '09:40', end: '10:30' }], 2);
  assert.equal((h.match(/is-current/g) || []).length, 1);
});
```
- [ ] **Step 2: 실패 확인** — `npm test` → FAIL
- [ ] **Step 3: `js/tv/render.js` 구현**
- [ ] **Step 4: 통과 확인** — `npm test` → PASS
- [ ] **Step 5: Commit** — `feat: TV screen renderers`

---

### Task 5: 타이머 모델

**Files:**
- Create: `js/tv/timer.js`
- Test: `tests/unit/timer.test.js`

**Interfaces:**
- Produces:
  - `class TimerModel`: `setDuration(sec: number)`(idle 상태로 초기화), `start(nowMs)`, `pause(nowMs)`, `reset()`(설정한 시간으로 되돌리고 idle), `update(nowMs): 'idle'|'running'|'paused'|'done'`, `remaining(nowMs): number`(정수 초, 올림, 0 아래로 내려가지 않음), 읽기 전용 `state`, `duration`
  - `formatMMSS(sec: number): string` → `'05:00'`, 60분 이상이면 `'75:00'`
  - `TIMER_PRESETS = [60, 180, 300, 600]`

- [ ] **Step 1: 실패하는 테스트 작성**
```js
test('timer runs, pauses, resumes and finishes', () => {
  const t = new TimerModel(); t.setDuration(300);
  assert.equal(t.state, 'idle'); assert.equal(t.remaining(0), 300);
  t.start(0); assert.equal(t.remaining(1500), 299);
  t.pause(100_000); assert.equal(t.state, 'paused'); assert.equal(t.remaining(999_999), 200);
  t.start(200_000); assert.equal(t.remaining(300_000), 100);
  assert.equal(t.update(400_000), 'done'); assert.equal(t.remaining(500_000), 0);
  t.reset(); assert.equal(t.state, 'idle'); assert.equal(t.remaining(0), 300);
});
test('formatMMSS', () => { assert.equal(formatMMSS(300), '05:00'); assert.equal(formatMMSS(59), '00:59'); assert.equal(formatMMSS(4500), '75:00'); });
test('start on done or zero duration does nothing', () => { const t = new TimerModel(); t.setDuration(0); t.start(0); assert.equal(t.state, 'idle'); });
```
- [ ] **Step 2: 실패 확인** — `npm test` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `npm test` → PASS
- [ ] **Step 5: Commit** — `feat: timer model`

---

### Task 6: TV 페이지 + E2E 테스트 기반

**Files:**
- Create: `index.html`, `css/tv.css`, `js/config.js`, `js/firebase.js`, `js/tv/main.js`, `js/tv/timer-view.js`, `tests/e2e/harness.js`
- Test: `tests/e2e/tv.test.js`

**Interfaces:**
- Consumes: Task 1, 2, 4, 5의 모든 export
- Produces:
  - `js/config.js`: `export const firebaseConfig = { apiKey: 'REPLACE_ME', authDomain: 'REPLACE_ME', projectId: 'REPLACE_ME', appId: 'REPLACE_ME' };`
  - `js/firebase.js`: `export const app, db, auth, isEmulator`. `isEmulator`는 `location.hostname`이 `localhost` 또는 `127.0.0.1`이면서 URL에 `emulator=1`이 있을 때 true. true이면 `initializeApp({ projectId: 'demo-class-dashboard', apiKey: 'demo-key', authDomain: 'localhost' })`로 초기화하고 `connectFirestoreEmulator(db, '127.0.0.1', 8080)`, `connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })`를 호출한다. 또 `window.__testSignIn = (email) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))`를 노출한다(에뮬레이터일 때만).
  - `tests/e2e/harness.js`: `startServer(): Promise<{ url, close }>`(저장소 루트를 서빙하는 node:http 정적 서버, 빈 포트), `newPage(browser, { fixedTime? })`(timezoneId `'Asia/Seoul'`, `https://www.gstatic.com/firebasejs/13.4.0/*` 요청을 `node_modules/firebase/<파일명>`으로 응답하는 route 설정, fixedTime이 있으면 `page.clock.setFixedTime`), `seed(fn)`(rules-unit-testing `withSecurityRulesDisabled`), `clear()`, `getDoc(path)`. Playwright는 `createRequire(import.meta.url)('playwright')`로 불러온다.
  - DOM id(Task 7–8 테스트가 사용): `#clock`, `#date`, `#status`, `#timetable`, `#notices`, `#calls`, `#class-picker`, `#class-name`, `#conn`, `#timer`, `#timer-display`

TV 동작:
- `index.html`에 import map(Global Constraints의 URL)과 `<script type="module" src="js/tv/main.js">`를 둔다.
- 반 결정: URL `?class=`가 있으면 그 값을 쓰고 `localStorage['dashboard.classId']`에 저장한다. 없으면 저장된 값을 쓴다. 둘 다 없거나 그 반 문서가 존재하지 않으면 `#class-picker`에 `classes`를 order 순으로 버튼으로 보여주고, 누르면 저장한 뒤 새로 고친다. 오른쪽 아래 작은 ⚙ 버튼으로 picker를 다시 열 수 있다.
- 구독: `settings/school`, `classes/{cid}`, `notices`(`where('scope','in',['all',cid])`), `calls`(`where('classId','==',cid), where('status','==','active')`). `includeMetadataChanges`의 `fromCache`가 true이거나 `navigator.onLine`이 false이면 `#conn`에 `연결 끊김 · 다시 연결 중`을 보여준다.
- 1초마다 다음을 한다: 시계와 상태를 다시 그리고, `visibleCalls`로 띠를 다시 그리고, `isOverdue`인 호출에 `updateDoc(..., endFields('expired', serverTimestamp()))`를 보내되 거부되면 `catch`로 무시한다(호출 id당 30초에 한 번까지만 시도, Review Focus 1). `dateKey`가 바뀌면 `location.reload()`한다.
- 공지는 8초마다 다음 페이지로 넘긴다(`pageNotices`).
- 새로 본 호출 id에는 `is-new` 클래스를 붙인다. CSS 애니메이션으로 3초 동안 3번 깜빡이며, 소리는 없다.
- `[확인]`을 누르면 `updateDoc(calls/id, endFields('confirmed', serverTimestamp()))`를 보낸다.
- 타이머 뷰: `#timer`는 평소 오른쪽 위에 작게 `⏱ 05:00`로 있다. 누르면 `.is-open` 오버레이가 펼쳐지고, 그 안에 프리셋 1·3·5·10분 버튼, 분 입력, 시작/일시정지/초기화, 소리 스위치(`localStorage['dashboard.timerSound']`, 기본 off), 닫기가 있다. done이면 숫자에 `.is-done`(빨간 깜빡임)을 붙이고, 소리가 켜져 있으면 WebAudio로 짧은 비프를 3번 울린다.
- CSS: 16:9 기준, `font-size: clamp(...)`/`vw` 단위. 공지와 호출 글자는 `overflow: hidden; text-overflow: ellipsis`로 한 줄 줄임 처리(Review Focus 2).

- [ ] **Step 1: 실패하는 E2E 테스트 작성** (`tests/e2e/tv.test.js`)

seed 데이터는 `settings/school` periods = Task 1의 P, `classes/3` = `{ name: '3반', order: 3, timetable: { wed: ROW, ... } }`, `notices/n1` = `{ scope: 'all', text: '내일 체육복 지참', until: null, createdBy: 'admin@s.kr', createdAt: Timestamp.now() }`, `notices/n2` = `{ scope: '4', text: '4반 전용', ... }`. TV는 `fixedTime: new Date(2026, 11, 9, 10, 50, 30)`로 연다.

- `shows status, timetable and notices for class 3`: `/index.html?class=3&emulator=1`을 열고 `#status`가 `3교시 선택A`와 `끝나기까지 40분`을 포함하는지, `#timetable .is-current`가 `선택A`인지, `#notices`가 `내일 체육복 지참`을 포함하고 `4반 전용`은 포함하지 않는지 확인한다.
- `remembers class and shows picker for unknown class`: `?class=3`으로 한 번 연 뒤 `/index.html?emulator=1`을 열면 `#class-name`이 `3반`이다. `?class=99`이면 `#class-picker`가 보인다.
- `shows active call band and confirm wipes fields`: seed로 calls/c1(active, classId '3', target '12번', message '교무실로', senderName '김교사', expiresAt 1시간 뒤)을 넣는다. `#calls`가 `12번`을 포함하는지 보고, `확인`을 누른 뒤 `#calls`가 비고 `getDoc('calls/c1')`이 `{status:'confirmed', target:'', message:''}`인지 확인한다.
- `hides overdue call`: `expiresAt`이 TV의 fixedTime보다 이른(`2026-12-09 10:00`) active 호출은 `#calls`에 없다.
- `timer opens and counts`: `#timer`를 누르고 `1분`을 누른 뒤 `시작`을 누르면 `#timer-display`가 `01:00` 또는 `00:59`이다(fixedTime 때문에 숫자가 멈춰 있어도 됨, 상태만 확인).

- [ ] **Step 2: 실패 확인** — `npm run test:e2e` → FAIL (`index.html` 없음)
- [ ] **Step 3: 하네스와 TV 페이지 구현**
- [ ] **Step 4: 통과 확인** — `npm run test:e2e` → PASS, `npm test` → PASS
- [ ] **Step 5: 스크린샷으로 눈으로 확인** — 1920×1080에서 TV 화면을 찍어 글씨 크기와 겹침을 확인한다(스크래치패드에 저장, 커밋하지 않음).
- [ ] **Step 6: Commit** — `feat: classroom TV page`

---

### Task 7: 교사 페이지 — 로그인과 호출 탭

**Files:**
- Create: `teacher.html`, `css/teacher.css`, `js/teacher/main.js`, `js/teacher/calls-tab.js`
- Test: `tests/e2e/teacher-calls.test.js`

**Interfaces:**
- Consumes: `js/firebase.js`(`db, auth, isEmulator`), Task 1 `computeExpiry, dateKey, dayKey`, Task 2 `validateCallInput, endFields, callFromDoc, isOverdue, escapeHtml, normalizeEmail`
- Produces:
  - `js/teacher/main.js`가 로그인한 교사 정보를 `{ uid, email, name, role, homeroom }`로 만들어 각 탭의 `mount(el: HTMLElement, me)`에 넘긴다. 탭 모듈은 모두 `export function mount(el, me): void`이다.
  - DOM id: `#login`(구글 로그인 버튼), `#logout`, `#who`, `#unregistered`, `#tabs`, 탭 버튼 `[data-tab="calls"|"homeroom"|"admin"]`, `#tab-body`
  - 호출 탭 DOM: `#call-classes button[data-class-id]`, `#call-target`, `#call-message`, `#call-send`, `#call-error`, `#my-calls li[data-call-id]`(상태 문구와 `button.cancel`)

동작:
- 로그인은 `signInWithPopup(auth, new GoogleAuthProvider())`로 한다. 로그인한 뒤 `teachers/{normalizeEmail(email)}`를 읽는다. 문서가 없으면 `#unregistered`에 `등록되지 않은 계정입니다. 관리자에게 이메일 등록을 요청해 주세요.`를 보여주고 탭은 숨긴다.
- 탭 표시: 모든 교사에게 `호출`, homeroom이 있으면 `우리 반`, admin이면 `관리`를 보여준다. 기본 탭은 `호출`이다.
- 호출 보내기 순서:
  1. 반 버튼을 고르게 한다(`classes` order 순).
  2. `validateCallInput`으로 검사하고, 실패하면 `#call-error`에 오류를 보여준다.
  3. `settings/school`과 해당 반 시간표로 `computeExpiry(new Date(), periods, timetable[dayKey(now)])`를 계산한다.
  4. `addDoc(calls, { classId, target, message, senderUid, senderName: me.name, createdAt: serverTimestamp(), expiresAt: Timestamp.fromDate(exp), status: 'active', endedAt: null })`로 보낸다.
  5. 보낸 뒤 학생 칸만 비운다.
- 메시지 칸 placeholder는 `교무실(2층)로 와주세요`이다. 입력 칸 아래에 `※ 학생 이름 외 민감한 내용(사유 등)은 적지 마세요`를 둔다.
- 보낸 호출 목록: `where('senderUid','==',uid)`로 구독하고, 오늘(`dateKey`) 만든 것만 createdAt 내림차순으로 보여준다. 상태 문구는 `확인 안 됨`/`확인됨`/`취소됨`/`자동 종료`이다. active이면서 overdue가 아니면 `[취소]` 버튼을 둔다(`endFields('cancelled', serverTimestamp())`). 화면에서 overdue인 active 호출은 `자동 종료`로 표시하고 expired 쓰기를 시도한다(실패하면 무시).
- 탭을 마운트할 때 정리 작업을 한다: `where('createdAt','<', 오늘 0시)`로 조회한 호출 중 상태가 active가 아니거나 overdue인 것을 `deleteDoc`한다(실패하면 무시).

- [ ] **Step 1: 실패하는 E2E 테스트 작성**

seed는 Task 6의 데이터에 `teachers/t5@s.kr = { name: '김교사', role: 'teacher', homeroom: null }`를 더한다. 교사 페이지는 fixedTime 없이 실제 시각으로 연다.

- `unregistered account sees message`: `/teacher.html?emulator=1`에서 `__testSignIn('nobody@s.kr')`를 하면 `#unregistered`가 보이고 `[data-tab="calls"]`는 없다.
- `teacher sends call; TV shows it; TV confirm shows 확인됨`: t5로 로그인하고 3반을 고른 뒤 학생 `12번`, 메시지 `교무실로`를 입력하고 보낸다. 같은 브라우저의 다른 페이지로 연 TV(`?class=3&emulator=1`) `#calls`가 3초 안에 `12번`, `김교사 선생님`을 포함해야 한다. TV에서 확인을 누르면 교사 화면 `#my-calls`가 `확인됨`을 포함해야 한다.
- `teacher cancels call`: 보낸 뒤 `[취소]`를 누르면 `#my-calls`에 `취소됨`이 뜨고 TV `#calls`는 비어야 한다.
- `validation error shown`: 학생 칸을 비우고 보내면 `#call-error`가 보이고 문서가 만들어지지 않아야 한다.
- `teacher without homeroom sees only 호출 tab`
- `old calls are deleted on mount`: seed로 createdAt이 어제이고 status가 confirmed인 호출을 넣고, 탭을 연 뒤 `getDoc`이 존재하지 않는지 확인한다.

- [ ] **Step 2: 실패 확인** — `npm run test:e2e` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `npm run test:e2e` → PASS
- [ ] **Step 5: Commit** — `feat: teacher page login and calls`

---

### Task 8: 교사 페이지 — 우리 반 탭과 관리 탭

**Files:**
- Create: `js/teacher/homeroom-tab.js`, `js/teacher/admin-tab.js`
- Modify: `js/teacher/main.js`(탭 연결), `css/teacher.css`
- Test: `tests/e2e/teacher-admin.test.js`

**Interfaces:**
- Consumes: Task 1 `DAY_KEYS, validatePeriods`, Task 2 `validateNoticeInput, noticeFromDoc, normalizeEmail, validateTeacherInput`, Task 7의 `mount(el, me)` 규약
- Produces DOM:
  - 우리 반: `#tt-grid input[data-day][data-index]`(요일 월–금 × periods 수), `#tt-save`, `#tt-saved`, 공지 `#notice-text`, `#notice-until`(type=date), `#notice-add`, `#notice-error`, `#notice-list li[data-notice-id] button.delete`
  - 관리: 교시 `#periods-rows tr`(각 행에 `input.start`, `input.end`, `button.remove`), `#period-add`, `#periods-save`, `#periods-error`. 반 `#classes-rows`, `#class-id`, `#class-name-input`, `#class-add`. 교사 `#teachers-rows`, `#teacher-email`, `#teacher-name`, `#teacher-role`, `#teacher-homeroom`, `#teacher-add`, `#teacher-error`. 전체 공지는 우리 반 공지와 같은 컴포넌트를 scope `'all'`로 재사용한다(`mountNotices(el, me, scope)`를 `homeroom-tab.js`에서 export).

동작:
- 시간표 저장은 `updateDoc(classes/{homeroom}, { timetable })`로 한다. 각 요일 배열의 길이는 periods 수에 맞춘다(빈 칸은 `''`). 저장되면 `#tt-saved`에 `저장했어요`를 보여준다.
- 공지 추가는 `validateNoticeInput`으로 검사한 뒤 `addDoc(notices, { scope, text, until, createdBy: me.email, createdAt: serverTimestamp() })`로 한다. 목록에는 그 scope의 공지를 모두(만료 포함) 보여주고, 만료된 공지는 흐리게 `(기간 지남)`을 붙인다. 삭제할 수 있다. 입력 칸 아래에 `※ 민감한 내용은 적지 마세요`를 둔다.
- 교시 저장 전에 `validatePeriods`로 검사하고, 오류가 있으면 `#periods-error`에 보여주고 저장하지 않는다(Review Focus 3). `no`는 행 순서대로 1부터 매긴다.
- 반 추가는 `setDoc(classes/{id}, { name, order: Number(id) || 기존 최대+1, timetable: {} })`로 한다. 반 삭제는 confirm 대화상자로 확인한 뒤 한다.
- 교사 추가와 수정은 `validateTeacherInput`으로 검사한 뒤 `setDoc(teachers/{normalizedEmail}, { name, role, homeroom })`로 한다(Review Focus 4). 삭제할 수 있다. 자기 자신의 admin 권한은 해제할 수 없게 막는다(`자기 관리자 권한은 해제할 수 없어요`).

- [ ] **Step 1: 실패하는 E2E 테스트 작성**
- `homeroom edits timetable; TV reflects it`: t3(homeroom '3')로 로그인해 수요일 3교시 칸을 `수학`으로 바꾸고 저장하면 `#tt-saved`가 보인다. TV(fixedTime 수요일 10:50:30, `?class=3`)의 `#status`가 3초 안에 `3교시 수학`을 포함해야 한다.
- `homeroom adds and deletes notice; TV shows it`: `반장 선거 금요일`을 추가하면 TV `#notices`에 나타나고, 삭제하면 사라져야 한다.
- `admin rejects overlapping periods`: 2교시 시작을 `09:20`으로 바꾸고 저장하면 `#periods-error`가 `겹`을 포함하고 `settings/school`은 바뀌지 않아야 한다.
- `admin adds teacher with messy email; that teacher can sign in`: `  New@S.KR `, 이름 `새교사`, role teacher로 추가한 뒤 `teachers/new@s.kr`가 존재해야 한다. 그다음 `__testSignIn('new@s.kr')`로 로그인하면 `[data-tab="calls"]`가 보여야 한다.
- `admin posts 전체 notice; TV shows 전체 badge`
- `t3 does not see 관리 tab`

- [ ] **Step 2: 실패 확인** — `npm run test:e2e` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `npm run test:e2e` → PASS, `npm test` → PASS, `npm run test:rules` → PASS
- [ ] **Step 5: Commit** — `feat: homeroom and admin tabs`

---

### Task 9: 설치 안내서와 README

**Files:**
- Create: `docs/SETUP.md`, `README.md`

내용(한국어, 교사가 그대로 따라 할 수 있는 순서):
1. 학교망 확인: 학교 PC 브라우저에서 아래 주소가 열리는지 확인한다(스펙 3장 목록).
2. Firebase 프로젝트 만들기: 애널리틱스는 끈다.
3. Firestore 만들기: 위치 `asia-northeast3 (서울)`, 프로덕션 모드로 만든다.
4. 규칙 적용: Firestore → 규칙 탭에 `firestore.rules` 내용을 붙여 넣고 게시한다.
5. Authentication: Google 로그인을 켜고, 승인된 도메인에 `<아이디>.github.io`를 추가한다.
6. 웹 앱 등록: 나온 설정값을 `js/config.js`에 붙여 넣고 커밋한다(이 값은 공개되어도 안전하다는 설명 포함).
7. 첫 관리자 등록: Firestore 콘솔에서 컬렉션 `teachers`, 문서 ID는 본인 이메일(소문자), 필드는 `name`(문자열), `role`=`admin`, `homeroom`=null로 만든다.
8. GitHub Pages: Settings → Pages → `main` 브랜치, `/ (root)`로 켠다.
9. 교사 화면에서 교시 시각, 반 목록, 교사, 담임을 등록한다.
10. 교실 TV: `https://<아이디>.github.io/<저장소>/` → 반 선택 → F11. (선택) 윈도우 시작 프로그램에 브라우저 바로가기를 등록한다.
11. 운영 전 정보부장 확인 권고, 공지·호출에 민감한 내용을 적지 않도록 안내한다.
12. 개발자용: `npm install`, `npm test`, `npm run test:rules`, `npm run test:e2e`(Java 11 이상 필요).

README에는 한 단락 소개, 화면 두 개 설명, SETUP.md 링크를 넣는다.

- [ ] **Step 1: 작성**
- [ ] **Step 2: 확인** — 안내서의 파일 경로와 DOM 문구가 실제와 맞는지, 그리고 `npm test && npm run test:rules && npm run test:e2e`가 모두 PASS인지 확인한다.
- [ ] **Step 3: Commit** — `docs: setup guide and README`
