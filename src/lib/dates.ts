/** Whole-day arithmetic on ISO calendar dates (YYYY-MM-DD). No times, no timezones. */

export type Region = "in" | "uk" | "us";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isValidDate(year: number, month: number, day: number): boolean {
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month) && year >= 1900;
}

function toIso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isIsoDate(value: string): boolean {
  const m = ISO.exec(value);
  return !!m && isValidDate(Number(m[1]), Number(m[2]), Number(m[3]));
}

function toDayNumber(iso: string): number {
  const m = ISO.exec(iso);
  if (!m) throw new RangeError(`Not an ISO date: ${iso}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS;
}

function fromDayNumber(n: number): string {
  const d = new Date(n * DAY_MS);
  return toIso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function addDays(iso: string, days: number): string {
  return fromDayNumber(toDayNumber(iso) + days);
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function diffDays(from: string, to: string): number {
  return toDayNumber(to) - toDayNumber(from);
}

const EPOCH_2020 = toDayNumber("2020-01-01");

export function toDays2020(iso: string): number {
  return toDayNumber(iso) - EPOCH_2020;
}

export function fromDays2020(n: number): string {
  return fromDayNumber(n + EPOCH_2020);
}

/** Today's calendar date in an IANA timezone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function weekday(iso: string): string {
  return WEEKDAYS[(toDayNumber(iso) + 4) % 7] ?? "";
}

/** "12 Mar 2027": unambiguous in every locale. */
export function formatLong(iso: string): string {
  const m = ISO.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/** "Fri 13 Dec" */
export function formatShort(iso: string): string {
  const m = ISO.exec(iso);
  if (!m) return iso;
  return `${weekday(iso)} ${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}`;
}

export type ParsedDate = { iso: string; display: string };

/**
 * Parses a typed date. UK is day-first, US is month-first.
 * Accepts "12/03/2027", "12-3-27", "12.03.2027", "12 Mar 2027" and ISO.
 */
export function parseTypedDate(input: string, region: Region, today: string): ParsedDate | null {
  const text = input.trim();
  const named = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{2}|\d{4})$/.exec(text);
  const iso = ISO.exec(text);
  const numeric = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{2}|\d{4})$/.exec(text);
  let y: number;
  let m: number;
  let d: number;
  if (iso) {
    [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (named) {
    const idx = MONTHS.findIndex((n) => named[2]?.toLowerCase().startsWith(n.toLowerCase()));
    if (idx < 0) return null;
    [d, m, y] = [Number(named[1]), idx + 1, expandYear(named[3] ?? "", today)];
  } else if (numeric) {
    const a = Number(numeric[1]);
    const b = Number(numeric[2]);
    [d, m] = region === "us" ? [b, a] : [a, b];
    y = expandYear(numeric[3] ?? "", today);
  } else {
    return null;
  }
  if (!isValidDate(y, m, d)) return null;
  const out = toIso(y, m, d);
  return { iso: out, display: formatLong(out) };
}

function expandYear(text: string, today: string): number {
  return text.length === 4 ? Number(text) : resolveTwoDigitYear(Number(text), today);
}

/** The century that puts a two-digit year closest to today. */
export function resolveTwoDigitYear(yy: number, today: string): number {
  const year = Number(today.slice(0, 4));
  const century = Math.floor(year / 100) * 100;
  return [century - 100, century, century + 100]
    .map((c) => c + yy)
    .reduce((best, y) => (Math.abs(y - year) < Math.abs(best - year) ? y : best));
}

/** GS1 YYMMDD. Day 00 means the last day of the month. */
export function parseGs1Date(yymmdd: string, today: string): string | null {
  if (!/^\d{6}$/.test(yymmdd)) return null;
  const year = resolveTwoDigitYear(Number(yymmdd.slice(0, 2)), today);
  const month = Number(yymmdd.slice(2, 4));
  const dayRaw = Number(yymmdd.slice(4, 6));
  if (month < 1 || month > 12) return null;
  const day = dayRaw === 0 ? daysInMonth(year, month) : dayRaw;
  return isValidDate(year, month, day) ? toIso(year, month, day) : null;
}
