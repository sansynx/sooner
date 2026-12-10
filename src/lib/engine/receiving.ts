import { CATEGORIES } from "../categories";
import { addDays, diffDays, todayIn } from "../dates";
import { normaliseGtin } from "../gs1";
import type { Batch, DateType } from "../types";
import { adjustStock, cloneState, logAudit, nextId, type StoreState } from "./state";

export type ReceiveInput = {
  gtin: string;
  qty: number;
  sourceRef: string;
  lot?: string | null;
  sscc?: string | null;
  productionDate?: string | null;
  expiry?: string | null;
  dateType?: DateType;
};

export type ReceiveOutcome =
  | { kind: "accepted"; batch: Batch; notes: string[] }
  | { kind: "quarantined"; batch: Batch }
  | { kind: "duplicate"; batchId: string }
  | { kind: "unknown_product"; gtin: string }
  | { kind: "rejected"; message: string };

const idempotencyKey = (
  i: Pick<ReceiveInput, "sourceRef" | "sscc" | "gtin" | "lot">,
  expiry: string,
): string => [i.sourceRef, i.sscc ?? "", i.gtin, i.lot ?? "", expiry].join("|");

export function receive(
  state: StoreState,
  input: ReceiveInput,
  actor: string,
  now: Date,
): { state: StoreState; outcome: ReceiveOutcome } {
  const gtin = normaliseGtin(input.gtin);
  if (!gtin)
    return {
      state,
      outcome: {
        kind: "rejected",
        message: "This product code is not valid. Check the number and try again.",
      },
    };
  if (!Number.isInteger(input.qty) || input.qty < 1) {
    return { state, outcome: { kind: "rejected", message: "Enter how many units arrived." } };
  }
  const product = state.products[gtin];
  if (!product) return { state, outcome: { kind: "unknown_product", gtin } };

  const today = todayIn(state.store.timezone, now);
  const policy = CATEGORIES[product.category];
  let expiry = input.expiry ?? null;
  let estimated = false;
  if (!expiry) {
    if (policy.requiresDate || policy.estimateDays === null) {
      return {
        state,
        outcome: {
          kind: "rejected",
          message: `${product.name} needs an expiry date. Look at the label and enter it.`,
        },
      };
    }
    expiry = addDays(today, policy.estimateDays);
    estimated = true;
  }
  if (input.productionDate && expiry < input.productionDate) {
    return {
      state,
      outcome: {
        kind: "rejected",
        message: "The expiry date is before the production date. Check both dates on the label.",
      },
    };
  }

  const key = idempotencyKey({ ...input, gtin }, expiry);
  const existing = Object.values(state.batches).find(
    (b) => idempotencyKey(b, b.expiryDate) === key,
  );
  if (existing) return { state, outcome: { kind: "duplicate", batchId: existing.id } };

  const next = cloneState(state);
  const daysLeft = diffDays(today, expiry);
  const expired = daysLeft < 0;
  const shortDated = !expired && daysLeft < product.minShelfLifeDays;
  const batch: Batch = {
    id: nextId(next, "B"),
    gtin,
    lot: input.lot ?? null,
    sscc: input.sscc ?? null,
    sourceRef: input.sourceRef,
    expiryDate: expiry,
    dateType: input.dateType ?? product.defaultDateType,
    receivedAt: today,
    receivedQty: input.qty,
    status: expired ? "quarantine" : "active",
    estimated,
    shortDated,
  };
  next.batches[batch.id] = batch;
  adjustStock(next, batch.id, "backroom", input.qty);
  if (expired) {
    logAudit(
      next,
      actor,
      "delivery_quarantined",
      `${product.name} x${input.qty} arrived already past ${expiry}`,
      now,
    );
    return { state: next, outcome: { kind: "quarantined", batch } };
  }
  const notes: string[] = [];
  if (shortDated)
    notes.push(
      `Short-dated: ${daysLeft} days left, this product usually needs ${product.minShelfLifeDays}.`,
    );
  if (estimated) notes.push("Expiry is an estimate (est.) because the delivery had no date.");
  logAudit(next, actor, "received", `${product.name} x${input.qty}, expires ${expiry}`, now);
  return { state: next, outcome: { kind: "accepted", batch, notes } };
}
