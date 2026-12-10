import { describe, expect, it } from "vitest";
import { buildEvents, buildIcs, googleCalendarUrl } from "@/lib/ics";

const items = [
  {
    name: "Whole milk 2L",
    qty: 2,
    expiry: "2026-12-13",
    dateType: "use_by" as const,
    category: "dairy" as const,
  },
  {
    name: "Sourdough, sliced",
    qty: 1,
    expiry: "2026-12-13",
    dateType: "best_before" as const,
    category: "bakery" as const,
  },
  {
    name: "Cheddar; mature",
    qty: 1,
    expiry: "2026-12-20",
    dateType: "best_before" as const,
    category: "dairy" as const,
  },
];
const NOW = new Date("2026-12-09T10:00:00Z");

describe("ics", () => {
  const events = buildEvents("AB23CD45", "uk", items);

  it("makes one event per expiry date with stable UIDs", () => {
    expect(events.map((e) => e.uid)).toEqual([
      "AB23CD45-20261213@sooner.app",
      "AB23CD45-20261220@sooner.app",
    ]);
    expect(events[0]?.morningAlarm).toBe(true);
    expect(events[1]?.morningAlarm).toBe(false);
  });

  it("matches the golden file", () => {
    expect(buildIcs(events.slice(0, 1), NOW, 7)).toBe(
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Sooner//Receipt reminders//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        "UID:AB23CD45-20261213@sooner.app",
        "DTSTAMP:20261209T100000Z",
        "SEQUENCE:7",
        "DTSTART;VALUE=DATE:20261213",
        "DTEND;VALUE=DATE:20261214",
        "SUMMARY:Use today: Whole milk 2L x2\\, Sourdough\\, sliced",
        "DESCRIPTION:Whole milk 2L x2 (Use by 2026-12-13)\\nSourdough\\, sliced x1 (Be",
        " st before 2026-12-13)\\n\\nMade by Sooner from your receipt. If an old remin",
        " der is still in your calendar\\, delete it.",
        "TRANSP:TRANSPARENT",
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "DESCRIPTION:Use up tomorrow",
        "TRIGGER:-PT3H",
        "END:VALARM",
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "DESCRIPTION:Use up today",
        "TRIGGER:PT9H",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
        "",
      ].join("\r\n"),
    );
  });

  it("escapes special characters and keeps lines within 75 octets", () => {
    const ics = buildIcs(events, NOW, 1);
    expect(ics).toContain("Cheddar; mature");
    for (const line of ics.split("\r\n"))
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it("builds a Google Calendar fallback link", () => {
    const url = new URL(googleCalendarUrl(events[0] as NonNullable<(typeof events)[0]>));
    expect(url.searchParams.get("dates")).toBe("20261213/20261214");
  });

  it("moves the first reminder earlier when asked", () => {
    const events = buildEvents("T1", "in", [
      { name: "Curd", qty: 1, expiry: "2026-12-12", dateType: "use_by", category: "dairy" },
    ]);
    expect(buildIcs(events, NOW, 1)).toContain("TRIGGER:-PT3H");
    expect(buildIcs(events, NOW, 1, 3)).toContain("TRIGGER:-P2DT15H");
    expect(buildIcs(events, NOW, 1, 3)).toContain("Use up within 3 days");
  });
});
