import { diffDays, todayIn } from "../dates";
import { defaultRule, suggestMarkdown } from "../markdown";
import { cloneState, logAudit, type Markdown, nextId, type StoreState } from "./state";

const totalQty = (state: StoreState, batchId: string) =>
  state.stock.filter((s) => s.batchId === batchId).reduce((n, s) => n + s.qty, 0);

/**
 * Computes suggestions from what is in stock right now. Safe to call as often as you like:
 * it only creates, updates or removes entries that are still just suggestions.
 */
export function refreshSuggestions(state: StoreState, now: Date): StoreState {
  const next = cloneState(state);
  const today = todayIn(next.store.timezone, now);
  const keep = new Set<string>();
  for (const batch of Object.values(next.batches)) {
    const product = next.products[batch.gtin];
    if (!product || batch.status !== "active" || totalQty(next, batch.id) === 0) continue;
    const rule = next.rules[product.category] ?? defaultRule(product.category);
    const s = suggestMarkdown(product, diffDays(today, batch.expiryDate), rule);
    const live = next.markdowns.find((m) => m.batchId === batch.id && m.status !== "ended");
    if (!s) continue;
    if (live && live.status !== "suggested") {
      keep.add(live.id);
      continue;
    }
    if (live) {
      live.pct = s.pct;
      live.price = s.price;
      keep.add(live.id);
    } else {
      const id = nextId(next, "M");
      next.markdowns.push({
        id,
        batchId: batch.id,
        pct: s.pct,
        price: s.price,
        status: "suggested",
        stickerCode: `RS${id.slice(1)}`,
        approvedBy: null,
      });
      keep.add(id);
    }
  }
  next.markdowns = next.markdowns.filter((m) => m.status !== "suggested" || keep.has(m.id));
  return next;
}

export function decideMarkdown(
  state: StoreState,
  id: string,
  approve: boolean,
  actor: string,
  now: Date,
): StoreState {
  const next = cloneState(state);
  const m = next.markdowns.find((x) => x.id === id);
  if (m?.status !== "suggested") return state;
  m.status = approve ? "approved" : "ended";
  m.approvedBy = approve ? actor : null;
  const name = next.products[next.batches[m.batchId]?.gtin ?? ""]?.name ?? m.batchId;
  logAudit(
    next,
    actor,
    approve ? "markdown_approved" : "markdown_rejected",
    `${name} ${m.pct}% off`,
    now,
  );
  return next;
}

export const markdownForSticker = (state: StoreState, code: string): Markdown | undefined =>
  state.markdowns.find((m) => m.stickerCode === code.trim().toUpperCase());
