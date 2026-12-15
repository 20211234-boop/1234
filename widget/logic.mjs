export function usageLevel(pct) {
  if (pct >= 90) return "danger";
  if (pct >= 70) return "warn";
  return "ok";
}

export function parseUsageInput(raw, prev) {
  const s = String(raw).trim();
  if (s === "") return prev;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return prev;
  return Math.min(n, 100);
}

export function changeClass(change) {
  if (change > 0) return "up";
  if (change < 0) return "down";
  return "flat";
}

const seoulDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

export function isToday(iso, now) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return seoulDay.format(d) === seoulDay.format(now);
}

export function remaining(tasks, checked) {
  return tasks.filter((t) => !checked.has(t.id)).length;
}

export function safeUrl(u) {
  return typeof u === "string" && u.startsWith("https://") ? u : "";
}

export function seoulToday(now) {
  return seoulDay.format(now);
}

function listOf(payload, key) {
  if (Array.isArray(payload)) return payload;
  return payload && Array.isArray(payload[key]) ? payload[key] : [];
}

export function normalizeThreads(payload) {
  return listOf(payload, "threads")
    .filter((t) => t && t.id != null)
    .map((t) => {
      const msgs = Array.isArray(t.messages) ? t.messages : [];
      const subject = t.subject || msgs[0]?.subject || "";
      const snippet = t.snippet || msgs[0]?.snippet || "";
      return {
        id: "gmail:" + t.id,
        source: "gmail",
        title: subject || snippet,
        text: [subject, snippet].filter(Boolean).join(" "),
        url: safeUrl(t.viewUrl),
        date: t.date || msgs[msgs.length - 1]?.date || "",
      };
    });
}

export function normalizeFiles(payload) {
  return listOf(payload, "files")
    .filter((f) => f && f.id != null)
    .map((f) => {
      const title = f.title || f.name || "";
      return {
        id: "drive:" + f.id,
        source: "drive",
        title,
        text: title,
        url: safeUrl(f.viewUrl || f.webViewLink || f.url),
        date: f.modifiedTime || f.modifiedDate || "",
      };
    });
}

// 배열이 아니거나, 값이 있는데 하나도 유효하지 않으면 쓸 수 없는 답이라 null.
// 정직한 빈 배열만 [] (오늘 할 일 없음).
export function validateExtracted(raw, candidates, max = 8) {
  if (!Array.isArray(raw)) return null;
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const seen = new Set();
  const out = [];
  for (const r of raw) {
    if (out.length >= max) break;
    const c = r && byId.get(r.id);
    const title = String((r && r.title) || "").trim().slice(0, 60);
    if (!c || !title || seen.has(c.id)) continue;
    seen.add(c.id);
    out.push({ id: c.id, title, source: c.source, url: safeUrl(c.url) });
  }
  return raw.length > 0 && out.length === 0 ? null : out;
}

function parseChange(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v !== "string") return undefined;
  const s = v.replace(/[%\s,+]/g, "");
  if (s === "") return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

export function validateNews(raw, tab) {
  const list = Array.isArray(raw) ? raw : raw && Array.isArray(raw.items) ? raw.items : [];
  const out = [];
  for (const r of list) {
    if (out.length >= 2) break;
    const title = String((r && r.title) || "").trim();
    const url = safeUrl(r && r.url);
    if (!title || !url) continue;
    const item = { title, url, source: String(r.source || "").trim() };
    const n = tab === "stock" ? parseChange(r.change) : undefined;
    if (n !== undefined) item.change = n;
    out.push(item);
  }
  return out;
}
