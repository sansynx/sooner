import type { MarkdownRule } from "../markdown";
import type { Batch, CategoryId, Location, Product, StockLine, StoreConfig } from "../types";

type MarkdownStatus = "suggested" | "approved" | "active" | "ended";
export type Markdown = {
  id: string;
  batchId: string;
  pct: number;
  price: number;
  status: MarkdownStatus;
  stickerCode: string;
  approvedBy: string | null;
};

export type SaleLine = {
  gtin: string;
  name: string;
  batchId: string | null;
  qty: number;
  unitPrice: number;
  markdownId: string | null;
  /** Where the units were reserved from; null for exception lines that were never received. */
  location: Location | null;
  /** Sold past its date with a manager's approval. */
  override?: boolean;
};

export type Sale = { id: string; at: string; total: number; lines: SaleLine[] };

export type WasteReason = "expired" | "damaged" | "returned" | "donated";
type WasteEvent = {
  id: string;
  batchId: string;
  qty: number;
  reason: WasteReason;
  valueAtCost: number;
  at: string;
};

type AuditEntry = { at: string; actor: string; action: string; detail: string };

export type StoreState = {
  store: StoreConfig;
  products: Record<string, Product>;
  batches: Record<string, Batch>;
  stock: StockLine[];
  markdowns: Markdown[];
  rules: Partial<Record<CategoryId, MarkdownRule>>;
  sales: Sale[];
  waste: WasteEvent[];
  audit: AuditEntry[];
  seq: number;
};

export function nextId(state: StoreState, prefix: string): string {
  state.seq += 1;
  return `${prefix}${state.seq.toString(36).toUpperCase().padStart(4, "0")}`;
}

export function qtyAt(state: StoreState, batchId: string, location: Location): number {
  return state.stock.find((s) => s.batchId === batchId && s.location === location)?.qty ?? 0;
}

/** Adds (or removes, if negative) stock; refuses to go below zero. */
export function adjustStock(
  state: StoreState,
  batchId: string,
  location: Location,
  delta: number,
): boolean {
  const line = state.stock.find((s) => s.batchId === batchId && s.location === location);
  const next = (line?.qty ?? 0) + delta;
  if (next < 0) return false;
  if (line) line.qty = next;
  else if (next > 0) state.stock.push({ batchId, location, qty: next });
  return true;
}

export function logAudit(
  state: StoreState,
  actor: string,
  action: string,
  detail: string,
  now: Date,
): void {
  state.audit.unshift({ at: now.toISOString(), actor, action, detail });
  state.audit.length = Math.min(state.audit.length, 200);
}

export const cloneState = (s: StoreState): StoreState => structuredClone(s);
