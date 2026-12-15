// 가짜 window.claude 를 주입해 dist/index.html 의 데이터 연결·예외 처리를 확인한다.
// 실행: node widget/build.mjs && node widget/e2e.mjs   (Playwright 필요)
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const page_url = "file://" + join(dirname(fileURLToPath(import.meta.url)), "dist", "index.html");

// 페이지 안에서 실행되는 가짜 claude. cfg 는 JSON 으로 넘어온다.
function installMock(cfg) {
  const now = new Date().toISOString();
  const mem = {};
  window.__sets = [];
  const resolve = (v) => {
    if (v && v.error) { const e = new Error("x"); e.code = v.error; throw e; }
    return { payload: v };
  };
  const fill = (v) => JSON.parse(JSON.stringify(v).replaceAll("__NOW__", now));
  window.claude = {
    use: async (name) => {
      if (cfg.noClaude) return null;
      if (name === "mcp") {
        return {
          callTool: async (server) => resolve(fill(server === "Gmail" ? cfg.gmail : cfg.drive)),
        };
      }
      if (name === "sample") {
        return {
          limits: async () => ({ webSearch: true }),
          json: async (prompt, opts) => {
            if (opts && opts.webSearch) {
              if (cfg.newsFail) { const e = new Error("x"); e.code = cfg.newsFail; throw e; }
              const key = prompt.includes("증시") ? "stock" : prompt.includes("할인") ? "deal" : "hr";
              return { items: cfg.news[key] };
            }
            const m = prompt.match(/후보: (\[.*\])/s);
            return JSON.parse(m[1]).map((c) => ({ id: c.id, title: "할 일 " + c.id }));
          },
        };
      }
      if (name === "db") {
        return {
          doc: (path) => ({
            get: async () => ({ exists: path in mem, data: () => mem[path] }),
            set: async (d) => { mem[path] = d; window.__sets.push([path, d]); },
          }),
        };
      }
      if (name === "user") return { id: async () => "u1" };
      return null;
    },
  };
}

const art = (n) => ({ title: "기사 " + n, url: "https://news.example.com/" + n, source: "샘플일보" });
const base = {
  gmail: { threads: [
    { id: "a", subject: "견적 회신 요청", snippet: "오늘까지", viewUrl: "https://mail.google.com/a", date: "__NOW__" },
    { id: "b", subject: "회의록 확인", snippet: "검토", viewUrl: "https://mail.google.com/b", date: "__NOW__" },
  ] },
  drive: { files: [{ id: "f", name: "주간보고", viewUrl: "https://docs.google.com/f", modifiedTime: "__NOW__" }] },
  news: { hr: [art(1), art(2)], deal: [art(3), art(4)], stock: [{ ...art(5), change: 1.84 }, { ...art(6), change: -0.92 }] },
};

let failed = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  → " + detail}`);
  if (!ok) failed++;
}

async function open(browser, cfg) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(installMock, cfg);
  await page.goto(page_url);
  await page.waitForFunction(() => !document.querySelector("#tasks-body .loading") && !document.querySelector("#news-body .loading"));
  return { page, errors };
}
const text = (page, sel) => page.locator(sel).first().innerText();

const browser = await chromium.launch();

{ // 정상: 할 일 3개, 챗 안내, 뉴스 링크, 체크 저장
  const { page, errors } = await open(browser, base);
  check("할 일 3개를 보여준다", (await page.locator(".task").count()) === 3);
  check("남은 개수 3", (await text(page, "#remain")) === "3");
  check("구글챗 미연결 안내를 보여준다", (await text(page, "#tasks-body")).includes("구글챗은 연결되어 있지 않아"));
  check("출처 색 클래스(gmail/drive)", (await page.locator(".task.src-gmail").count()) === 2 && (await page.locator(".task.src-drive").count()) === 1);
  check("뉴스 2건, 원문 링크 https", (await page.locator("#news-body a[href^='https://news.example.com/']").count()) === 2);
  await page.locator(".task").first().click();
  check("탭하면 체크되고 남은 개수 2", (await page.locator(".task").first().getAttribute("aria-checked")) === "true" && (await text(page, "#remain")) === "2");
  const sets = await page.evaluate(() => window.__sets);
  check("체크 상태를 개인 경로에 저장", sets.some(([p, d]) => /^data\/users\/u1\/checked-\d{4}-\d{2}-\d{2}$/.test(p) && d.ids.length === 1), JSON.stringify(sets));
  check("스크립트 오류 없음", errors.length === 0, errors.join("|"));
  await page.close();
}

{ // Review Focus 1: 할 일 0개
  const { page } = await open(browser, { ...base, gmail: { threads: [] }, drive: { files: [] } });
  check("할 일 0개: '오늘 할 일 없음' + 남은 0", (await text(page, "#tasks-body")).includes("오늘 할 일 없음") && (await text(page, "#remain")) === "0");
  check("할 일 0개여도 챗 안내 유지", (await text(page, "#tasks-body")).includes("구글챗"));
  await page.close();
}

