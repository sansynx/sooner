import { afterEach, expect, test, vi } from "vitest";
import { detectLocale } from "@/lib/locale";
import { applyPercentOff, formatMoney } from "@/lib/money";
import { digest, groupPantry, type PantryItem } from "@/lib/pantry";

const zone = (tz: string) =>
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    timeZone: tz,
  } as Intl.ResolvedDateTimeFormatOptions);

afterEach(() => vi.restoreAllMocks());

test.each([
  ["Asia/Kolkata", "in", "INR"],
  ["UTC", "in", "INR"],
  ["Etc/UTC", "in", "INR"],
  ["Africa/Lagos", "in", "INR"],
  ["Europe/London", "uk", "GBP"],
  ["Europe/Paris", "uk", "EUR"],
  ["America/New_York", "us", "USD"],
  ["America/Toronto", "us", "CAD"],
  ["Australia/Sydney", "uk", "AUD"],
  ["Asia/Dubai", "uk", "AED"],
  ["Asia/Singapore", "uk", "SGD"],
])("%s detects %s and %s", (tz, region, currency) => {
  zone(tz);
  expect(detectLocale()).toMatchObject({ region, currency });
});

test("money keeps minor units and groups the way each currency does", () => {
  expect(formatMoney(123456789, "INR")).toBe("₹12,34,567.89");
  expect(formatMoney(550, "GBP")).toBe("£5.50");
  expect(formatMoney(0, "USD")).toBe("$0.00");
  expect(applyPercentOff(5500, 25)).toBe(4125);
  expect(applyPercentOff(333, 33)).toBe(223);
});

const item = (id: string, expiry: string, extra: Partial<PantryItem> = {}): PantryItem => ({
  id,
  txn: "T",
  name: id,
  qty: 1,
  expiry,
  dateType: "use_by",
  category: "dairy",
  state: "active",
  storeName: "S",
  region: "in",
  ...extra,
});

test("pantry groups by days left, ignores used items and honours the frozen date", () => {
  const today = "2026-12-09";
  const g = groupPantry(
    [
      item("old", "2026-12-08"),
      item("now", "2026-12-09"),
      item("next", "2026-12-10"),
      item("soon", "2026-12-12"),
      item("later", "2026-12-20"),
      item("done", "2026-12-09", { state: "used" }),
      item("frozen", "2026-12-09", { state: "frozen", frozenUntil: "2027-02-01" }),
    ],
    today,
  );
  expect(Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.map((i) => i.id)]))).toEqual({
    past: ["old"],
    first: ["now", "next"],
    soon: ["soon"],
    fine: ["later", "frozen"],
  });
});

test("the digest reads aloud what to use and says so when nothing is urgent", () => {
  const today = "2026-12-09";
  expect(digest([], today)).toBe("Nothing needs using up right now.");
  const text = digest(
    [
      item("a", "2026-12-08"),
      item("b", "2026-12-09"),
      item("c", "2026-12-10"),
      item("d", "2026-12-12"),
    ],
    today,
  );
  expect(text).toBe("Past its date: a. Use today: b. Use tomorrow: c. Use soon: d.");
});
