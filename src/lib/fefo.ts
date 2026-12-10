import type { Verdict } from "./sellable";

export type Candidate = {
  batchId: string;
  expiryDate: string;
  receivedAt: string;
  qty: number;
  verdict: Verdict;
};

export type Allocation = {
  lines: Array<{ batchId: string; qty: number }>;
  shortfall: number;
  skipped: Array<{ batchId: string; reason: string }>;
};

/**
 * First-expired-first-out. A request that needs more than one batch holds splits into one
 * line per batch. Blocked batches are never used; override batches only with manager approval.
 */
export function allocate(
  candidates: Candidate[],
  qty: number,
  managerOverride = false,
): Allocation {
  const skipped: Allocation["skipped"] = [];
  const usable = candidates.filter((c) => {
    if (c.qty <= 0) return false;
    if (c.verdict.kind === "block") {
      skipped.push({ batchId: c.batchId, reason: c.verdict.reason });
      return false;
    }
    if (c.verdict.kind !== "sell" && !managerOverride) {
      skipped.push({ batchId: c.batchId, reason: c.verdict.reason });
      return false;
    }
    return true;
  });
  usable.sort(
    (a, b) =>
      a.expiryDate.localeCompare(b.expiryDate) ||
      a.receivedAt.localeCompare(b.receivedAt) ||
      a.batchId.localeCompare(b.batchId),
  );
  const lines: Allocation["lines"] = [];
  let remaining = qty;
  for (const c of usable) {
    if (remaining <= 0) break;
    const take = Math.min(c.qty, remaining);
    lines.push({ batchId: c.batchId, qty: take });
    remaining -= take;
  }
  return { lines, shortfall: remaining, skipped };
}
