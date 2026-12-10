import { addDays } from "./dates";
import { dateTypeLabel } from "./sellable";
import type { CategoryId, DateType, Region } from "./types";

export type CalendarItem = {
  name: string;
  qty: number;
  expiry: string;
  dateType: DateType;
  category: CategoryId;
};

export type CalendarEvent = {
  uid: string;
  date: string;
  summary: string;
  description: string;
  morningAlarm: boolean;
};

const SAME_DAY_ALARM: CategoryId[] = ["produce", "bakery"];

const compact = (iso: string) => iso.replaceAll("-", "");

function escapeText(text: string): string {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll(";", ";")
    .replaceAll(",", "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Folds lines to 75 octets as RFC 5545 requires, never splitting a character. */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = enc.encode(ch).length;
    if (bytes + size > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

const stamp = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

export function buildEvents(txn: string, region: Region, items: CalendarItem[]): CalendarEvent[] {
  const byDate = new Map<string, CalendarItem[]>();
  for (const it of items) byDate.set(it.expiry, [...(byDate.get(it.expiry) ?? []), it]);
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => {
      const names = list.map((i) => (i.qty > 1 ? `${i.name} x${i.qty}` : i.name));
      const summary = `Use today: ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""}`;
      const description = [
        ...list.map((i) => `${i.name} x${i.qty} (${dateTypeLabel(i.dateType, region)} ${date})`),
        "",
        "Made by Sooner from your receipt. If an old reminder is still in your calendar, delete it.",
      ].join("\n");
      return {
        uid: `${txn}-${compact(date)}@sooner.app`,
        date,
        summary,
        description,
        morningAlarm: list.some((i) => SAME_DAY_ALARM.includes(i.category)),
      };
    });
}

/**
 * All-day events carry no timezone, so reminders fire in the shopper's own local time:
 * 9pm the evening before, and 9am on the day for fresh produce and bakery.
 */
/** Lead 1 is 9pm the evening before; longer leads fire at 9am that many days ahead. */
const leadTrigger = (days: number) => (days <= 1 ? "-PT3H" : `-P${days - 1}DT15H`);

export function buildIcs(
  events: CalendarEvent[],
  now: Date,
  sequence: number,
  leadDays = 1,
): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sooner//Receipt reminders//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${stamp(now)}`,
      `SEQUENCE:${sequence}`,
      `DTSTART;VALUE=DATE:${compact(e.date)}`,
      `DTEND;VALUE=DATE:${compact(addDays(e.date, 1))}`,
      `SUMMARY:${escapeText(e.summary)}`,
      `DESCRIPTION:${escapeText(e.description)}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${leadDays <= 1 ? "Use up tomorrow" : `Use up within ${leadDays} days`}`,
      `TRIGGER:${leadTrigger(leadDays)}`,
      "END:VALARM",
    );
    if (e.morningAlarm) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "DESCRIPTION:Use up today",
        "TRIGGER:PT9H",
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

export function googleCalendarUrl(e: CalendarEvent): string {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: e.summary,
    dates: `${compact(e.date)}/${compact(addDays(e.date, 1))}`,
    details: e.description,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
