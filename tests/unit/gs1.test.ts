import { describe, expect, it } from "vitest";
import { GS, gtinCheckDigit, isValidGtin, normaliseGtin, parseGs1 } from "@/lib/gs1";

const TODAY = "2026-12-09";
const GTIN = "09506000134352";

describe("GTIN", () => {
  it("validates check digits", () => {
    expect(gtinCheckDigit("0950600013435")).toBe(2);
    expect(isValidGtin(GTIN)).toBe(true);
    expect(isValidGtin("09506000134353")).toBe(false);
    expect(isValidGtin("5000169005743")).toBe(true);
    expect(isValidGtin("abc")).toBe(false);
  });
  it("normalises EAN-13 to GTIN-14", () => {
    expect(normaliseGtin("5000169005743")).toBe("05000169005743");
    expect(normaliseGtin("5000169005744")).toBeNull();
  });
});

describe("GS1 element strings", () => {
  it("parses a label with separators", () => {
    const r = parseGs1(`01${GTIN}17270312${"10"}LOT42${GS}3712`, TODAY);
    expect(r).toEqual({
      ok: true,
      value: { gtin: GTIN, expiry: "2027-03-12", lot: "LOT42", count: 12 },
    });
  });
  it("parses variable field last without a separator", () => {
    const r = parseGs1(`01${GTIN}15270312${"10"}ABC123`, TODAY);
    expect(r).toEqual({ ok: true, value: { gtin: GTIN, bestBefore: "2027-03-12", lot: "ABC123" } });
  });
  it("strips FNC1 and symbology prefixes", () => {
    for (const prefix of ["]C1", "]d2", "]Q3"]) {
      const r = parseGs1(`${prefix}01${GTIN}17270312`, TODAY);
      expect(r.ok && r.value.gtin).toBe(GTIN);
    }
  });
  it("reads the parenthesised form", () => {
    const r = parseGs1(`(01)${GTIN}(17)270300(10)L7(37)6`, TODAY);
    expect(r).toEqual({
      ok: true,
      value: { gtin: GTIN, expiry: "2027-03-31", lot: "L7", count: 6 },
    });
  });
  it("reads SSCC and production date", () => {
    const r = parseGs1(`00123456789012345675${"11"}261201`, TODAY);
    expect(r).toEqual({
      ok: true,
      value: { sscc: "123456789012345675", productionDate: "2026-12-01" },
    });
  });
  it("rejects a bad check digit", () => {
    const r = parseGs1("0109506000134353" + "17270312", TODAY);
    expect(r.ok === false && r.code).toBe("bad_check_digit");
  });
  it("rejects a truncated code", () => {
    const r = parseGs1(`01${GTIN}1727`, TODAY);
    expect(r.ok === false && r.code).toBe("truncated");
  });
  it("rejects an invalid date and unknown fields", () => {
    expect(parseGs1(`01${GTIN}17271399`, TODAY).ok).toBe(false);
    const r = parseGs1("9912345", TODAY);
    expect(r.ok === false && r.code).toBe("unknown_ai");
  });
  it("flags a lot followed by more data with no separator", () => {
    const r = parseGs1(`10THISLOTISFAR_TOO_LONG_FOR_GS1${"17"}270312`, TODAY);
    expect(r.ok === false && r.code).toBe("missing_separator");
  });
  it("rejects empty input", () => {
    expect(parseGs1("  ", TODAY).ok).toBe(false);
  });
});
