import test from "node:test";
import assert from "node:assert/strict";
import {
  usageLevel, parseUsageInput, changeClass, isToday, remaining,
  safeUrl, seoulToday, normalizeThreads, normalizeFiles, validateExtracted, validateNews,
} from "./logic.mjs";

test("usageLevel: 70 미만은 ok", () => {
  assert.equal(usageLevel(69.9), "ok");
});
test("usageLevel: 70 이상 90 미만은 warn", () => {
  assert.equal(usageLevel(70), "warn");
  assert.equal(usageLevel(89), "warn");
});
test("usageLevel: 90 이상은 danger", () => {
  assert.equal(usageLevel(90), "danger");
});

test("parseUsageInput: 숫자가 아니거나 비었거나 음수면 이전 값 유지", () => {
  assert.equal(parseUsageInput("abc", 40), 40);
  assert.equal(parseUsageInput("-5", 40), 40);
  assert.equal(parseUsageInput("", 40), 40);
});
test("parseUsageInput: 100 초과는 100으로 제한", () => {
  assert.equal(parseUsageInput("120", 40), 100);
});
test("parseUsageInput: 소수 허용", () => {
  assert.equal(parseUsageInput("55.5", 40), 55.5);
});

test("changeClass: 상승/하락/0", () => {
  assert.equal(changeClass(1.2), "up");
  assert.equal(changeClass(-0.3), "down");
  assert.equal(changeClass(0), "flat");
});

test("isToday: 서울 기준 날짜 비교", () => {
  const now = new Date("2026-12-15T03:00:00Z");
  assert.equal(isToday("2026-12-14T16:00:00Z", now), true); // 서울 12/15 01:00
  assert.equal(isToday("2026-12-14T14:59:00Z", now), false); // 서울 12/14 23:59
});

test("remaining: 체크 안 된 개수", () => {
  assert.equal(remaining([{ id: "a" }, { id: "b" }], new Set(["a"])), 1);
  assert.equal(remaining([], new Set()), 0);
});

test("safeUrl: https만 허용", () => {
  assert.equal(safeUrl("https://a.com/x"), "https://a.com/x");
  assert.equal(safeUrl("http://a.com"), "");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl(""), "");
  assert.equal(safeUrl(42), "");
});

test("seoulToday: 서울 기준 yyyy-mm-dd", () => {
  assert.equal(seoulToday(new Date("2026-12-14T16:00:00Z")), "2026-12-15");
});

test("normalizeThreads: 스레드를 후보로 변환", () => {
  const out = normalizeThreads({
    threads: [{ id: "t1", subject: "견적 회신 요청", snippet: "내일까지 부탁", viewUrl: "https://mail.google.com/x", messages: [{ date: "2026-12-15T01:00:00Z" }] }],
  });
  assert.deepEqual(out, [{
    id: "gmail:t1", source: "gmail", title: "견적 회신 요청", text: "견적 회신 요청 내일까지 부탁",
    url: "https://mail.google.com/x", date: "2026-12-15T01:00:00Z",
  }]);
});
test("normalizeThreads: 비었거나 모양이 달라도 빈 배열", () => {
  assert.deepEqual(normalizeThreads({}), []);
  assert.deepEqual(normalizeThreads(null), []);
  assert.deepEqual(normalizeThreads("text"), []);
});

test("normalizeFiles: 파일을 후보로 변환(title 없으면 name)", () => {
  const out = normalizeFiles({ files: [{ id: "f1", name: "주간보고", viewUrl: "https://docs.google.com/d/f1", modifiedTime: "2026-12-15T02:00:00Z" }] });
  assert.deepEqual(out, [{
    id: "drive:f1", source: "drive", title: "주간보고", text: "주간보고",
    url: "https://docs.google.com/d/f1", date: "2026-12-15T02:00:00Z",
  }]);
  assert.deepEqual(normalizeFiles(undefined), []);
});

test("validateExtracted: 후보에 없는 id·중복 제거, 출처와 https 링크는 후보에서 가져옴", () => {
  const cands = [
    { id: "gmail:t1", source: "gmail", url: "https://m/1" },
    { id: "drive:f1", source: "drive", url: "http://bad" },
  ];
  const raw = [
    { id: "gmail:t1", title: " 견적 회신 " },
    { id: "x", title: "없는 id" },
    { id: "drive:f1", title: "주간보고 검토" },
    { id: "gmail:t1", title: "중복" },
    { id: "drive:f1" },
  ];
  assert.deepEqual(validateExtracted(raw, cands), [
    { id: "gmail:t1", title: "견적 회신", source: "gmail", url: "https://m/1" },
    { id: "drive:f1", title: "주간보고 검토", source: "drive", url: "" },
  ]);
  assert.equal(validateExtracted("nope", cands), null); // 배열이 아니면 쓸 수 없는 답
});
test("validateExtracted: 정직한 빈 배열은 []", () => {
  assert.deepEqual(validateExtracted([], [{ id: "gmail:t1", source: "gmail", url: "" }]), []);
});
test("validateExtracted: 값이 있는데 하나도 유효하지 않으면 null", () => {
  assert.equal(validateExtracted([{ id: "가짜", title: "가짜 일" }], [{ id: "gmail:t1", source: "gmail", url: "" }]), null);
});
test("validateExtracted: 최대 8개", () => {
  const cands = Array.from({ length: 12 }, (_, i) => ({ id: "gmail:" + i, source: "gmail", url: "" }));
  const raw = cands.map((c) => ({ id: c.id, title: "일" + c.id }));
  assert.equal(validateExtracted(raw, cands).length, 8);
});

test("validateNews: https 링크 있는 기사만 최대 2개", () => {
  const raw = { items: [
    { title: "A", url: "https://n.com/1", source: "한겨레" },
    { title: "B", url: "http://bad", source: "x" },
    { title: "C", url: "https://n.com/3" },
    { title: "D", url: "https://n.com/4" },
  ] };
  assert.deepEqual(validateNews(raw, "hr"), [
    { title: "A", url: "https://n.com/1", source: "한겨레" },
    { title: "C", url: "https://n.com/3", source: "" },
  ]);
});
test("validateNews: 등락률은 주식 탭에서만, 숫자 문자열도 변환", () => {
  const raw = [{ title: "코스피", url: "https://n.com/s", change: "1.5" }];
  assert.equal(validateNews(raw, "stock")[0].change, 1.5);
  assert.equal("change" in validateNews(raw, "hr")[0], false);
  assert.equal("change" in validateNews([{ title: "x", url: "https://n.com/s", change: "abc" }], "stock")[0], false);
});

test("validateNews: '+1.2%' 같은 문자열 등락률도 숫자로", () => {
  assert.equal(validateNews([{ title: "a", url: "https://n.com/a", change: "+1.2%" }], "stock")[0].change, 1.2);
  assert.equal(validateNews([{ title: "a", url: "https://n.com/a", change: "-0.5 %" }], "stock")[0].change, -0.5);
});
test("validateNews: change가 null이면 등락률 없음(0으로 만들지 않음)", () => {
  assert.equal("change" in validateNews([{ title: "a", url: "https://n.com/a", change: null }], "stock")[0], false);
});
