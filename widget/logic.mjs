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
