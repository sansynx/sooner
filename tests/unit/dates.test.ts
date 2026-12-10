import { describe, expect, it } from "vitest";
import {
  addDays,
  diffDays,
  formatLong,
  formatShort,
  fromDays2020,
  parseGs1Date,
  parseTypedDate,
  resolveTwoDigitYear,
  toDays2020,
  todayIn,
} from "@/lib/dates";

describe("whole-day arithmetic", () => {
  it("crosses leap day and year ends", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(diffDays("2028-02-28", "2028-03-01")).toBe(2);
    expect(diffDays("2027-03-01", "2027-02-27")).toBe(-2);
  });
  it("days since 2020 round trips", () => {
    expect(toDays2020("2020-01-01")).toBe(0);
    expect(fromDays2020(toDays2020("2027-03-12"))).toBe("2027-03-12");
  });
  it("is unaffected by timezone for a fixed instant", () => {
    const now = new Date("2026-12-09T23:30:00Z");
    expect(todayIn("Europe/London", now)).toBe("2026-12-09");
    expect(todayIn("Asia/Tokyo", now)).toBe("2026-12-10");
  });
  it("formats unambiguously", () => {
    expect(formatLong("2027-03-12")).toBe("12 Mar 2027");
    expect(formatShort("2026-12-13")).toBe("Sun 13 Dec");
  });
});

describe("typed dates", () => {
  const today = "2026-12-09";
  it("reads UK day-first and US month-first", () => {
    expect(parseTypedDate("12/03/2027", "uk", today)?.iso).toBe("2027-03-12");
    expect(parseTypedDate("12/03/2027", "us", today)?.iso).toBe("2027-12-03");
    expect(parseTypedDate("12/03/2027", "us", today)?.display).toBe("3 Dec 2027");
  });
  it("accepts named months and two-digit years", () => {
    expect(parseTypedDate("12 Mar 27", "uk", today)?.iso).toBe("2027-03-12");
    expect(parseTypedDate("2027-03-12", "us", today)?.iso).toBe("2027-03-12");
  });
  it("rejects impossible dates", () => {
    expect(parseTypedDate("31/02/2027", "uk", today)).toBeNull();
    expect(parseTypedDate("29/02/2027", "uk", today)).toBeNull();
    expect(parseTypedDate("29/02/2028", "uk", today)?.iso).toBe("2028-02-29");
    expect(parseTypedDate("soon", "uk", today)).toBeNull();
  });
});

describe("GS1 dates", () => {
  it("day 00 means end of month, including February in a leap year", () => {
    expect(parseGs1Date("270300", "2026-12-09")).toBe("2027-03-31");
    expect(parseGs1Date("280200", "2026-12-09")).toBe("2028-02-29");
    expect(parseGs1Date("270200", "2026-12-09")).toBe("2027-02-28");
  });
  it("resolves the century closest to today", () => {
    expect(resolveTwoDigitYear(27, "2026-12-09")).toBe(2027);
    expect(resolveTwoDigitYear(99, "2026-12-09")).toBe(1999);
    expect(resolveTwoDigitYear(80, "2026-12-09")).toBe(1980);
    expect(resolveTwoDigitYear(70, "2090-01-01")).toBe(2070);
    expect(resolveTwoDigitYear(5, "2099-06-01")).toBe(2105);
  });
  it("rejects bad months", () => {
    expect(parseGs1Date("271301", "2026-12-09")).toBeNull();
    expect(parseGs1Date("27ab01", "2026-12-09")).toBeNull();
  });
});
