import { beforeEach, describe, expect, it } from "vitest";
import { createDemoState, demoGtin } from "@/lib/engine/demo";
import { decideMarkdown, refreshSuggestions } from "@/lib/engine/markdowns";
import { receive } from "@/lib/engine/receiving";
import { summarise } from "@/lib/engine/reports";
import { qtyAt, type StoreState } from "@/lib/engine/state";
import { moveStock, recordWaste, returnFood } from "@/lib/engine/stock";
import { addScan, pay, voidLines } from "@/lib/engine/till";
import { gtinCheckDigit } from "@/lib/gs1";

const NOW = new Date("2026-12-09T11:00:00Z");
const ME = { managerOverride: false, actor: "Test" };
let s0: StoreState;
beforeEach(() => {
  s0 = createDemoState(NOW);
});

const UNKNOWN = `0${"500016900999"}${gtinCheckDigit("0500016900999")}`;
const MILK = () => demoGtin(0);
const SOURDOUGH = () => demoGtin(6);

describe("receiving", () => {
  const base = { gtin: "", qty: 6, sourceRef: "ASN-1" };
  it("accepts a normal delivery into the backroom", () => {
    const r = receive(s0, { ...base, gtin: MILK(), expiry: "2026-12-20", lot: "L1" }, "Ravi", NOW);
    expect(r.outcome.kind).toBe("accepted");
    if (r.outcome.kind === "accepted")
      expect(qtyAt(r.state, r.outcome.batch.id, "backroom")).toBe(6);
  });
  it("quarantines an already-expired delivery and logs it", () => {
    const r = receive(s0, { ...base, gtin: MILK(), expiry: "2026-12-01" }, "Ravi", NOW);
    expect(r.outcome.kind).toBe("quarantined");
    expect(r.state.audit[0]?.action).toBe("delivery_quarantined");
  });
  it("flags a short-dated delivery but accepts it", () => {
    const r = receive(s0, { ...base, gtin: MILK(), expiry: "2026-12-10" }, "Ravi", NOW);
    expect(r.outcome.kind === "accepted" && r.outcome.batch.shortDated).toBe(true);
  });
  it("is idempotent on source, SSCC, product, lot and expiry", () => {
    const a = receive(
      s0,
      { ...base, gtin: MILK(), expiry: "2026-12-20", sscc: "123" },
      "Ravi",
      NOW,
    );
    const b = receive(
      a.state,
      { ...base, gtin: MILK(), expiry: "2026-12-20", sscc: "123" },
      "Ravi",
      NOW,
    );
    expect(b.outcome.kind).toBe("duplicate");
    expect(Object.keys(b.state.batches)).toHaveLength(Object.keys(a.state.batches).length);
  });
  it("splits a tray with mixed expiries into one batch each", () => {
    let s = s0;
    for (const expiry of ["2026-12-20", "2026-12-22"]) {
      s = receive(s, { ...base, gtin: MILK(), expiry, sscc: "TRAY1" }, "Ravi", NOW).state;
    }
    expect(Object.keys(s.batches).length).toBe(Object.keys(s0.batches).length + 2);
  });
  it("blocks perishables without a date but estimates for fresh bakery", () => {
    expect(receive(s0, { ...base, gtin: MILK() }, "Ravi", NOW).outcome.kind).toBe("rejected");
    const r = receive(s0, { ...base, gtin: SOURDOUGH() }, "Ravi", NOW);
    expect(r.outcome.kind === "accepted" && r.outcome.batch.estimated).toBe(true);
    expect(r.outcome.kind === "accepted" && r.outcome.batch.expiryDate).toBe("2026-12-11");
  });
  it("rejects expiry before production date, bad GTIN and asks to create unknown products", () => {
    expect(
      receive(
        s0,
        { ...base, gtin: MILK(), expiry: "2026-12-01", productionDate: "2026-12-05" },
        "R",
        NOW,
      ).outcome.kind,
    ).toBe("rejected");
    expect(
      receive(s0, { ...base, gtin: "12345678901234", expiry: "2026-12-20" }, "R", NOW).outcome.kind,
    ).toBe("rejected");
    expect(
      receive(s0, { ...base, gtin: UNKNOWN, expiry: "2026-12-20" }, "R", NOW).outcome.kind,
    ).toBe("unknown_product");
  });
});

