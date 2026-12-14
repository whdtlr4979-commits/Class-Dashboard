# 학급 대시보드 설치 안내

처음 한 번만 하면 됩니다. 30분 정도 걸려요. 순서대로 따라 해 주세요.

준비물: 학교에서 쓰는 **구글 계정** 하나 (관리자 계정이 됩니다)

---

## 1. 학교망에서 접속되는지 확인하기

학교 PC(교실 PC 한 대, 교무실 PC 한 대)의 브라우저에서 아래 주소를 하나씩 열어 보세요. "페이지를 찾을 수 없음"이나 구글 오류 화면이 나오는 것은 괜찮아요. **"차단된 사이트"처럼 학교 보안 프로그램이 막는 화면**이 나오면 정보부에 허용을 요청해야 해요.

- `https://whdtlr4979-commits.github.io`
- `https://www.gstatic.com`
- `https://firestore.googleapis.com`
- `https://identitytoolkit.googleapis.com`
- `https://securetoken.googleapis.com`
- `https://apis.google.com`
- `https://<프로젝트 ID>.firebaseapp.com` (3단계에서 프로젝트를 만든 뒤 확인)

> 운영을 시작하기 전에 **정보부장 선생님께 한 번 확인**을 받아 주세요. 학생 명단은 저장하지 않지만, 호출할 때 입력한 번호·이름이 호출이 떠 있는 동안 잠시 저장돼요. 또 TV는 로그인 없이 화면을 보여주기 때문에, 개발자 도구를 다룰 줄 아는 사람이라면 떠 있는 호출을 읽거나 '확인' 처리할 수 있어요(공지·시간표·교사 정보는 바꿀 수 없어요).

## 2. Firebase 프로젝트 만들기

1. <https://console.firebase.google.com> 에 구글 계정으로 들어갑니다.
2. **프로젝트 만들기**를 누르고 이름을 정합니다 (예: `our-school-dashboard`).
3. **Google 애널리틱스는 끕니다.** (필요 없어요)
4. 요금제는 기본값인 **Spark(무료)** 그대로 둡니다. 10개 반이 써도 무료 한도 안에 충분히 들어가요.

## 3. Firestore(데이터베이스) 만들기

1. 왼쪽 메뉴 **빌드 → Firestore Database → 데이터베이스 만들기**
2. 위치: **`asia-northeast3 (서울)`**
3. **프로덕션 모드**로 시작합니다.

## 4. 보안 규칙 넣기

1. Firestore 화면 위쪽의 **규칙** 탭을 엽니다.
2. 이 저장소의 [`firestore.rules`](../firestore.rules) 파일 내용을 **전부 복사해서** 기존 내용을 지우고 붙여 넣습니다.
3. **게시**를 누릅니다.

이 규칙 덕분에 학생이 주소를 알아내도 공지, 일정, 시간표를 바꿀 수 없어요.

> 이미 예전 규칙을 게시해 두었다면, 새 버전으로 바꿀 때마다 `firestore.rules`를 **다시 전부 복사해서 게시**해 주세요. 일정 기능은 새 규칙이 있어야 저장돼요.

## 5. 구글 로그인 켜기

1. 왼쪽 메뉴 **빌드 → Authentication → 시작하기**
2. **로그인 방법** 탭 → **Google** → 사용 설정 → 지원 이메일 선택 → 저장
3. **설정** 탭 → **승인된 도메인** → **도메인 추가** → `whdtlr4979-commits.github.io` 입력

## 6. 웹 앱 등록하고 설정값 붙여 넣기

1. 왼쪽 위 톱니바퀴 → **프로젝트 설정** → 아래쪽 **내 앱** → 웹(`</>`) 아이콘
2. 앱 닉네임을 적고 등록합니다. (Firebase 호스팅은 체크하지 않아요)
3. 화면에 나온 `firebaseConfig` 값 중 `apiKey`, `authDomain`, `projectId`, `appId` 네 개를 [`js/config.js`](../js/config.js)의 `REPLACE_ME` 자리에 붙여 넣고 커밋합니다.

```js
export const firebaseConfig = {
  apiKey: 'AIza...',
  authDomain: 'our-school-dashboard.firebaseapp.com',
  projectId: 'our-school-dashboard',
  appId: '1:1234:web:abcd',
};
```

> 이 값들은 공개되어도 괜찮아요. 웹페이지가 어느 Firebase 프로젝트에 연결할지 알려주는 주소일 뿐이고, 누가 무엇을 할 수 있는지는 4단계의 보안 규칙이 정해요.

## 7. 첫 관리자(나) 등록하기

교사 등록은 관리 화면에서 하지만, **첫 관리자 한 명은 직접** 넣어야 해요.

1. Firestore → **데이터** 탭 → **컬렉션 시작**
2. 컬렉션 ID: `teachers`
3. 문서 ID: **내 구글 이메일 (모두 소문자)** 예: `teacher.kim@school.kr`
4. 필드 세 개를 추가합니다.

| 필드 | 유형 | 값 |
|---|---|---|
| `name` | string | 내 이름 (예: 김선생) |
| `role` | string | `admin` |
| `homeroom` | null | (값 없음) |

## 8. GitHub Pages 켜기

1. GitHub 저장소 → **Settings → Pages**
2. Source: **Deploy from a branch**, Branch: **`main`**, 폴더: **`/ (root)`** → Save
3. 1~2분 뒤 아래 주소가 열립니다.
   - 교실 TV: `https://whdtlr4979-commits.github.io/Class-Dashboard/`
   - 교사 화면: `https://whdtlr4979-commits.github.io/Class-Dashboard/teacher.html`

## 9. 교사 화면에서 기본 정보 입력하기