{ // 어제 메일은 제외
  const old = new Date(Date.now() - 3 * 86400000).toISOString();
  const { page } = await open(browser, { ...base, gmail: { threads: [{ id: "o", subject: "지난 메일", viewUrl: "https://m/o", date: old }] }, drive: { files: [] } });
  check("오늘이 아닌 메일은 제외", (await page.locator(".task").count()) === 0);
  await page.close();
}

{ // Review Focus 3: 주식 색 (상승 빨강/하락 파랑/0 회색)
  const { page } = await open(browser, base);
  await page.getByRole("button", { name: "주식", exact: true }).click();
  await page.waitForSelector(".change");
  const colors = await page.evaluate(() => [...document.querySelectorAll(".change")].map((e) => [e.className, getComputedStyle(e).color]));
  check("상승은 빨강(up)", colors[0][0].includes("up") && colors[0][1] === "rgb(229, 56, 59)", JSON.stringify(colors));
  check("하락은 파랑(down)", colors[1][0].includes("down") && colors[1][1] === "rgb(37, 99, 235)", JSON.stringify(colors));
  await page.close();
  const z = await open(browser, { ...base, news: { ...base.news, stock: [{ ...art(7), change: 0 }, { ...art(8), change: -0.1 }] } });
  await z.page.getByRole("button", { name: "주식", exact: true }).click();
  await z.page.waitForSelector(".change");
  const flat = await z.page.evaluate(() => [...document.querySelectorAll(".change")].map((e) => [e.className, getComputedStyle(e).color]));
  check("등락률 0은 회색(flat)", flat[0][0].includes("flat") && flat[0][1] === "rgb(107, 114, 128)", JSON.stringify(flat));
  await z.page.close();
}

{ // Review Focus 4: 사용량 입력 검증과 색 단계
  const { page } = await open(browser, base);
  const open_ = async () => { await page.click("#usage-edit"); };
  await open_();
  await page.fill("#in-pct", "abc");
  await page.click("#usage-form button[type=submit]");
  check("숫자 아님: 거부하고 안내, 값 유지", (await text(page, "#in-msg")).length > 0 && (await text(page, "#usage-pct")) === "0");
  await page.fill("#in-pct", "");
  await page.click("#usage-form button[type=submit]");
  check("빈 값: 거부", (await text(page, "#in-msg")).length > 0 && (await text(page, "#usage-pct")) === "0");
  await page.fill("#in-pct", "-5");
  await page.click("#usage-form button[type=submit]");
  check("음수: 거부", (await text(page, "#in-msg")).length > 0 && (await text(page, "#usage-pct")) === "0");
  await page.fill("#in-pct", "120");
  await page.click("#usage-form button[type=submit]");
  check("120은 100으로 저장, 빨강 단계", (await text(page, "#usage-pct")) === "100" && (await page.getAttribute("#usage", "class")).includes("danger"));
  await open_();
  await page.fill("#in-pct", "74.5");
  await page.fill("#in-reset", "오늘 오후 6:00");
  await page.click("#usage-form button[type=submit]");
  check("74.5는 주황 단계, 초기화 시각 표시", (await text(page, "#usage-pct")) === "74.5" && (await page.getAttribute("#usage", "class")).includes("warn") && (await text(page, "#usage-reset")) === "오늘 오후 6:00");
  const sets = await page.evaluate(() => window.__sets);
  check("사용량 저장", sets.some(([p, d]) => p === "data/users/u1/usage" && d.pct === 74.5), JSON.stringify(sets));
  await page.close();
}

{ // Review Focus 5: 연결 실패는 해당 카드에만
  const { page } = await open(browser, { ...base, gmail: { error: "needs_reauth" }, drive: { error: "needs_reauth" } });
  check("할 일 카드에만 오류와 다시 시도", (await text(page, "#tasks-body")).includes("다시 해 주세요") && (await page.locator("#tasks-body .retry").count()) === 1);
  check("뉴스 카드는 정상", (await page.locator("#news-body a").count()) === 2);
  await page.close();
  const n = await open(browser, { ...base, newsFail: "rate_limited" });
  check("뉴스 실패: 뉴스 카드에만 오류와 다시 시도", (await n.page.locator("#news-body .retry").count()) === 1 && (await n.page.locator(".task").count()) === 3);
  await n.page.close();
  const p = await open(browser, { ...base, gmail: { error: "server_not_connected" } });
  check("한쪽만 실패하면 나머지로 계속, 안내 표시", (await p.page.locator(".task").count()) === 1 && (await text(p.page, "#tasks-body")).includes("Gmail"));
  await p.page.close();
}

{ // claude 환경이 없을 때(파일로 직접 열기)
  const { page, errors } = await open(browser, { noClaude: true });
  check("claude 없음: 오류 문구, 스크립트 오류 없음", (await text(page, "#tasks-body")).includes("claude.ai") && errors.length === 0, errors.join("|"));
  await page.close();
}

await browser.close();
console.log(failed === 0 ? "\n모든 확인 통과" : `\n실패 ${failed}건`);
process.exit(failed === 0 ? 0 : 1);
