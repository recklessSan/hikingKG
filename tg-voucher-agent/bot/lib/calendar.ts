import type { InlineKeyboard } from "./telegram.js";

const TZ = "Asia/Bangkok";
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function bangkokParts(date = new Date()): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: pick("year"), month: pick("month"), day: pick("day") };
}

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function parseMonthKey(key: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function parseDayKey(key: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const max = daysInMonth(year, month);
  if (month < 1 || month > 12 || day < 1 || day > max) return null;
  return { year, month, day };
}

export function formatVoucherDate(year: number, month: number, day: number): string {
  return `${day}/${month}/${year}`;
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function mondayIndex(year: number, month: number): number {
  const js = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return (js + 6) % 7;
}

export function calendarKeyboard(year: number, month: number): InlineKeyboard {
  const title = `${MONTHS[month - 1]} ${year}`;
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const rows: InlineKeyboard["inline_keyboard"] = [
    [{ text: title, callback_data: `v:cm:${monthKey(year, month)}` }],
    WEEKDAYS.map((d) => ({ text: d, callback_data: "v:noop" })),
  ];

  const first = mondayIndex(year, month);
  const dim = daysInMonth(year, month);
  let row: { text: string; callback_data: string }[] = [];
  for (let i = 0; i < first; i += 1) row.push({ text: " ", callback_data: "v:noop" });
  for (let day = 1; day <= dim; day += 1) {
    const iso = `${monthKey(year, month)}-${String(day).padStart(2, "0")}`;
    row.push({ text: String(day), callback_data: `v:cd:${iso}` });
    if (row.length === 7) {
      rows.push(row);
      row = [];
    }
  }
  if (row.length) {
    while (row.length < 7) row.push({ text: " ", callback_data: "v:noop" });
    rows.push(row);
  }

  rows.push([
    { text: "‹ Prev", callback_data: `v:cm:${monthKey(prev.year, prev.month)}` },
    { text: "Today", callback_data: "v:cd:today" },
    { text: "Next ›", callback_data: `v:cm:${monthKey(next.year, next.month)}` },
  ]);
  rows.push([{ text: "Cancel", callback_data: "v:cancel" }]);
  return { inline_keyboard: rows };
}
