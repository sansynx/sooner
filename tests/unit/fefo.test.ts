import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { allocate, type Candidate } from "@/lib/fefo";

const sell = { kind: "sell" as const };
const c = (
  batchId: string,
  expiryDate: string,
  qty: number,
  verdict: Candidate["verdict"] = sell,
): Candidate => ({
  batchId,
  expiryDate,
  qty,
  verdict,
  receivedAt: "2026-12-01",
});

describe("allocate", () => {
  it("takes the earliest expiry first", () => {
    const r = allocate([c("b", "2026-12-12", 5), c("a", "2026-12-10", 5)], 3);
    expect(r.lines).toEqual([{ batchId: "a", qty: 3 }]);
  });
  it("splits across batches into one line each", () => {
    const r = allocate([c("a", "2026-12-10", 2), c("b", "2026-12-12", 5)], 4);
    expect(r.lines).toEqual([
      { batchId: "a", qty: 2 },
      { batchId: "b", qty: 2 },
    ]);
    expect(r.shortfall).toBe(0);
  });
  it("reports a shortfall instead of overselling", () => {
    expect(allocate([c("a", "2026-12-10", 2)], 5).shortfall).toBe(3);
  });
  it("skips blocked batches and gates overrides on manager approval", () => {
    const blocked = c("old", "2026-12-01", 9, { kind: "block", reason: "Past use by" });
    const bb = c("bb", "2026-12-05", 9, { kind: "override", reason: "Past best before" });
    const ok = c("ok", "2026-12-20", 1);
    expect(allocate([blocked, bb, ok], 3).lines).toEqual([{ batchId: "ok", qty: 1 }]);
    expect(allocate([blocked, bb, ok], 3, true).lines).toEqual([{ batchId: "bb", qty: 3 }]);
  });

  it("property: never oversells, never uses a blocked batch, earliest expiry first", () => {
    const candidate = fc.record({
      qty: fc.integer({ min: 0, max: 20 }),
      day: fc.integer({ min: 1, max: 28 }),
      blocked: fc.boolean(),
    });
    fc.assert(
      fc.property(
        fc.array(candidate, { maxLength: 8 }),
        fc.integer({ min: 0, max: 60 }),
        (rows, want) => {
          const cands = rows.map((r, i) =>
            c(
              `b${i}`,
              `2027-01-${String(r.day).padStart(2, "0")}`,
              r.qty,
              r.blocked ? { kind: "block", reason: "x" } : sell,
            ),
          );
          const out = allocate(cands, want);
          const taken = out.lines.reduce((s, l) => s + l.qty, 0);
          const usable = cands
            .filter((x) => x.verdict.kind === "sell")
            .reduce((s, x) => s + x.qty, 0);
          expect(taken).toBe(Math.min(want, usable));
          expect(out.shortfall).toBe(want - taken);
          for (const l of out.lines) {
            const src = cands.find((x) => x.batchId === l.batchId);
            expect(src?.verdict.kind).toBe("sell");
            expect(l.qty).toBeLessThanOrEqual(src?.qty ?? 0);
          }
          const used = out.lines.map(
            (l) => cands.find((x) => x.batchId === l.batchId)?.expiryDate ?? "",
          );
          expect([...used].sort()).toEqual(used);
        },
      ),
    );
  });
});
