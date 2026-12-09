# 대시보드 디자인 개편 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** TV 화면을 서울역 전광판형 교시 카드 중심으로, 교사 화면을 같은 디자인 언어로 바꾼다(베리 로즈 대표색, Pretendard).

**Architecture:** 두 페이지가 함께 쓰는 `css/tokens.css`(색·글꼴·모서리·간격)를 새로 만든다. TV의 "지금 상태" 큰 영역과 시간표 한 줄을 없애고, 순수 함수 `boardSlots`(상태 계산)와 `renderBoard`(HTML)로 카드 줄 하나를 그린다. 기능·데이터·규칙은 바꾸지 않는다.

**Tech Stack:** 기존 그대로(순수 HTML/CSS/JS, node:test, Playwright E2E). 글꼴은 npm `pretendard@1.3.9`(OFL-1.1)의 가변 woff2를 저장소에 복사한다.

**Spec:** `docs/superpowers/specs/2026-12-09-dashboard-redesign-design.md`

## Global Constraints

- 외부 주소를 늘리지 않는다: 글꼴은 `fonts/PretendardVariable.woff2`로 저장소에서 제공하고, 대체 글꼴은 `"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`이다.
- 빌드 단계를 만들지 않는다.
- 대표색 토큰: `--rose-500: #d6336c`, `--rose-400: #f06595`(어두운 바탕용), `--amber-400: #fcc419`(호출 띠).
- TV 배경 `--tv-bg: #16121d`, 카드 `--tv-card: #251f2e`, 글자 `--tv-text: #fbf7fc`, 흐린 글자 `--tv-muted: #a99fb6`.
- 교사 화면 배경 `--ui-bg: #faf6f9`, 카드 `#ffffff`, 글자 `#1f1726`, 흐린 글자 `#6e6478`, 선 `#e9dfe7`.
- 카드 상태 문구: `종료`, `수업 중`, `다음`, `대기`. 남은 시간 `N분 남음`, 시작 전 `N분 후 시작`.
- 단계 표시 문구: `쉬는 시간`, `점심시간`, `수업 시작 전`, `오늘 수업 끝`, `오늘은 수업이 없어요`. 수업 중에는 비워 둔다.
- 계속 깜빡이는 효과는 쓰지 않는다(기존 호출 3초·타이머 10초 규칙은 유지).

## Review Focus

1. **8교시 이상이거나 과목명이 20자**여도 카드가 화면 안에 들어가고 글자가 말줄임으로 처리돼야 한다. → Task 3 스크린샷 확인 + Task 2 렌더 테스트(긴 과목명이 escape되어 그대로 들어감)
2. **주말이나 시간표가 빈 날**에는 빈 카드 줄 대신 안내 문구만 보여야 한다. → Task 2 `boardSlots` 토요일 테스트
3. **글꼴 파일을 못 받으면** 대체 글꼴로 정상 표시돼야 한다. → Task 1 tokens 테스트(대체 글꼴 목록 포함 확인)
4. **TV 대비**: 어두운 바탕의 글자와 로즈 카드 위의 흰 글자가 멀리서도 읽혀야 한다(명도 대비 4.5:1 이상). → Task 1 대비 테스트
5. **쉬는 시간에 강조 카드가 사라지면** 학생이 다음 수업을 못 찾는다: 쉬는 시간에는 다음 카드가 강조되어야 한다. → Task 2 쉬는 시간 테스트

---

### Task 1: 공통 디자인 토큰과 글꼴

**Files:**
- Create: `css/tokens.css`, `fonts/PretendardVariable.woff2`, `fonts/LICENSE.txt`
- Modify: `index.html`, `teacher.html`(각각 `css/tokens.css`를 기존 CSS보다 먼저 연결)
- Test: `tests/unit/tokens.test.js`

**Interfaces:**
- Produces: CSS 변수(Global Constraints의 이름 그대로) + `--font: "Pretendard Variable", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif;`, `--radius-sm: 8px`, `--radius-md: 12px`, `--radius-lg: 16px`. `@font-face { font-family: "Pretendard Variable"; src: url("../fonts/PretendardVariable.woff2") format("woff2-variations"); font-weight: 45 920; font-display: swap; }`

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/unit/tokens.test.js`
  - `tokens.css defines brand colors`: 파일을 읽어 `--rose-500: #d6336c`, `--rose-400: #f06595`, `--amber-400: #fcc419`, `--tv-bg: #16121d`를 포함하는지 확인한다.
  - `font is self-hosted with fallbacks`: `url("../fonts/PretendardVariable.woff2")`와 `Malgun Gothic`를 포함하고 `https://`는 없어야 한다. `fonts/PretendardVariable.woff2`가 존재해야 한다.
  - `both pages load tokens.css first`: 두 HTML에서 `css/tokens.css` 링크가 다른 stylesheet 링크보다 앞에 있어야 한다.
  - `contrast is readable (Review Focus 4)`: 상대 휘도 공식으로 대비를 계산한다(테스트 안에 `contrast(hexA, hexB)` 헬퍼를 둔다). `--tv-text`/`--tv-bg` ≥ 7, `--tv-text`/`--tv-card` ≥ 7, `#ffffff`/`--rose-500` ≥ 4.5, `--tv-muted`/`--tv-bg` ≥ 4.5, `#1f1726`/`--amber-400` ≥ 4.5, 교사 화면 `#ffffff`/`--rose-500` ≥ 4.5 — 값은 tokens.css에서 정규식으로 읽는다.