describe("stock", () => {
  it("never lets stock go below zero", () => {
    const r = moveStock(s0, "B0001", "shelf", "rescue", 99, "R", NOW);
    expect(r.ok).toBe(false);
  });
  it("activates an approved markdown when stock reaches the rescue shelf", () => {
    let s = refreshSuggestions(s0, NOW);
    const md = s.markdowns.find((m) => m.batchId === "B0001" && m.status === "suggested");
    expect(md).toBeDefined();
    s = decideMarkdown(s, md?.id ?? "", true, "Ravi", NOW);
    const moved = moveStock(s, "B0001", "shelf", "rescue", 4, "Ravi", NOW);
    expect(moved.ok && moved.state.markdowns.find((m) => m.id === md?.id)?.status).toBe("active");
  });
  it("records waste with a value and closes empty batches", () => {
    const r = recordWaste(s0, "B0008", "shelf", 6, "expired", "R", NOW);
    expect(r.ok && r.state.batches.B0008?.status).toBe("closed");
    expect(r.ok && r.state.waste.at(-1)?.valueAtCost).toBe(
      (s0.products[s0.batches.B0008?.gtin ?? ""]?.unitCost ?? 0) * 6,
    );
  });
  it("logs returns as waste without restocking", () => {
    const before = s0.stock.reduce((n, l) => n + l.qty, 0);
    const r = returnFood(s0, "B0001", 1, "R", NOW);
    expect(r.ok && r.state.stock.reduce((n, l) => n + l.qty, 0)).toBe(before);
    expect(r.ok && r.state.waste.at(-1)?.reason).toBe("returned");
  });
});

