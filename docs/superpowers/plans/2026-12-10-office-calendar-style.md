# Office-calendar 스타일 통일 + 일정 캘린더 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 두 화면을 Office-calendar의 Apple(iOS) 스타일로 바꾸고, TV에서 타이머를 빼고 위(캘린더·공지)/아래(교시 카드) 배치로 바꾸며, 교사가 입력하는 일정을 캘린더에 보여준다.

**Architecture:** `css/tokens.css`의 값을 Office-calendar 값으로 바꾸고 두 CSS를 그 토큰으로 다시 쓴다. 일정은 공지와 같은 틀의 새 컬렉션 `events`이고, 검증·필터·달력 칸 계산은 순수 모듈 `js/lib/events.js`, HTML은 `js/tv/render.js`의 `renderCalendar`가 맡는다. 교사 화면의 일정 카드는 `js/teacher/events-card.js` 하나를 우리 반 탭과 관리 탭이 함께 쓴다.

**Tech Stack:** 기존 그대로(순수 HTML/CSS/JS ES 모듈, Firebase 13.4.0, node:test, rules-unit-testing, Playwright E2E). 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-09-calendar-design.md`

## Global Constraints

- 빌드 단계·바깥 주소를 늘리지 않는다. Tailwind/React를 들여오지 않는다.
- 토큰(이름 그대로): `--bg: #F2F2F7`, `--surface: #FFFFFF`, `--label: #1D1D1F`, `--label2: #6E6E73`, `--label3: #AEAEB2`, `--sep: rgba(60, 60, 67, 0.12)`, `--fill: rgba(118, 118, 128, 0.12)`, `--fill2: rgba(118, 118, 128, 0.07)`, `--blue: #007AFF`, `--blue-strong: #0066D6`, `--blue-text: #0040DD`, `--blue-tint: #DEEEFF`, `--red: #FF3B30`, `--red-text: #D70015`, `--green: #34C759`, `--green-text: #1E7B34`, `--green-tint: #DFF6E4`, `--yellow: #FFCC00`, `--orange: #FF9500`, `--radius-sm: 6px`, `--radius-md: 10px`, `--radius-lg: 14px`, `--radius-xl: 18px`, `--radius-card: 22px`, `--shadow-card: 0 1px 3px rgba(0, 0, 0, 0.04), 0 10px 30px rgba(0, 0, 0, 0.06)`, `--shadow-float: 0 6px 24px rgba(0, 0, 0, 0.1), 0 1px 3px rgba(0, 0, 0, 0.06)`, `--ease-apple: cubic-bezier(0.32, 0.72, 0, 1)`. `--font`와 `@font-face`는 지금 그대로.
- 옛 토큰(`--rose-*`, `--amber-*`, `--tv-*`, `--ui-*`)은 남기지 않는다.
- 글자 대비 4.5:1 이상. 그래서 흰 글자를 올리는 채움은 `--blue-strong`(5.42), 오늘 동그라미는 `--red-text`(5.38), 일요일·토요일 글자는 `--red-text`·`--blue-text`, 일정 띠 글자는 `--blue-text`/`--blue-tint`(6.40), `--green-text`/`--green-tint`(4.68)를 쓴다. `--blue`·`--red`·`--green`은 점·테두리·아이콘에만.
- 일정 띠 색: 전체 학사일정 = 파랑(`--blue-tint` 바탕, `--blue-text` 글자), 우리 반 = 초록(`--green-tint`, `--green-text`).
- 일정 문구: 제목 최대 40자. 오류 `일정 제목을 입력해 주세요`, `일정 제목은 40자까지 쓸 수 있어요`, `시작일을 골라 주세요`, `날짜 형식이 올바르지 않아요`, `종료일이 시작일보다 빨라요`. 빈 목록 `올린 일정이 없어요`. 안내 `※ 학생 이름 등 민감한 내용은 적지 마세요 · 종료일을 비우면 하루 일정이에요`.
- D-day 표시: `start == 오늘` → `오늘`, `start < 오늘 <= end` → `진행 중`, 그 밖 → `D-N`.
- 카드 제목: 우리 반 탭 `우리 반 일정`, 관리 탭 `전체 학사일정 (10개 반 모두에 보여요)`.
- 교시 카드 상태·단계 문구와 `boardSlots`/`renderBoard`/`renderPhase`는 바꾸지 않는다.
- 움직임은 `prefers-reduced-motion`을 존중하고, 계속 깜빡이는 효과를 쓰지 않는다(호출 3초 규칙 유지).

