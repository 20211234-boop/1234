# 홈 화면 위젯 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 오늘의 할 일 / 주요 뉴스 / 클로드 사용량 세 카드를 가진 폰용 Claude 페이지를 만들어 발행한다.

**Architecture:** 순수 판단 로직(`logic.mjs`)을 Node로 테스트하고, `build.mjs`가 이를 `template.html`에 인라인해 단일 `dist/index.html`을 만든다. 데이터(Gmail·드라이브 할 일, 체크 상태, 사용량 입력)는 페이지의 `mcp`·`artifact` 기능으로 가져오고 저장한다. 발행 후 사용자가 홈 화면 바로가기로 추가한다.

**Tech Stack:** 바닐라 HTML/CSS/JS, Node `node:test`, Playwright(스크린샷 확인), claude-artifacts 발행 도구.

**Spec:** `docs/superpowers/specs/2026-12-15-home-widget-design.md`

## Global Constraints

- 카드 배경은 밝은 색, 핵심 숫자는 크게 (카드 3장, 세로 배치, 폰 폭 360~430px 기준).
- 할 일 출처는 색 점으로 구분: Gmail / 드라이브 / 구글챗. 탭하면 체크, 상태는 저장.
- 뉴스 탭 3개: `인사·노무`, `할인·생활`, `주식`. 탭당 헤드라인 2개, 누르면 기사 원문 링크로 이동.
- 주식 등락: 상승 빨강, 하락 파랑.
- 사용량: 70% 이상 주황, 90% 이상 빨강. 제한량과 초기화 시각 표시. 값은 직접 입력(저장).
- 구글챗 연결이 없으면 해당 출처는 빠지고 화면에 그 사실을 표시.
- "오늘"은 Asia/Seoul 기준.
- 한국어 UI. 커밋은 사용자가 요청할 때만 한다.

## Review Focus

- 오늘 처리할 일이 0개: 빈 카드가 아니라 "오늘 할 일 없음" 문구와 남은 0개 표시.
- 구글챗 미연결: 오류로 죽지 않고 "구글챗 연결 없음" 안내만 표시.
- 등락률이 정확히 0: 빨강·파랑이 아닌 중립 회색.
- 사용량 입력이 비었거나 0 미만·100 초과·숫자 아님: 거부하고 이전 값 유지(100 초과는 100으로 제한).
- 뉴스·연결 호출 실패: 해당 카드에만 오류와 "다시 시도" 버튼, 다른 카드는 정상 동작.

---

### Task 1: 판단 로직

**Files:**
- Create: `widget/logic.mjs`
- Test: `widget/logic.test.mjs`

**Interfaces:**
- Produces:
  - `usageLevel(pct: number): "ok" | "warn" | "danger"` (70 이상 warn, 90 이상 danger)
  - `parseUsageInput(raw: string, prev: number): number` (유효 0~100 정수/소수, 100 초과는 100, 그 외 무효는 `prev`)
  - `changeClass(change: number): "up" | "down" | "flat"`
  - `isToday(iso: string, now: Date): boolean` (Asia/Seoul 날짜 비교)
  - `remaining(tasks: {id: string}[], checked: Set<string>): number`

- [ ] **Step 1: 실패하는 테스트 작성** — `logic.test.mjs`에 테스트 이름과 단언:
  `usageLevel(69.9)==="ok"`, `usageLevel(70)==="warn"`, `usageLevel(89)==="warn"`, `usageLevel(90)==="danger"`;
  `parseUsageInput("abc",40)===40`, `parseUsageInput("-5",40)===40`, `parseUsageInput("",40)===40`, `parseUsageInput("120",40)===100`, `parseUsageInput("55.5",40)===55.5`;
  `changeClass(1.2)==="up"`, `changeClass(-0.3)==="down"`, `changeClass(0)==="flat"`;
  `isToday("2026-12-14T16:00:00Z", new Date("2026-12-15T03:00:00Z"))===true` (서울 12/15 01:00), `isToday("2026-12-14T14:59:00Z", ...)===false`;
  `remaining([{id:"a"},{id:"b"}], new Set(["a"]))===1`, 빈 배열은 0.
- [ ] **Step 2: 실패 확인** — Run: `node --test widget/logic.test.mjs` / Expected: FAIL (모듈 없음)
- [ ] **Step 3: `logic.mjs`에 위 5개 함수를 `export`로 구현** — 서울 날짜 비교는 `Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"})` 사용.
- [ ] **Step 4: 통과 확인** — Run: `node --test widget/logic.test.mjs` / Expected: all pass

### Task 2: 화면(정적 샘플 데이터)과 빌드

