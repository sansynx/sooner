import { allocate, type Candidate } from "../fefo";
import { normaliseGtin } from "../gs1";
import { sellability } from "../sellable";
import { markdownForSticker } from "./markdowns";
import {
  adjustStock,
  cloneState,
  logAudit,
  nextId,
  qtyAt,
  type Sale,
  type SaleLine,
  type StoreState,
} from "./state";

export type Scan =
  | { kind: "gtin"; gtin: string }
  | { kind: "label"; gtin: string; lot: string }
  | { kind: "sticker"; code: string };

export type AddResult =
  | { ok: true; state: StoreState; lines: SaleLine[]; notes: string[] }
  | {
      ok: false;
      reason: "unknown_product" | "blocked" | "needs_override" | "out_of_stock" | "unknown_sticker";
      message: string;
      gtin?: string;
    };

type Opts = { managerOverride: boolean; actor: string };

function candidatesFor(
  state: StoreState,
  gtin: string,
  now: Date,
  only?: { lot?: string; batchId?: string },
): Candidate[] {
  const product = state.products[gtin];
  if (!product) return [];
  return Object.values(state.batches)
    .filter(
      (b) =>
        b.gtin === gtin &&
        (!only?.lot || b.lot === only.lot) &&
        (!only?.batchId || b.id === only.batchId),
    )
    .map((b) => ({
      batchId: b.id,
      expiryDate: b.expiryDate,
      receivedAt: b.receivedAt,
      qty: qtyAt(state, b.id, "shelf"),
      verdict: sellability(b, product, state.store, now),
    }));
}

/** Scanning reserves stock straight away, so two tills can never sell the last unit twice. */
export function addScan(
  state: StoreState,
  scan: Scan,
  qty: number,
  opts: Opts,
  now: Date,
): AddResult {
  if (scan.kind === "sticker") return addSticker(state, scan.code, qty, opts, now);
  const gtin = normaliseGtin(scan.gtin);
  const product = gtin ? state.products[gtin] : undefined;
  if (!gtin || !product) {
    return {
      ok: false,
      reason: "unknown_product",
      message: "We do not have this product yet. Add it, or ask a manager.",
      gtin: scan.gtin,
    };
  }
  const hasAnyStock = Object.values(state.batches).some((b) => b.gtin === gtin);
  const next = cloneState(state);
  if (!hasAnyStock) {
    logAudit(
      next,
      opts.actor,
      "inventory_exception",
      `${product.name} sold but never received`,
      now,
    );
    return {
      ok: true,
      state: next,
      notes: ["Never received into stock. Sold and flagged for the manager."],
      lines: [
        {
          gtin,
          name: product.name,
          batchId: null,
          qty,
          unitPrice: product.basePrice,
          markdownId: null,
          location: null,
        },
      ],
    };
  }
  const cands = candidatesFor(
    next,
    gtin,
    now,
    scan.kind === "label" ? { lot: scan.lot } : undefined,
  );
  const alloc = allocate(cands, qty, opts.managerOverride);
  if (alloc.shortfall > 0) {
    const blocked = alloc.skipped.find((s) => cands.find((c) => c.batchId === s.batchId)?.qty);
    if (blocked) {
      const needs = cands.find((c) => c.batchId === blocked.batchId)?.verdict.kind;
      return {
        ok: false,
        reason: needs === "block" ? "blocked" : "needs_override",
        message: blocked.reason,
      };
    }
    const onShelf = cands.reduce((n, c) => n + c.qty, 0);
    return {
      ok: false,
      reason: "out_of_stock",
      message:
        onShelf === 0
          ? `${product.name} is not on the shelf. Check the backroom.`
          : `Only ${onShelf} on the shelf.`,
    };
  }
  const lines: SaleLine[] = alloc.lines.map((l) => {
    adjustStock(next, l.batchId, "shelf", -l.qty);
    return {
      gtin,
      name: product.name,
      batchId: l.batchId,
      qty: l.qty,
      unitPrice: product.basePrice,
      markdownId: null,
      location: "shelf",
    };
  });
  const notes =
    alloc.lines.length > 1 ? ["Items came from more than one batch, earliest expiry first."] : [];
  if (
    alloc.lines.some((l) => cands.find((c) => c.batchId === l.batchId)?.verdict.kind !== "sell")
  ) {
    logAudit(
      next,
      opts.actor,
      "override",
      `${product.name} sold past its date with manager approval`,
      now,
    );
  }
  return { ok: true, state: next, lines, notes };
}

function addSticker(
  state: StoreState,
  code: string,
  qty: number,
  opts: Opts,
  now: Date,
): AddResult {
  const md = markdownForSticker(state, code);
  const batch = md && state.batches[md.batchId];
  const product = batch && state.products[batch.gtin];
  if (!md || !batch || !product)
    return {
      ok: false,
      reason: "unknown_sticker",
      message: "We do not recognise this rescue sticker.",
    };
  if (md.status !== "active") {
    return {
      ok: false,
      reason: "unknown_sticker",
      message: "This markdown is approved but the item has not been moved to the rescue shelf yet.",
    };
  }
  const verdict = sellability(batch, product, state.store, now);
  if (verdict.kind === "block") return { ok: false, reason: "blocked", message: verdict.reason };
  if (verdict.kind !== "sell" && !opts.managerOverride)
    return { ok: false, reason: "needs_override", message: verdict.reason };
  const have = qtyAt(state, batch.id, "rescue");
  if (have < qty)
    return { ok: false, reason: "out_of_stock", message: `Only ${have} left on the rescue shelf.` };
  const next = cloneState(state);
  adjustStock(next, batch.id, "rescue", -qty);
  return {
    ok: true,
    state: next,
    notes: [],
    lines: [
      {
        gtin: product.gtin,
        name: product.name,
        batchId: batch.id,
        qty,
        unitPrice: md.price,
        markdownId: md.id,
        location: "rescue",
      },
    ],
  };
}

/** Voiding before payment releases the reserved stock. */
export function voidLines(state: StoreState, lines: SaleLine[]): StoreState {
  const next = cloneState(state);
  for (const l of lines)
    if (l.batchId && l.location) adjustStock(next, l.batchId, l.location, l.qty);
  return next;
}

/** Idempotent on the sale id, so a retried payment never double-counts. */
export function pay(
  state: StoreState,
  saleId: string,
  lines: SaleLine[],
  now: Date,
): { state: StoreState; sale: Sale } {
  const existing = state.sales.find((s) => s.id === saleId);
  if (existing) return { state, sale: existing };
  const next = cloneState(state);
  const sale: Sale = {
    id: saleId,
    at: now.toISOString(),
    total: lines.reduce((n, l) => n + l.unitPrice * l.qty, 0),
    lines,
  };
  next.sales.unshift(sale);
  nextId(next, "S");
  return { state: next, sale };
}