## Review Focus

1. **6주로 걸치는 달**(예: 2026년 5월, 금요일 시작 31일)에도 캘린더가 칸 안에 들어가고 아래 교시 카드를 밀어내지 않는다. → Task 4 E2E `six-week month fits`
2. **하루에 일정이 많을 때**(5개) 두 개만 보이고 `+3`이 붙는다. → Task 4 렌더 단위 테스트
3. **달을 넘겨 걸친 일정**(11/28~12/2)은 이번 달 1·2일 칸에도, 앞에 보이는 지난달 칸에도 그려진다. → Task 2 `eventsByDay spans month boundary`
4. **오늘 끝나는 일정은 보이고 어제 끝난 일정은 안 보인다**. → Task 2 `visibleEvents keeps today, drops yesterday`
5. **호출 3건이 떠도** 1920×1080에서 마지막 호출의 확인 버튼과 교시 카드가 화면 안에 있다. → Task 4 E2E `three calls keep board on screen`

---

### Task 1: Office-calendar 토큰

**Files:**
- Modify: `css/tokens.css`(값 전면 교체)
- Test: `tests/unit/tokens.test.js`

**Interfaces:**
- Produces: Global Constraints의 토큰 이름. Task 4·5의 CSS가 쓴다.

- [ ] **Step 1: 테스트 수정(실패하게)**
  - `tokens.css defines brand colors` → `tokens match Office-calendar`: Global Constraints의 토큰 중 `--bg: #F2F2F7`, `--label: #1D1D1F`, `--blue: #007AFF`, `--blue-strong: #0066D6`, `--red: #FF3B30`, `--yellow: #FFCC00`, `--radius-card: 22px`를 포함하고, `--rose-`, `--tv-`, `--ui-`, `--amber-`는 포함하지 않는다.
  - `font is self-hosted with fallbacks`, `both pages load tokens.css first`: 그대로.
  - `contrast is readable`: `label/bg ≥ 7`, `label2/bg ≥ 4.5`, `label2/surface ≥ 4.5`, `#ffffff/blue-strong ≥ 4.5`, `label/yellow ≥ 4.5`, `#ffffff/red-text ≥ 4.5`, `blue-text/blue-tint ≥ 4.5`, `green-text/green-tint ≥ 4.5`, `red-text/surface ≥ 4.5`, `blue-text/surface ≥ 4.5`.
  - `current card text colors meet 4.5:1 on its actual background`: 그대로 둔다(Task 4에서 `.card.is-current`가 `--blue-strong` + `#ffffff`가 되면 통과; 지금은 tv.css가 옛 토큰을 써서 실패할 수 있다 — 이 테스트만 Task 4 Step 4에서 통과 확인).
- [ ] **Step 2: 실패 확인** — `npm test` → `tokens match Office-calendar`, `contrast is readable` FAIL
- [ ] **Step 3: 구현** — `tokens.css`의 `:root`를 Global Constraints 값으로 교체(설명 주석 포함), `@font-face`·`--font` 유지.
- [ ] **Step 4: 통과 확인** — `npm test` → 위 두 테스트 PASS(`current card…`는 Task 4에서)
- [ ] **Step 5: Commit** — `style: Office-calendar design tokens`

---

### Task 2: 일정 순수 모듈

**Files:**
- Create: `js/lib/events.js`
- Test: `tests/unit/events.test.js`