- [ ] **Step 2: 실패 확인** — `npm test` → FAIL (tokens.css 없음)
- [ ] **Step 3: 구현** — `npm i -D pretendard@1.3.9`, `node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2`와 `LICENSE.txt`를 `fonts/`로 복사, tokens.css 작성, 두 HTML 연결.
- [ ] **Step 4: 통과 확인** — `npm test` → PASS
- [ ] **Step 5: Commit** — `style: shared design tokens and self-hosted Pretendard`

---

### Task 2: 전광판 카드 계산과 렌더

**Files:**
- Modify: `js/lib/time.js`(함수 추가), `js/tv/render.js`(`renderStatus`, `renderTimetableRow` 삭제 → `renderBoard`, `renderPhase` 추가)
- Test: `tests/unit/time.test.js`(추가), `tests/unit/render.test.js`(`renderStatus`/`renderTimetableRow` 테스트를 새 함수 테스트로 교체)

**Interfaces:**
- Consumes: `getDayStatus`, `todaySchedule`, `parseHM`
- Produces:
  - `boardSlots(now: Date, periods, row) → { phase: 'class'|'break'|'lunch'|'before'|'after'|'none', slots: BoardSlot[] }`
    - `BoardSlot = { no, subject, start, end, state: 'done'|'current'|'next'|'waiting', minutesLeft?: number, progress?: number, startsIn?: number }`
    - `minutesLeft`, `progress`(0–1, 경과 비율)는 current에만, `startsIn`은 phase가 break/lunch/before일 때 next에만 붙는다. phase `none`이면 slots는 `[]`.
  - `renderBoard(board): string` — 각 슬롯 `<li class="card is-{state}">` 안에 `.card-time`(시작 시각), `.card-no`(`N교시`), `.card-subject`, `.card-state`(상태 문구), current면 `.card-left`(`N분 남음`)와 `.card-progress > i[style="width:P%"]`, startsIn이 있으면 `.card-left`(`N분 후 시작`).
  - `renderPhase(phase): string` — Global Constraints의 문구, class면 `''`.

- [ ] **Step 1: 실패하는 테스트 작성** (Task 1 시간표 테스트의 `P`, `ROW`, `at` 재사용)
```js
test('boardSlots during class', () => {
  const b = boardSlots(at(10, 50, 30), P, ROW);
  assert.equal(b.phase, 'class');
  assert.deepEqual(b.slots.map((s) => s.state), ['done', 'done', 'current', 'next', 'waiting', 'waiting']);
  assert.equal(b.slots[2].minutesLeft, 40);
  assert.ok(Math.abs(b.slots[2].progress - 0.21) < 0.001);
  assert.equal(b.slots[3].startsIn, undefined);
});
test('boardSlots in break highlights next (Review Focus 5)', () => {
  const b = boardSlots(at(9, 35), P, ROW);
  assert.equal(b.phase, 'break');
  assert.deepEqual(b.slots.map((s) => s.state).slice(0, 3), ['done', 'next', 'waiting']);
  assert.equal(b.slots[1].startsIn, 5);
});
test('boardSlots lunch / before / after / none', () => {
  assert.equal(boardSlots(at(12, 45), P, ROW).phase, 'lunch');
  const before = boardSlots(at(8, 30), P, ROW);
  assert.equal(before.phase, 'before'); assert.equal(before.slots[0].state, 'next'); assert.equal(before.slots[0].startsIn, 10);
  const after = boardSlots(at(15, 30), P, ROW);
  assert.equal(after.phase, 'after'); assert.ok(after.slots.every((s) => s.state === 'done'));
  assert.deepEqual(boardSlots(new Date(2026, 11, 12, 10, 0), P, ROW), { phase: 'none', slots: [] }); // Review Focus 2
});
```
  render 테스트:
  - `renderBoard current card`는 `is-current`가 1개, `3교시`, `선택A`, `수업 중`, `40분 남음`, `width:21%`를 포함한다.
  - `renderBoard next in break`는 `is-next`와 `5분 후 시작`을 포함한다.
  - `renderBoard escapes`: subject `'<b>' + '가'.repeat(20)`이 `&lt;b&gt;`로 들어간다(Review Focus 1).
  - `renderPhase`는 6개 phase의 문구를 확인한다.