**Files:**
- Create: `widget/template.html`, `widget/build.mjs`
- Output: `widget/dist/index.html`

**Interfaces:**
- Consumes: Task 1의 5개 함수 (build가 `<!-- LOGIC -->` 자리에 `export` 제거 후 인라인)
- Produces: 렌더 함수 `renderTasks(tasks, checked, notices)`, `renderNews(tab, items, error)`, `renderUsage(pct, limitText, resetText)` — 모두 `template.html` 안에 있고 DOM을 갱신한다. 샘플 데이터로 먼저 동작.

- [ ] **Step 1: 스킬 적용** — CLAUDE.md 규칙에 따라 `frontend-design` 스킬을 불러와 시각 방향(밝은 카드, 큰 숫자, 출처 색 팔레트)을 정한다.
- [ ] **Step 2: `template.html` 작성** — 세 카드, 뉴스 탭 3개, 샘플 데이터. 색 규칙은 클래스 `up/down/flat`, `ok/warn/danger`로만 적용(로직 함수 결과를 클래스명으로 사용).
- [ ] **Step 3: `build.mjs` 작성** — `template.html`을 읽어 `logic.mjs`(export 제거)를 마커 위치에 넣고 `dist/index.html` 출력.
- [ ] **Step 4: 시각 확인** — Run: `node widget/build.mjs` 후 Playwright로 390×844 스크린샷 / Expected: 카드 3장, 큰 숫자, 샘플 주식 빨강·파랑, 사용량 색 단계가 보인다. 스크린샷을 직접 열어 확인.

### Task 3: 실제 데이터 연결

**Files:**
- Modify: `widget/template.html`

**Interfaces:**
- Consumes: Task 2의 렌더 함수, Task 1의 `isToday`·`parseUsageInput`·`remaining`
- Produces: `loadTasks(): Promise<{tasks, notices}>`, `loadNews(tab): Promise<items>`, 저장 키 `checked`(할 일 id 배열), `usage`(`{pct, limitText, resetText}`)

- [ ] **Step 1: 기능 문서 확인** — `describe_capabilities`로 `mcp`, `artifact`(저장) 사용법을 읽고 필요한 `declare_capabilities` 항목을 정한다.
- [ ] **Step 2: `loadTasks` 구현** — Gmail(오늘 받은·기한 표시된 메일)과 드라이브(오늘 수정·멘션된 파일)에서 `{id, title, source: "gmail"|"drive"|"chat", url}` 추출, `isToday`로 필터. 구글챗 도구가 없으면 `notices`에 "구글챗 연결 없음" 추가. 실패는 카드 오류 상태로 처리.
- [ ] **Step 3: 체크 상태 저장** — 탭 시 `checked` 토글 후 저장, 로드 시 복원, `remaining`로 남은 개수 갱신.
- [ ] **Step 4: `loadNews` 구현** — 탭별 헤드라인 2개와 원문 URL, 주식 탭은 등락률 포함. 방식은 페이지에서 Claude 호출(`sample`) 또는 가능한 검색 수단 중 동작하는 쪽으로 정하고 이유를 한 줄 남긴다. 실패 시 해당 카드 "다시 시도".
- [ ] **Step 5: 사용량 입력 UI** — 입력은 `parseUsageInput`을 거쳐 저장. 제한량·초기화 시각 텍스트도 입력/저장.
- [ ] **Step 6: 검증** — `node --test widget/logic.test.mjs` 통과, Playwright로 Review Focus 5개를 각각 재현(빈 할 일, 챗 없음, 등락 0, 사용량 "abc"/"120", 호출 실패) / Expected: 각 항목이 정의한 동작대로 표시.

### Task 4: 발행과 점검

**Files:**
- Publish: `widget/dist/index.html` (claude-artifacts)

- [ ] **Step 1: 발행 전 가이드 확인** — `guide`의 pages·design 항목을 읽는다.
- [ ] **Step 2: 점검** — `web-design-guidelines` 스킬로 `widget/template.html` 점검, 지적 사항 수정 후 다시 build.
- [ ] **Step 3: 발행 후 기능 선언** — `publish_files`로 발행, 이어서 Task 3 Step 1에서 정한 항목으로 `declare_capabilities`.
- [ ] **Step 4: 실사용 확인** — 발행된 페이지를 열어 할 일 로드·체크 유지·뉴스 링크·사용량 색 변화를 확인하고, 안 되는 항목은 그대로 보고한다.
- [ ] **Step 5: 사용자 안내** — 폰 크롬에서 열어 "홈 화면에 추가"하는 방법을 안내한다(진짜 위젯 아님 명시).
