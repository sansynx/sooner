import type { StoreState } from "@/lib/engine/state";
import type { MarkdownRule } from "@/lib/markdown";
import type { Currency } from "@/lib/money";
import type { CategoryId, Location, Region } from "@/lib/types";
import { getDb, type Row } from "./db";
import type { Ctx } from "./session";

const REGION: Record<string, Region> = { IN: "in", GB: "uk", US: "us" };
export const regionToDb = (r: Region) => (r === "in" ? "IN" : r === "uk" ? "GB" : "US");
const D = (col: string) => `to_char(${col}, 'YYYY-MM-DD')`;

/**
 * Reads everything the console shows for one store, as the signed-in user, in one transaction.
 * Row level security scopes every table to the stores this user belongs to, so a wrong store id
 * returns nothing rather than someone else's data. With `refresh`, markdown suggestions are
 * recomputed first (public.suggest_markdowns) so Today and Rescue never show stale ones.
 */
export async function loadState(ctx: Ctx, opts: { refresh?: boolean } = {}): Promise<StoreState> {
  const db = getDb();
  if (!db) throw new Error("The store database is not configured.");
  const id = [ctx.storeId];
  const q = (text: string) => ({ text, params: id });
  const results = await db.asUser(ctx.userId, [
    ...(opts.refresh ? [q("select * from public.suggest_markdowns($1)")] : []),
    q(
      "select id, name, code, region, timezone, currency, sale_cutoff from public.stores where id = $1",
    ),
    q(
      "select gtin, name, category, default_date, min_shelf_days, base_price, unit_cost, freezable, regulated from public.products where store_id = $1",
    ),
    q(
      `select id, gtin, lot, sscc, source_ref, ${D("expiry_date")} as expiry, date_type, ${D("received_at")} as received, received_qty, status, estimated, short_dated from public.batches where store_id = $1`,
    ),
    q("select batch_id, location, qty from public.stock where store_id = $1 and qty > 0"),
    q(
      "select id, batch_id, pct, price, status, sticker_code, approved_by from public.markdowns where store_id = $1",
    ),
    q("select category, ladder, floor_pct, max_pct from public.markdown_rules where store_id = $1"),
    q("select id, at, total from public.sales where store_id = $1 order by at desc limit 300"),
    q(
      "select sale_id, line_no, gtin, name, batch_id, qty, unit_price, markdown_id from public.sale_lines where store_id = $1 order by sale_id, line_no",
    ),
    q(
      `select w.id, w.batch_id, w.qty, w.reason, w.value_at_cost, ${D("(w.at at time zone s.timezone)")} as day from public.waste_events w join public.stores s on s.id = w.store_id where w.store_id = $1`,
    ),
    q(
      "select at, actor, action, detail from public.audit_log where store_id = $1 order by id desc limit 200",
    ),
  ]);
  const [store, products, batches, stock, markdowns, rules, sales, lines, waste, audit] = (
    opts.refresh ? results.slice(1) : results
  ) as Row[][];
  const s = store?.[0];
  if (!s) throw new Error("This store is not available to your account.");

  const linesBySale = new Map<string, StoreState["sales"][number]["lines"]>();
  for (const l of lines ?? []) {
    const list = linesBySale.get(String(l.sale_id)) ?? [];
    list.push({
      gtin: String(l.gtin),
      name: String(l.name),
      batchId: l.batch_id ? String(l.batch_id) : null,
      qty: Number(l.qty),
      unitPrice: Number(l.unit_price),
      markdownId: l.markdown_id ? String(l.markdown_id) : null,
      location: null,
    });
    linesBySale.set(String(l.sale_id), list);
  }

  const state: StoreState = {
    store: {
      id: String(s.id),
      name: String(s.name),
      code: String(s.code),
      region: REGION[String(s.region)] ?? "uk",
      timezone: String(s.timezone),
      currency: String(s.currency) as Currency,
      saleCutoff: String(s.sale_cutoff),
    },
    products: Object.fromEntries(
      (products ?? []).map((p) => [
        String(p.gtin),
        {
          gtin: String(p.gtin),
          name: String(p.name),
          category: String(p.category) as CategoryId,
          defaultDateType: p.default_date as "use_by",
          minShelfLifeDays: Number(p.min_shelf_days),
          basePrice: Number(p.base_price),
          unitCost: p.unit_cost === null ? null : Number(p.unit_cost),
          freezable: Boolean(p.freezable),
          regulated: Boolean(p.regulated),
        },
      ]),
    ),
    batches: Object.fromEntries(
      (batches ?? []).map((b) => [
        String(b.id),
        {
          id: String(b.id),
          gtin: String(b.gtin),
          lot: b.lot === null ? null : String(b.lot),
          sscc: b.sscc === null ? null : String(b.sscc),
          sourceRef: String(b.source_ref),
          expiryDate: String(b.expiry),
          dateType: b.date_type as "use_by",
          receivedAt: String(b.received),
          receivedQty: Number(b.received_qty),
          status: b.status as "active",
          estimated: Boolean(b.estimated),
          shortDated: Boolean(b.short_dated),
        },
      ]),
    ),
    stock: (stock ?? []).map((r) => ({
      batchId: String(r.batch_id),
      location: r.location as Location,
      qty: Number(r.qty),
    })),
    markdowns: (markdowns ?? []).map((m) => ({
      id: String(m.id),
      batchId: String(m.batch_id),
      pct: Number(m.pct),
      price: Number(m.price),
      status: m.status as "suggested",
      stickerCode: String(m.sticker_code),
      approvedBy: m.approved_by === null ? null : String(m.approved_by),
    })),
    rules: Object.fromEntries(
      (rules ?? []).map((r) => [
        String(r.category),
        {
          ladder: r.ladder,
          floorPct: Number(r.floor_pct),
          maxPct: Number(r.max_pct),
        } as MarkdownRule,
      ]),
    ),
    sales: (sales ?? []).map((r) => ({
      id: String(r.id),
      at: new Date(r.at as string).toISOString(),
      total: Number(r.total),
      lines: linesBySale.get(String(r.id)) ?? [],
    })),
    waste: (waste ?? []).map((w) => ({
      id: String(w.id),
      batchId: String(w.batch_id),
      qty: Number(w.qty),
      reason: w.reason as "expired",
      valueAtCost: Number(w.value_at_cost),
      at: String(w.day),
    })),
    audit: (audit ?? []).map((a) => ({
      at: new Date(a.at as string).toISOString(),
      actor: String(a.actor),
      action: String(a.action),
      detail: String(a.detail),
    })),
    seq: 0,
  };
  return state;
}