**Interfaces:**
- Consumes: `toDate`(`js/lib/calls.js`), `dateKey`(`js/lib/time.js`)
- Produces:
  - `EVENT_TITLE_MAX = 40`
  - `validateEventInput({ title, start, end }) → { ok: true, value: { title, start, end } } | { ok: false, error }` — 제목 trim, `end` 비면 `start`, 없는 날짜(예 `2026-02-30`)는 형식 오류.
  - `eventFromDoc(id, data) → { id, scope, title, start, end, createdBy, createdAt: Date|null }`
  - `visibleEvents(events, classId, todayKey) → Event[]` — scope `all`/classId, `end >= todayKey`, `start` 순 → `title` 순.
  - `nextEvent(visible, todayKey) → { event, label } | null` — 첫 항목과 Global Constraints의 D-day 문구.
  - `monthCells(year, month0) → { key, day, inMonth, weekday }[]` — 일요일 시작, 첫 주의 지난달 날짜부터 마지막 주의 다음 달 날짜까지(35 또는 42칸).
  - `eventsByDay(events, cells) → Map<key, Event[]>` — 각 일정을 `start..end` 사이의 칸 key마다 넣는다(칸 순서 유지, 각 날짜 안에서는 `visibleEvents`와 같은 순서).

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/unit/events.test.js`
```js
test('validateEventInput', () => {
  assert.deepEqual(validateEventInput({ title: ' 기말고사 ', start: '2026-12-15', end: '2026-12-18' }),
    { ok: true, value: { title: '기말고사', start: '2026-12-15', end: '2026-12-18' } });
  assert.deepEqual(validateEventInput({ title: '상담', start: '2026-12-11', end: '' }).value.end, '2026-12-11');
  assert.equal(validateEventInput({ title: '', start: '2026-12-11' }).error, '일정 제목을 입력해 주세요');
  assert.equal(validateEventInput({ title: '가'.repeat(41), start: '2026-12-11' }).error, '일정 제목은 40자까지 쓸 수 있어요');
  assert.equal(validateEventInput({ title: 'a', start: '' }).error, '시작일을 골라 주세요');
  assert.equal(validateEventInput({ title: 'a', start: '2026-02-30' }).error, '날짜 형식이 올바르지 않아요');
  assert.equal(validateEventInput({ title: 'a', start: '2026-12-11', end: '2026-12-10' }).error, '종료일이 시작일보다 빨라요');
});
test('visibleEvents keeps today, drops yesterday (Review Focus 4)', () => {
  const ev = [
    { id: 'a', scope: 'all', title: '어제끝', start: '2026-12-01', end: '2026-12-09' },
    { id: 'b', scope: '3', title: '오늘끝', start: '2026-12-08', end: '2026-12-10' },
    { id: 'c', scope: '4', title: '다른반', start: '2026-12-12', end: '2026-12-12' },
    { id: 'd', scope: 'all', title: '가', start: '2026-12-15', end: '2026-12-18' },
  ];
  assert.deepEqual(visibleEvents(ev, '3', '2026-12-10').map((e) => e.id), ['b', 'd']);
});
test('nextEvent labels', () => {
  const t = '2026-12-10';
  assert.equal(nextEvent([{ start: '2026-12-10', end: '2026-12-10' }], t).label, '오늘');
  assert.equal(nextEvent([{ start: '2026-12-08', end: '2026-12-11' }], t).label, '진행 중');
  assert.equal(nextEvent([{ start: '2026-12-16', end: '2026-12-16' }], t).label, 'D-6');
  assert.equal(nextEvent([], t), null);
});
test('monthCells', () => {
  const dec = monthCells(2026, 11); // 2026-12-01 화요일
  assert.equal(dec.length, 35);
  assert.deepEqual(dec[0], { key: '2026-11-29', day: 29, inMonth: false, weekday: 0 });
  assert.equal(dec.find((c) => c.key === '2026-12-10').weekday, 4);
  assert.equal(monthCells(2026, 4).length, 42); // 2026-05-01 금요일, 31일
});
test('eventsByDay spans month boundary (Review Focus 3)', () => {
  const byDay = eventsByDay([{ id: 'x', start: '2026-11-28', end: '2026-12-02' }], monthCells(2026, 11));
  for (const k of ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']) assert.equal(byDay.get(k)?.[0].id, 'x', k);
  assert.equal(byDay.get('2026-12-03'), undefined);
});
```
- [ ] **Step 2: 실패 확인** — `npm test` → FAIL(모듈 없음)
- [ ] **Step 3: 구현** — 날짜 비교는 `YYYY-MM-DD` 문자열 비교, 칸 날짜는 로컬 `Date`로 만들고 `dateKey`로 key. 없는 날짜 검사는 `new Date(y, m-1, d)`를 다시 `dateKey`로 바꿔 같은지 비교.
- [ ] **Step 4: 통과 확인** — `npm test` → PASS
- [ ] **Step 5: Commit** — `feat: event validation and calendar cell helpers`

---

### Task 3: 일정 저장 규칙과 교사 화면 일정 카드

**Files:**
- Modify: `firestore.rules`(`match /events/{eventId}` 추가), `js/teacher/homeroom-tab.js`(`mount`에 카드 추가), `js/teacher/admin-tab.js`(`mount`에 카드 추가)
- Create: `js/teacher/events-card.js`
- Test: `tests/rules/firestore.rules.test.js`, `tests/e2e/teacher-admin.test.js`

**Interfaces:**
- Consumes: Task 2 `validateEventInput`, `eventFromDoc`, `EVENT_TITLE_MAX`
- Produces: `mountEvents(el: HTMLElement, me, scope: string) → unsubscribe()` — DOM id: `#event-title`, `#event-start`, `#event-end`(type=date), `#event-add`(class `primary`), `#event-error`(class `error`), `#event-list`(class `list`, 줄마다 `data-event-id`, 끝난 일정 `is-past`, 버튼 `button.delete`). 문구는 Global Constraints.

- [ ] **Step 1: 실패하는 규칙 테스트 작성** — `beforeEach` 시드에 `events/e1 = { scope: '3', title: 'x', start: '2026-12-15', end: '2026-12-15', createdBy: 't3@s.kr', createdAt: Timestamp.now() }` 추가. `const ev = (email, over = {}) => ({ scope: '3', title: '상담 주간', start: '2026-12-15', end: '2026-12-18', createdBy: email, createdAt: serverTimestamp(), ...over })`.
  - `event scopes`: `anon` 읽기 성공; t3가 scope `3` 만들기 성공, scope `4` 실패, scope `all` 실패; admin이 `all`·`4` 성공; t5(담임 아님)가 `3` 실패.
  - `event create rejected for invalid fields`(t3, scope 3): 제목 `''`, 제목 41자, `start: '2026/12/15'`, `end: '2026-12-14'`(start보다 빠름), `createdBy: 'other@s.kr'`, 여분 필드 `{ extra: 1 }`, `end` 빠짐 — 모두 실패.
  - `event delete by scope owner; no update`: t3가 `e1` 삭제 성공; t5 삭제 실패; t3의 `updateDoc(e1, { title: 'y' })` 실패.
- [ ] **Step 2: 실패 확인** — `npm run test:rules` → 새 세 테스트 FAIL
- [ ] **Step 3: 규칙 구현** — 공지 블록과 같은 틀: `canPost(scope)`, `keys().hasOnly/hasAll(['scope','title','start','end','createdBy','createdAt'])`, `strLen(title, 1, 40)`, `start`·`end`가 `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`, `end >= start`, `createdBy == request.auth.token.email`, `createdAt == request.time`; `allow delete: if canPost(resource.data.scope)`; `allow update: if false`.
- [ ] **Step 4: 통과 확인** — `npm run test:rules` → PASS
- [ ] **Step 5: 실패하는 E2E 작성** — `teacher-admin.test.js`
  - `homeroom adds and deletes event`: t3 우리 반 탭 → `#event-title`=`상담 주간`, `#event-start`=`2026-12-15`, `#event-end`=`2026-12-18` → `#event-add` → `#event-list`에 `상담 주간` 표시, Firestore `events` 문서 scope `3`, end `2026-12-18` → `삭제` → 목록에서 사라짐.
  - `event validation error`: 제목 비우고 올리기 → `#event-error` = `일정 제목을 입력해 주세요`; 종료일이 시작일보다 빠르면 `종료일이 시작일보다 빨라요`.
  - `admin posts 전체 학사일정`: admin 관리 탭에 `전체 학사일정 (10개 반 모두에 보여요)` 제목 카드, 올린 일정 scope `all`.
- [ ] **Step 6: 실패 확인** — `npm run test:e2e` → 새 세 테스트 FAIL
- [ ] **Step 7: 구현** — `events-card.js`는 `mountNotices`와 같은 구조(`where('scope','==',scope)` 구독, 시작일 순, `end < 오늘`이면 `is-past`, 날짜 표시 `M/D` 또는 `M/D~M/D`). `homeroom-tab.js` `mount`는 시간표·공지 다음에 일정 카드를 붙이고 두 구독을 함께 해제. `admin-tab.js` `mount`는 전체 공지 다음에 `mountEvents(card(el), me, 'all')`.
- [ ] **Step 8: 통과 확인** — `npm test && npm run test:rules && npm run test:e2e` → PASS
- [ ] **Step 9: Commit** — `feat: teachers post school and class events`

---

### Task 4: TV — 타이머 제거, 새 배치, 캘린더, iOS 스타일

**Files:**
- Modify: `index.html`, `css/tv.css`(전면 재작성), `js/tv/main.js`, `js/tv/render.js`(`renderCalendar` 추가)
- Delete: `js/tv/timer.js`, `js/tv/timer-view.js`, `tests/unit/timer.test.js`
- Test: `tests/unit/render.test.js`, `tests/e2e/tv.test.js`

**Interfaces:**
- Consumes: Task 1 토큰, Task 2 `visibleEvents`, `nextEvent`, `monthCells`, `eventsByDay`, `eventFromDoc`
- Produces:
  - `renderCalendar({ year, month0, todayKey, cells, byDay, next, classId }) → string` — 머리 `.cal-title`(`12월`), `.cal-next`(next 있을 때 `<b>{label}</b> {제목}`), 요일 줄 `.cal-dow`(일=`is-sun`, 토=`is-sat`), 칸 `.cal-day`(지난·다음 달 `is-out`, 오늘 `is-today`, 일 `is-sun`, 토 `is-sat`) 안에 `.cal-num`과 최대 2개의 `.cal-ev`(scope `all`이면 `is-all`, 아니면 `is-class`)와 넘치면 `.cal-more`(`+N`). 사용자 글자는 escape.
  - DOM: `#calendar`(캘린더 카드 안), `#notices`, `#board`, `#phase`, `#calls`, `#clock`, `#date`, `#class-name`, `#conn`, `#class-picker`, `#message`, `#change-class`. `#timer` 삭제.
  - 배치: `<header class="top">` → `<main class="upper">`(왼쪽 캘린더 카드 `1.25fr`, 오른쪽 공지 카드 `1fr`) → `<section class="board-wrap">`(#phase + #board) → `#calls`.

- [ ] **Step 1: 실패하는 렌더 단위 테스트** — `render.test.js`
  - `renderCalendar marks today, weekends and events`: `cells = monthCells(2026, 11)`, 일정 `[{ id:'a', scope:'all', title:'기말고사', start:'2026-12-15', end:'2026-12-18' }, { id:'b', scope:'3', title:'상담', start:'2026-12-10', end:'2026-12-10' }]` → 결과에 `12월`, `is-today`가 1번이며 그 칸에 `>10<`, `cal-ev is-all`과 `기말고사`, `cal-ev is-class`, `<b>오늘</b> 상담`, `is-sun`, `is-sat`, `is-out`.
  - `renderCalendar caps chips per day (Review Focus 2)`: 12/10에 일정 5개 → 그 칸의 `cal-ev` 2개, `+3`.
  - `renderCalendar escapes titles`: 제목 `<img>` → `&lt;img&gt;`.
- [ ] **Step 2: 실패하는 E2E** — `tv.test.js`
  - 시드에 `events/e1 = { scope: 'all', title: '기말고사', start: '2026-12-15', end: '2026-12-18', … }`, `events/e2 = { scope: '4', title: '4반만', … }`.
  - `calendar shows today and events`: WED_1050에서 `#calendar .is-today` 텍스트 `9`, `#calendar`에 `기말고사` 포함·`4반만` 없음, `.cal-next`에 `D-6`과 `기말고사`.
  - `layout: calendar and notices above board, no timer`: `#timer` 개수 0; `#calendar`와 `#notices`의 boundingBox `y`가 `#board`보다 작고, `#calendar`의 `x` < `#notices`의 `x`.
  - `six-week month fits (Review Focus 1)`: fixedTime `2026-05-13 10:50`(시간표 수요일), `.cal-day` 42개, 캘린더 카드 `scrollHeight - clientHeight <= 0`, `#board .is-current`의 boundingBox 아래끝 ≤ 1080.
  - `three calls keep board on screen (Review Focus 5)`: 호출 3건 시드 → 마지막 `.confirm` 아래끝 ≤ 1080, `#board .is-current` 보임.
  - `timer opens and counts` 테스트 삭제. 나머지 기존 테스트(호출 5건, 8교시 카운트다운, 쉬는 시간 단계 등)는 그대로 통과해야 한다.
- [ ] **Step 3: 실패 확인** — `npm test` → 렌더 테스트 FAIL; `npm run test:e2e` → 새 TV 테스트 FAIL
- [ ] **Step 4: 구현**
  - `index.html` 새 배치, `main.js`에서 타이머 import·mount 삭제, `events` 구독(`where('scope','in',['all',classId])`)과 `drawCalendar()`(구독 변경 시 + 날짜 고정이므로 tick마다 다시 그릴 필요 없음).
  - `tv.css`: 밝은 바탕 `--bg`, 흰 카드 `--radius-card` + `--shadow-card`, 테두리 없음. 상단 바(파란 점), 캘린더(요일 작고 옅게, 오늘 `--red-text` 동그라미 흰 글자, 일정 띠 Global Constraints 색), 공지(파란 점 목록, `전체` 배지 `--blue-strong`), 교시 카드(흰 카드, `is-done` 흐리게, `is-next` `--blue` 테두리, `is-current` `--blue-strong` 채움 `color: #ffffff` + 흰 진행 막대), 단계 알약(`--fill` 바탕), 호출 띠(`--yellow` 바탕 `--label` 글자, 확인 버튼 `--label` 바탕), 반 고르기·안내·연결 끊김도 밝게. 글자는 vw, 말줄임·카운트다운 줄바꿈 규칙 유지. 타이머 스타일 삭제.
  - 타이머 파일 세 개 삭제.
- [ ] **Step 5: 통과 확인** — `npm test && npm run test:e2e` → PASS(토큰의 `current card…` 포함)
- [ ] **Step 6: 스크린샷** — 1920×1080: 수업 중, 쉬는 시간, 8교시+긴 과목명+호출 2건, 2026-05(6주). 겹침·말줄임·대비 확인.
- [ ] **Step 7: Commit** — `feat: TV calendar layout in the Office-calendar style`

---

### Task 5: 교사 화면 iOS 스타일과 문서

**Files:**
- Modify: `css/teacher.css`(전면 재작성), `README.md`, `docs/SETUP.md`, `docs/superpowers/specs/2026-12-09-class-dashboard-design.md`(타이머 절 위에 한 줄), `docs/superpowers/specs/2026-12-09-dashboard-redesign-design.md`(맨 위 한 줄)
- Test: 기존 `tests/e2e/teacher-*.test.js`(선택자 그대로 통과)

**Interfaces:**
- Consumes: Task 1 토큰, 기존 클래스(`.bar`, `.card`, `.tabs button.is-active`, `.chips button.is-selected`, `button.primary`, `.list li.is-live/.is-past/.empty`, `.field`, `.inline-form`, `.hint`, `.error`, `.ok`, `.notice-warn`)

- [ ] **Step 1: teacher.css 재작성** — 바탕 `--bg`; 머리줄 반투명 흰색 + `backdrop-filter: saturate(180%) blur(20px)` + 파란 점; 카드 `--surface`, `--radius-card`, `--shadow-card`, 테두리 없음; 탭은 `--fill` 틀 안 알약, 고른 칸 흰색 + `0 1px 3px rgba(0,0,0,0.12)`; 입력 칸 테두리 없이 `rgba(118,118,128,0.1)` 채움, 포커스 흰 바탕 + `0 0 0 1px var(--blue), 0 0 0 4px rgba(0,122,255,0.2)`; 주 버튼 `--blue` 알약(호버 `--blue-strong`); 칩 `--fill2` 알약, 선택 `--blue-strong` 흰 글자; 진행 중 호출 `--blue-tint`; 버튼 누름 `scale(0.96)`, `prefers-reduced-motion`이면 끔. 표 마지막 줄 선은 `tr:last-child > *`로 지운다.
- [ ] **Step 2: 문서** — README의 타이머 문장을 캘린더 설명으로, 화면 설명을 새 배치로; SETUP의 규칙 배포 안내가 `firestore.rules` 전체를 배포하는지 확인하고 일정 입력 방법(관리 탭·우리 반 탭) 한 단락 추가; 옛 설계 문서 두 곳에 "이 부분은 `2026-12-09-calendar-design.md`가 대신한다" 한 줄.
- [ ] **Step 3: 통과 확인** — `npm test && npm run test:rules && npm run test:e2e` → PASS
- [ ] **Step 4: 스크린샷** — 1280 폭: 호출 탭, 우리 반 탭(일정 카드 포함), 관리 탭.
- [ ] **Step 5: Commit** — `style: teacher page in the Office-calendar style`
