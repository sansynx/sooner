import { todayIn } from "../dates";
import type { Location } from "../types";
import {
  adjustStock,
  cloneState,
  logAudit,
  nextId,
  qtyAt,
  type StoreState,
  type WasteReason,
} from "./state";

export type StockResult = { ok: true; state: StoreState } | { ok: false; message: string };

export function moveStock(
  state: StoreState,
  batchId: string,
  from: Location,
  to: Location,
  qty: number,
  actor: string,
  now: Date,
): StockResult {
  const batch = state.batches[batchId];
  if (!batch) return { ok: false, message: "We could not find that batch." };
  if (from === to) return { ok: false, message: "Choose a different place to move it to." };
  if (!Number.isInteger(qty) || qty < 1)
    return { ok: false, message: "Enter how many units to move." };
  if (batch.status !== "active" && to !== "backroom") {
    return {
      ok: false,
      message: "This batch cannot go on sale. It is in quarantine, recalled or closed.",
    };
  }
  if (qtyAt(state, batchId, from) < qty)
    return { ok: false, message: `Only ${qtyAt(state, batchId, from)} units are in that place.` };
  const next = cloneState(state);
  adjustStock(next, batchId, from, -qty);
  adjustStock(next, batchId, to, qty);
  if (to === "rescue") {
    for (const m of next.markdowns)
      if (m.batchId === batchId && m.status === "approved") m.status = "active";
  }
  logAudit(
    next,
    actor,
    "moved",
    `${next.products[batch.gtin]?.name ?? batch.gtin} x${qty}: ${from} to ${to}`,
    now,
  );
  return { ok: true, state: next };
}

export function recordWaste(
  state: StoreState,
  batchId: string,
  location: Location,
  qty: number,
  reason: WasteReason,
  actor: string,
  now: Date,
): StockResult {
  const batch = state.batches[batchId];
  const product = batch && state.products[batch.gtin];
  if (!batch || !product) return { ok: false, message: "We could not find that batch." };
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, message: "Enter how many units." };
  const next = cloneState(state);
  if (!adjustStock(next, batchId, location, -qty))
    return {
      ok: false,
      message: `Only ${qtyAt(state, batchId, location)} units are in that place.`,
    };
  const unit = product.unitCost ?? Math.round(product.basePrice * 0.6);
  next.waste.push({
    id: nextId(next, "W"),
    batchId,
    qty,
    reason,
    valueAtCost: unit * qty,
    at: todayIn(next.store.timezone, now),
  });
  const left = next.stock.filter((s) => s.batchId === batchId).reduce((n, s) => n + s.qty, 0);
  if (left === 0) {
    next.batches[batchId] = { ...batch, status: "closed" };
    for (const m of next.markdowns)
      if (m.batchId === batchId && m.status !== "ended") m.status = "ended";
  }
  logAudit(
    next,
    actor,
    reason === "donated" ? "donated" : "waste",
    `${product.name} x${qty} (${reason})`,
    now,
  );
  return { ok: true, state: next };
}

/** Food returned after payment is not restocked; it is logged as waste. */
export function returnFood(
  state: StoreState,
  batchId: string,
  qty: number,
  actor: string,
  now: Date,
): StockResult {
  const batch = state.batches[batchId];
  const product = batch && state.products[batch.gtin];
  if (!batch || !product) return { ok: false, message: "We could not find that batch." };
  const next = cloneState(state);
  const unit = product.unitCost ?? Math.round(product.basePrice * 0.6);
  next.waste.push({
    id: nextId(next, "W"),
    batchId,
    qty,
    reason: "returned",
    valueAtCost: unit * qty,
    at: todayIn(next.store.timezone, now),
  });
  logAudit(next, actor, "return", `${product.name} x${qty} returned, not restocked`, now);
  return { ok: true, state: next };
}