교사 화면에 7단계의 계정으로 로그인하면 **관리** 탭이 보여요.

1. **교시 시각**: 1교시부터 차례로 시작·종료 시각을 입력하고 저장합니다.
2. **반 목록**: 반 번호(`1`~`10`)와 표시 이름(예: `2학년 3반`)을 추가합니다.
3. **교사 등록**: 선생님들의 구글 이메일, 이름, 역할을 등록합니다. 담임 선생님은 담임 반을 골라 주세요.
4. 담임 선생님들은 각자 로그인해서 **우리 반** 탭에서 시간표를 입력합니다.

**일정 넣기**: TV 달력에 보일 일정은 교사 화면에서 공지처럼 올려요. 관리자는 **관리** 탭의 "전체 학사일정" 카드에서 10개 반 모두에 보이는 일정(시험, 방학식 등)을, 담임 선생님은 **우리 반** 탭의 "우리 반 일정" 카드에서 자기 반에만 보이는 일정을 올립니다. 제목과 시작일을 적고, 하루짜리면 종료일은 비워 두세요(기간은 최대 1년). TV 위쪽에는 시작일이 오늘에 가장 가까운 일정이 "오늘 · D-5 · 진행 중"으로 나와요. 이번 달에 이미 지난 일정은 달력에 흐리게 남고(위쪽 D-day에는 아직 안 끝난 일정만 나와요), 잘못 올린 일정은 목록에서 삭제할 수 있어요.

## 10. 교실 TV 설정

1. 교실 PC 브라우저(크롬 또는 엣지)에서 교실 TV 주소를 엽니다.
2. 처음 한 번 **반을 고르면** 그 PC가 기억해요.
3. **F11**을 눌러 전체 화면으로 둡니다.
4. 반을 잘못 골랐으면 화면 오른쪽 아래 아주 작은 **⚙** 버튼을 눌러 다시 고를 수 있어요.

(선택) PC를 켤 때 자동으로 열리게 하려면, 윈도우 시작 프로그램 폴더(`Win + R` → `shell:startup`)에 브라우저 바로가기를 만들고 대상 끝에 ` --start-fullscreen "https://whdtlr4979-commits.github.io/Class-Dashboard/"`를 붙이세요.

## (선택) API 키를 우리 사이트에서만 쓰게 제한하기

`js/config.js`의 `apiKey`는 공개돼도 괜찮지만(6단계 참고), 다른 사이트가 이 키를 가져다 쓰지 못하게 막아 두면 더 안심이에요. 코드는 바꾸지 않아도 되고, 8단계(GitHub Pages)를 마친 뒤에 하세요.

1. <https://console.cloud.google.com/apis/credentials> 에 Firebase를 만든 구글 계정으로 들어갑니다.
2. 화면 위쪽 프로젝트 선택 칸에서 이 대시보드의 Firebase 프로젝트(`js/config.js`의 `projectId`)를 고릅니다.
3. **API 키** 목록에서 **Browser key (auto created by Firebase)** 를 누릅니다. 오른쪽 **키 표시**로 보이는 값이 `js/config.js`의 `apiKey`와 같은지 확인하세요.
4. **애플리케이션 제한사항** → **웹사이트**를 고르고, **웹사이트 제한사항**에 아래 두 줄을 추가합니다.
   - `https://whdtlr4979-commits.github.io/*`
   - `https://<authDomain>/*` — `js/config.js`의 `authDomain` 값(예: `https://our-school-dashboard.firebaseapp.com/*`). 구글 로그인 창이 이 주소에서 열리기 때문에 꼭 넣어야 해요.
5. **API 제한사항**은 그대로 둡니다. (Firebase가 알맞게 정해 둔 값이라, 잘못 바꾸면 대시보드가 멈춰요)
6. **저장**을 누르고 5분쯤 기다린 뒤 확인합니다.
   - 교실 TV 화면에 시간표와 공지가 나오는지
   - 교사 화면에서 구글 로그인이 되는지

둘 중 하나라도 안 되면 3번 화면에서 **애플리케이션 제한사항**을 **없음**으로 되돌리고 저장하세요. 바로 예전처럼 동작해요.

## 사용할 때 기억할 점

- 호출, 공지, 일정에는 **민감한 내용(사유, 학생 이름 등)을 적지 마세요.** TV는 로그인 없이 화면을 보여주기 때문에, 호출이 떠 있는 동안에는 그 내용을 누구나 읽을 수 있어요.
- 호출은 교실에서 [확인]을 누르거나 보낸 선생님이 취소하면 **그 즉시** 학생 칸과 메시지가 지워져요.
- 다음 쉬는 시간이 끝나 **자동으로 끝난 호출**은, 그 반 TV나 교사 화면이 켜져 있으면 바로 지워져요. 둘 다 꺼져 있었다면 **다음에 어느 선생님이든 교사 화면을 열 때** 지워져요. 지난 날짜의 호출 기록도 그때 함께 정리돼요.
- 수업 중 전자칠판에 다른 화면을 띄우고 있으면 호출은 대시보드로 돌아왔을 때 보여요. 급하면 보낸 호출 목록의 "확인 안 됨"을 보고 다른 방법으로 연락해 주세요.

---

## 개발자용

```bash
npm install
npm test             # 단위 테스트
npm run test:rules   # 보안 규칙 테스트 (Firestore 에뮬레이터, Java 11 이상 필요)
npm run test:e2e     # 브라우저 E2E 테스트 (에뮬레이터 + Playwright)
```

로컬에서 직접 보려면 에뮬레이터를 띄운 뒤(`npx firebase emulators:start --only firestore,auth --project demo-class-dashboard`) 아무 정적 서버로 저장소를 열고 주소 끝에 `?emulator=1`을 붙이세요.
