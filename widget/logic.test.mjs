import test from "node:test";
import assert from "node:assert/strict";
import { usageLevel, parseUsageInput, changeClass, isToday, remaining } from "./logic.mjs";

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