describe("till", () => {
  it("sells the earliest-expiring batch on the shelf and never touches rescue or backroom", () => {
    const r = addScan(s0, { kind: "gtin", gtin: MILK() }, 7, ME, NOW);
    expect(r.ok && r.lines.map((l) => [l.batchId, l.qty])).toEqual([
      ["B0001", 6],
      ["B0002", 1],
    ]);
    if (r.ok) expect(qtyAt(r.state, "B0002", "backroom")).toBe(24);
  });
  it("reports out of stock rather than overselling", () => {
    const r = addScan(s0, { kind: "gtin", gtin: MILK() }, 99, ME, NOW);
    expect(r.ok === false && r.reason).toBe("out_of_stock");
  });
  it("two tills cannot sell the last unit", () => {
    let s = s0;
    const first = addScan(s, { kind: "gtin", gtin: demoGtin(14) }, 10, ME, NOW);
    expect(first.ok).toBe(true);
    if (first.ok) s = first.state;
    const second = addScan(s, { kind: "gtin", gtin: demoGtin(14) }, 1, ME, NOW);
    expect(second.ok).toBe(false);
  });
  it("hard-blocks a passed use-by item and asks a manager for best-before", () => {
    const old = receive(
      s0,
      { gtin: MILK(), qty: 2, sourceRef: "X", expiry: "2026-12-20" },
      "R",
      NOW,
    );
    expect(old.outcome.kind).toBe("accepted");
    const past = structuredClone(s0);
    past.batches.B0001 = {
      ...(past.batches.B0001 as NonNullable<(typeof past.batches)[string]>),
      expiryDate: "2026-12-05",
    };
    past.batches.B0002 = {
      ...(past.batches.B0002 as NonNullable<(typeof past.batches)[string]>),
      status: "closed",
    };
    expect(addScan(past, { kind: "gtin", gtin: MILK() }, 1, ME, NOW).ok).toBe(false);
    const bread = structuredClone(s0);
    bread.batches.B0008 = {
      ...(bread.batches.B0008 as NonNullable<(typeof bread.batches)[string]>),
      expiryDate: "2026-12-05",
    };
    const denied = addScan(bread, { kind: "gtin", gtin: SOURDOUGH() }, 1, ME, NOW);
    expect(denied.ok === false && denied.reason).toBe("needs_override");
    expect(
      addScan(bread, { kind: "gtin", gtin: SOURDOUGH() }, 1, { ...ME, managerOverride: true }, NOW)
        .ok,
    ).toBe(true);
  });
  it("sells never-received products as an exception without stock", () => {
    const s = structuredClone(s0);
    const g = UNKNOWN;
    s.products[g] = {
      ...(s.products[demoGtin(0)] as NonNullable<(typeof s.products)[string]>),
      gtin: g,
      name: "Mystery jam",
    };
    const r = addScan(s, { kind: "gtin", gtin: g }, 1, ME, NOW);
    expect(r.ok && r.lines[0]?.batchId).toBeNull();
  });
  it("uses the sticker price only once stock is on the rescue shelf", () => {
    let s = refreshSuggestions(s0, NOW);
    const md = s.markdowns.find((m) => m.batchId === "B0001" && m.status === "suggested");
    s = decideMarkdown(s, md?.id ?? "", true, "R", NOW);
    expect(addScan(s, { kind: "sticker", code: md?.stickerCode ?? "" }, 1, ME, NOW).ok).toBe(false);
    const moved = moveStock(s, "B0001", "shelf", "rescue", 3, "R", NOW);
    if (!moved.ok) throw new Error(moved.message);
    const r = addScan(moved.state, { kind: "sticker", code: md?.stickerCode ?? "" }, 2, ME, NOW);
    expect(r.ok && r.lines[0]?.unitPrice).toBe(md?.price);
  });
  it("void releases stock and pay is idempotent", () => {
    const r = addScan(s0, { kind: "gtin", gtin: MILK() }, 2, ME, NOW);
    if (!r.ok) throw new Error(r.message);
    const released = voidLines(r.state, r.lines);
    expect(qtyAt(released, "B0001", "shelf")).toBe(6);
    const a = pay(r.state, "T1", r.lines, NOW);
    const b = pay(a.state, "T1", r.lines, NOW);
    expect(b.state.sales).toHaveLength(a.state.sales.length);
    expect(a.sale.total).toBe((s0.products[MILK()]?.basePrice ?? 0) * 2);
  });
});

describe("markdown suggestions and reports", () => {
  it("are idempotent", () => {
    const once = refreshSuggestions(s0, NOW);
    const twice = refreshSuggestions(once, NOW);
    expect(twice.markdowns).toEqual(once.markdowns);
  });
  it("only suggest for batches that need it", () => {
    const sug = s0.markdowns.filter((m) => m.status === "suggested").map((m) => m.batchId);
    expect(sug).toContain("B0001");
    expect(sug).not.toContain("B0013");
  });
  it("summarises the week", () => {
    const sum = summarise(s0, NOW);
    expect(sum.rescueUnits).toBe(18);
    expect(sum.byDay).toHaveLength(14);
    expect(sum.expiringSoon).toBeGreaterThan(0);
    expect(sum.co2eKg).toBeGreaterThan(0);
  });
  it("derives at-risk value and daily series from stock and sales", () => {
    const sum = summarise(s0, NOW);
    expect(sum.valueByDay).toHaveLength(14);
    expect(sum.atRisk).toBe(sum.valueByDay.slice(0, 7).reduce((a, b) => a + b, 0));
    expect(sum.atRisk).toBeGreaterThan(0);
    expect(sum.rescueUnitsByDay).toHaveLength(7);
    expect(sum.rescueUnitsByDay.reduce((a, b) => a + b, 0)).toBe(sum.rescueUnits);
    expect(sum.avoidedByDay.reduce((a, b) => a + b, 0)).toBe(sum.wasteAvoidedValue);
  });
});