- [ ] **Step 2: 실패 확인** — `npm test` → FAIL
- [ ] **Step 3: 구현** — `progress = (now - start) / (end - start)`, 소수 그대로. `width`는 `Math.round(progress*100)`%.
- [ ] **Step 4: 통과 확인** — `npm test` → PASS
- [ ] **Step 5: Commit** — `feat: departure-board slots for the TV timetable`

---

### Task 3: TV 화면 새 레이아웃

**Files:**
- Modify: `index.html`, `css/tv.css`(전면 재작성), `js/tv/main.js`, `js/tv/timer-view.js`(마크업 클래스만 필요 시)
- Test: `tests/e2e/tv.test.js`, `tests/e2e/teacher-admin.test.js`(선택자 갱신)

**Interfaces:**
- Consumes: Task 1 토큰, Task 2 `boardSlots`, `renderBoard`, `renderPhase`
- Produces: DOM — `#board`(카드 `ul`), `#phase`(단계 표시), 기존 `#clock`, `#date`, `#class-name`, `#notices`, `#calls`, `#timer`, `#conn`, `#class-picker`, `#message`, `#change-class` 유지. `#status`, `#timetable`은 삭제.

배치(위→아래): 상단 바(왼쪽 `#class-name`, 오른쪽 `#clock` 크게 + `#date`) → `#phase`(비어 있으면 숨김) + `#board`(가로 카드, `flex: 1 1 0; min-width: 0`, current는 `flex-grow: 1.6`) → 하단 2열(왼쪽 공지 카드 `2fr`, 오른쪽 타이머 카드 `1fr`; 타이머 미니 표시를 이 카드 안에 크게) → `#calls`(앰버 띠). 카드 글자는 모두 `vw` 단위, 과목명은 말줄임.

- [ ] **Step 1: E2E 테스트 수정(실패하게)**
  - `tv.test.js` 첫 테스트: `#status` 대신 `#board .is-current`가 `3교시`, `선택A`, `40분 남음`을 포함하고, `#board .is-done` 2개, `#board .is-next`가 `국어`를 포함하는지 확인한다. `#timetable` 확인은 삭제한다. 그리고 `#phase`가 숨겨져 있는지(`hidden`) 확인한다.
  - `teacher-admin.test.js`의 시간표 테스트: `#status` 대기를 `#board .is-current`가 `수학`을 포함할 때까지 대기로 바꾼다.
  - 새 테스트 `board shows phase label in break`: fixedTime `2026-12-09 09:35`에서 `#phase`가 `쉬는 시간`이고 `#board .is-next`가 `5분 후 시작`을 포함하는지 확인한다.
- [ ] **Step 2: 실패 확인** — `npm run test:e2e` → 위 테스트 FAIL
- [ ] **Step 3: 구현** — `tick()`에서 `boardSlots` 결과로 `#board`와 `#phase`를 그린다. 기존 상태·시간표 그리기는 삭제한다.
- [ ] **Step 4: 통과 확인** — `npm test && npm run test:e2e` → PASS
- [ ] **Step 5: 스크린샷 확인** — 1920×1080에서 세 시점을 찍는다(수업 중, 쉬는 시간, 호출 2건 + 8교시 + 20자 과목명). 겹침, 말줄임, 대비를 눈으로 확인한다(스크래치패드에 저장).
- [ ] **Step 6: Commit** — `style: departure-board TV layout`

---

### Task 4: 교사 화면 재디자인

**Files:**
- Modify: `css/teacher.css`(토큰 기반 재작성), `teacher.html`(헤더에 브랜드 표시만 필요 시)
- Test: 기존 `tests/e2e/teacher-*.test.js`(선택자 유지 → 그대로 통과해야 함)

**Interfaces:**
- Consumes: Task 1 토큰. 기존 DOM id·클래스(`.card`, `.primary`, `.chips`, `.is-selected`, `.list`, `.is-live`, `.tabs`, `.is-active`, `.error`, `.ok`, `.hint`)를 그대로 쓴다.

모양: 밝은 바탕(`--ui-bg`), 흰 카드(`--radius-lg`, 옅은 그림자), 로즈 주 버튼, 선택된 반 칩과 활성 탭은 로즈 채움, 진행 중 호출은 로즈 옅은 배경, 헤더 왼쪽에 로즈 점 + "학급 대시보드".

- [ ] **Step 1: 기준 확인** — `npm run test:e2e` → PASS(바꾸기 전)
- [ ] **Step 2: teacher.css 재작성**
- [ ] **Step 3: 통과 확인** — `npm test && npm run test:rules && npm run test:e2e` → PASS
- [ ] **Step 4: 스크린샷 확인** — 호출 탭, 우리 반 탭, 관리 탭(1280 폭)
- [ ] **Step 5: Commit** — `style: teacher page in the shared design`
