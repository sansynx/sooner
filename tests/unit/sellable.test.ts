import { describe, expect, it } from "vitest";
import { sellability } from "@/lib/sellable";

const uk = { region: "uk" as const, timezone: "Europe/London", saleCutoff: "20:00" };
const us = { region: "us" as const, timezone: "America/New_York", saleCutoff: "20:00" };
const batch = (expiryDate: string, dateType: "use_by" | "best_before" | "sell_by") => ({
  expiryDate,
  dateType,
  status: "active" as const,
});
const noon = new Date("2026-12-09T12:00:00Z");
const nine = new Date("2026-12-09T21:00:00Z");

describe("sellability", () => {
  it("sells before the date and on the date before cutoff", () => {
    expect(sellability(batch("2026-12-10", "use_by"), { regulated: false }, uk, noon).kind).toBe(
      "sell",
    );
    expect(sellability(batch("2026-12-09", "use_by"), { regulated: false }, uk, noon).kind).toBe(
      "sell",
    );
  });
  it("hard-blocks use-by after cutoff on the day and after the date", () => {
    expect(sellability(batch("2026-12-09", "use_by"), { regulated: false }, uk, nine).kind).toBe(
      "block",
    );
    expect(sellability(batch("2026-12-08", "use_by"), { regulated: false }, uk, noon).kind).toBe(
      "block",
    );
  });
  it("needs a manager for best-before and discretion for US sell-by", () => {
    expect(
      sellability(batch("2026-12-08", "best_before"), { regulated: false }, uk, noon).kind,
    ).toBe("override");
    expect(sellability(batch("2026-12-08", "sell_by"), { regulated: false }, us, noon).kind).toBe(
      "discretion",
    );
  });
  it("regulated products are always treated as use-by", () => {
    expect(
      sellability(batch("2026-12-08", "best_before"), { regulated: true }, us, noon).kind,
    ).toBe("block");
  });
  it("blocks quarantined and recalled batches", () => {
    const q = { ...batch("2027-01-01", "use_by"), status: "quarantine" as const };
    expect(sellability(q, { regulated: false }, uk, noon).kind).toBe("block");
    expect(sellability({ ...q, status: "recalled" }, { regulated: false }, uk, noon).kind).toBe(
      "block",
    );
  });
  it("uses the store timezone for the calendar day", () => {
    const lateUtc = new Date("2026-12-09T23:30:00Z");
    expect(
      sellability(
        batch("2026-12-09", "use_by"),
        { regulated: false },
        { ...uk, timezone: "Asia/Tokyo" },
        lateUtc,
      ).kind,
    ).toBe("block");
  });
});
