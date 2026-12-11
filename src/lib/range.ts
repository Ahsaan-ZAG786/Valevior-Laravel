// Dashboard date ranges. Day boundaries are UTC for now; the store time zone becomes a setting later.
export const RANGES = {
  today: "Today", yesterday: "Yesterday", "7d": "Last 7 days", "30d": "Last 30 days", month: "This month", custom: "Custom range",
} as const;
export type RangeKey = keyof typeof RANGES;

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const endOfDay = (d: Date) => new Date(startOfDay(d).getTime() + DAY - 1);
const parse = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) ? new Date(s + "T00:00:00Z") : null);

export function resolveRange(key?: string, from?: string, to?: string, now = new Date()) {
  const today = startOfDay(now);
  let k: RangeKey = key && key in RANGES ? (key as RangeKey) : "30d";
  let start = new Date(today.getTime() - 29 * DAY), end = endOfDay(now);
  if (k === "today") start = today;
  else if (k === "yesterday") { start = new Date(today.getTime() - DAY); end = endOfDay(start); }
  else if (k === "7d") start = new Date(today.getTime() - 6 * DAY);
  else if (k === "month") start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  else if (k === "custom") {
    const a = parse(from), b = parse(to);
    if (a && b && a <= b && b.getTime() - a.getTime() <= 366 * DAY) { start = a; end = endOfDay(b); }
    else k = "30d"; // invalid custom range falls back safely
  }
  const days = Math.round((startOfDay(end).getTime() - start.getTime()) / DAY) + 1;
  return { key: k, start, end, days };
}

export const dayKey = (d: Date) => d.toISOString().slice(0, 10);
