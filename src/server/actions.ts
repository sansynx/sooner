"use server";

import { z } from "zod";
import { makeTxnCode, signBasketParts } from "@/lib/basket";
import { CATEGORY_IDS, isTrackedForShopper } from "@/lib/categories";
import { diffDays, todayIn } from "@/lib/dates";
import { type ReceiveInput, type ReceiveOutcome, receive } from "@/lib/engine/receiving";
import {
  adjustStock,
  type Sale,
  type SaleLine,
  type StoreState,
  type WasteReason,
} from "@/lib/engine/state";
import { moveStock, recordWaste } from "@/lib/engine/stock";
import { type AddResult, addScan, type Scan } from "@/lib/engine/till";
import { normaliseGtin } from "@/lib/gs1";
import { sellability } from "@/lib/sellable";
import type { Location, Product } from "@/lib/types";
import { getDb } from "./db";
import { env } from "./env";
import { type Ctx, requireStore } from "./session";
import { getSigner } from "./signing";
import { loadState, regionToDb } from "./store-data";

/** Runs statements as the signed-in user in one transaction. Errors from the database are mapped to plain messages. */
async function exec(ctx: Ctx, statements: Array<{ text: string; params?: unknown[] }>) {
  const db = getDb();
  if (!db) throw new Error("The store database is not configured.");
  return db.asUser(ctx.userId, statements);
}

function plain(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/not enough|only a manager|cannot go on sale|not a member|invalid move|quantity/i.test(m))
    return m.replace(/^.*?:\s*/, "").replace(/^error:\s*/i, "");
  return "That did not go through. Refresh and try again.";
}

/** Any 8-4-4-4-12 hex id: seeded batches use md5-derived ids, which are not RFC 4122 versions. */
const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const location = z.enum(["backroom", "shelf", "rescue"]);

export async function refreshAction(): Promise<{ state: StoreState }> {
  const ctx = await requireStore();
  return { state: await loadState(ctx, { refresh: true }) };
}

const receiveInput = z.object({
  gtin: z.string().min(8).max(14),
  qty: z.number().int().min(1).max(100000),
  sourceRef: z.string().min(1).max(60),
  lot: z.string().max(40).nullish(),
  sscc: z.string().max(20).nullish(),
  productionDate: z.string().nullish(),
  expiry: z.string().nullish(),
  dateType: z.enum(["use_by", "best_before", "sell_by"]).optional(),
});

/** Commits a delivery. The engine decides what is accepted, quarantined, short-dated or a duplicate; receive_batch stores it. */
export async function receiveAction(
  inputs: ReceiveInput[],
): Promise<{ state: StoreState; outcomes: ReceiveOutcome[] }> {
  const ctx = await requireStore();
  const list = z.array(receiveInput).max(500).parse(inputs) as ReceiveInput[];
  let cur = await loadState(ctx);
  const outcomes: ReceiveOutcome[] = [];
  for (const input of list) {
    const r = receive(cur, input, ctx.userId, new Date());
    cur = r.state;
    if (r.outcome.kind === "accepted" || r.outcome.kind === "quarantined") {
      const b = r.outcome.batch;
      try {
        const [rows] = await exec(ctx, [
          {
            text: "select public.receive_batch($1, $2, $3, $4, $5::date, $6, $7, 'backroom', $8, $9, $10, $11) as id",
            params: [
              ctx.storeId,
              b.gtin,
              b.lot,
              b.sourceRef,
              b.expiryDate,
              b.dateType,
              b.receivedQty,
              b.estimated,
              b.shortDated,
              b.status,
              b.sscc,
            ],
          },
        ]);
        outcomes.push({ ...r.outcome, batch: { ...b, id: String(rows?.[0]?.id ?? b.id) } });
      } catch (e) {
        outcomes.push({ kind: "rejected", message: plain(e) });
      }
    } else outcomes.push(r.outcome);
  }
  return { state: await loadState(ctx, { refresh: true }), outcomes };
}

export async function addProductAction(
  p: Product,
): Promise<{ state: StoreState; message?: string }> {
  const ctx = await requireStore();
  const gtin = normaliseGtin(p.gtin);
  if (!gtin) return { state: await loadState(ctx), message: "This product code is not valid." };
  z.object({
    name: z.string().min(1).max(120),
    basePrice: z.number().int().min(0).max(10_000_000),
  }).parse(p);
  try {
    await exec(ctx, [
      {
        text: `insert into public.products (store_id, gtin, name, category, default_date, min_shelf_days, base_price, unit_cost, freezable, regulated)
               values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
               on conflict (store_id, gtin) do update set name = excluded.name, category = excluded.category, base_price = excluded.base_price`,
        params: [
          ctx.storeId,
          gtin,
          p.name,
          z.enum(CATEGORY_IDS as [string, ...string[]]).parse(p.category),
          p.defaultDateType,
          p.minShelfLifeDays,
          p.basePrice,
          p.unitCost,
          p.freezable,
          p.regulated,
        ],
      },
    ]);
    return { state: await loadState(ctx) };
  } catch {
    return { state: await loadState(ctx), message: "Only a manager or owner can add products." };
  }
}

export async function moveAction(
  batchId: string,
  from: Location,
  to: Location,
  qty: number,
): Promise<{ ok: boolean; message?: string; state: StoreState }> {
  const ctx = await requireStore();
  uuid.parse(batchId);
  location.parse(from);
  location.parse(to);
  const before = await loadState(ctx);
  const check = moveStock(before, batchId, from, to, qty, ctx.userId, new Date());
  if (!check.ok) return { ok: false, message: check.message, state: before };
  try {
    await exec(ctx, [
      {
        text: "select public.move_stock($1, $2, $3, $4, $5)",
        params: [ctx.storeId, batchId, from, to, qty],
      },
    ]);
  } catch (e) {
    return { ok: false, message: plain(e), state: before };
  }
  return { ok: true, state: await loadState(ctx, { refresh: true }) };
}

export async function wasteAction(
  batchId: string,
  from: Location,
  qty: number,
  reason: WasteReason,
): Promise<{ ok: boolean; message?: string; state: StoreState }> {
  const ctx = await requireStore();
  uuid.parse(batchId);
  location.parse(from);
  z.enum(["expired", "damaged", "returned", "donated"]).parse(reason);
  const before = await loadState(ctx);
  const check = recordWaste(before, batchId, from, qty, reason, ctx.userId, new Date());
  if (!check.ok) return { ok: false, message: check.message, state: before };
  try {
    await exec(ctx, [
      {
        text: "select public.record_waste($1, $2, $3, $4, $5)",
        params: [ctx.storeId, batchId, from, qty, reason],
      },
    ]);
  } catch (e) {
    return { ok: false, message: plain(e), state: before };
  }
  return { ok: true, state: await loadState(ctx, { refresh: true }) };
}

export async function decideMarkdownsAction(
  ids: string[],
  approve: boolean,
): Promise<{ ok: boolean; message?: string; state: StoreState }> {
  const ctx = await requireStore();
  z.array(uuid).max(200).parse(ids);
  try {
    await exec(
      ctx,
      ids.map((id) => ({
        text: "select public.decide_markdown($1, $2, $3)",
        params: [ctx.storeId, id, approve],
      })),
    );
  } catch (e) {
    return { ok: false, message: plain(e), state: await loadState(ctx) };
  }
  return { ok: true, state: await loadState(ctx, { refresh: true }) };
}

const scanSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("gtin"), gtin: z.string().max(40) }),
  z.object({ kind: z.literal("label"), gtin: z.string().max(40), lot: z.string().max(40) }),
  z.object({ kind: z.literal("sticker"), code: z.string().max(20) }),
]);
const cartLine = z.object({
  gtin: z.string().max(14),
  name: z.string().max(120),
  batchId: uuid.nullable(),
  qty: z.number().int().min(1).max(10000),
  unitPrice: z.number().int().min(0),
  markdownId: uuid.nullable(),
  location: location.nullable(),
  override: z.boolean().optional(),
});

/** Adds a scan to the till. Nothing is written: stock is reserved on screen only, and paid atomically in sell(). */
export type ScanResult =
  | { ok: true; lines: SaleLine[]; notes: string[] }
  | Extract<AddResult, { ok: false }>;

export async function scanAction(
  cart: SaleLine[],
  scan: Scan,
  qty: number,
  managerOverride: boolean,
): Promise<ScanResult> {
  const ctx = await requireStore();
  const lines = z.array(cartLine).max(300).parse(cart) as SaleLine[];
  const s = scanSchema.parse(scan) as Scan;
  z.number().int().min(1).max(999).parse(qty);
  const state = await loadState(ctx, { refresh: true });
  for (const l of lines)
    if (l.batchId && l.location) adjustStock(state, l.batchId, l.location, -l.qty);
  // Only owners and managers can override a date; the till staff role cannot, whatever the client sends.
  const allowed = managerOverride && ctx.role !== "staff";
  const r = addScan(state, s, qty, { managerOverride: allowed, actor: ctx.userId }, new Date());
  if (!r.ok) return r;
  // The state is discarded: the till never persists a scan. Lines sold past their date carry the override flag.
  const now = new Date();
  const flagged = r.lines.map((l) => {
    const b = l.batchId ? state.batches[l.batchId] : undefined;
    const p = b && state.products[b.gtin];
    return allowed && b && p && sellability(b, p, state.store, now).kind !== "sell"
      ? { ...l, override: true }
      : l;
  });
  return { ok: true, lines: flagged, notes: r.notes };
}

export async function payAction(
  saleId: string,
  cart: SaleLine[],
): Promise<{ ok: boolean; message?: string; sale?: Sale; state: StoreState }> {
  const ctx = await requireStore();
  const id = z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9-]+$/)
    .parse(saleId);
  const lines = z.array(cartLine).min(1).max(300).parse(cart);
  const groups = new Map<
    string,
    { gtin: string; qty: number; batch?: string; location?: string; override?: boolean }
  >();
  for (const l of lines) {
    const k = [l.gtin, l.batchId, l.location, l.override].join("|");
    const g = groups.get(k);
    if (g) g.qty += l.qty;
    else
      groups.set(k, {
        gtin: l.gtin,
        qty: l.qty,
        ...(l.batchId ? { batch: l.batchId } : {}),
        ...(l.location ? { location: l.location } : {}),
        ...(l.override && ctx.role !== "staff" ? { override: true } : {}),
      });
  }
  try {
    await exec(ctx, [
      {
        text: "select public.sell($1, $2, $3::jsonb) as total",
        params: [ctx.storeId, id, JSON.stringify([...groups.values()])],
      },
    ]);
  } catch (e) {
    return { ok: false, message: plain(e), state: await loadState(ctx, { refresh: true }) };
  }
  const state = await loadState(ctx, { refresh: true });
  return { ok: true, sale: state.sales.find((s) => s.id === id), state };
}

/** Signed receipt links for a sale the user can see. Uses the real signing key; the store code comes from the database. */
export async function receiptAction(
  saleId: string,
): Promise<{ links: string[]; note: string | null }> {
  const ctx = await requireStore();
  const id = z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9-]+$/)
    .parse(saleId);
  const signer = await getSigner();
  if (!signer) return { links: [], note: "Receipt codes are not switched on for this site yet." };
  const [rows, store] = await exec(ctx, [
    {
      text: `select l.name, l.qty, to_char(b.expiry_date, 'YYYY-MM-DD') as expiry, b.date_type, b.lot, p.category
             from public.sale_lines l
             join public.batches b on b.id = l.batch_id
             join public.products p on p.store_id = l.store_id and p.gtin = l.gtin
             where l.store_id = $1 and l.sale_id = $2 order by l.line_no`,
      params: [ctx.storeId, id],
    },
    {
      text: "select code, region, timezone from public.stores where id = $1",
      params: [ctx.storeId],
    },
  ]);
  const st = store?.[0];
  if (!st) return { links: [], note: "Store not found." };
  const today = todayIn(String(st.timezone), new Date());
  const items = (rows ?? [])
    .filter(
      (r) => isTrackedForShopper(r.category as never) && diffDays(today, String(r.expiry)) <= 90,
    )
    .map((r) => ({
      name: String(r.name),
      qty: Number(r.qty),
      expiry: String(r.expiry),
      dateType: r.date_type as "use_by",
      category: r.category as never,
      ...(r.lot ? { batch: String(r.lot).slice(0, 12) } : {}),
    }));
  if (!items.length) return { links: [], note: "Nothing on this sale needs an expiry reminder." };
  const region = String(st.region) === "IN" ? "in" : String(st.region) === "US" ? "us" : "uk";
  const links = await signBasketParts(
    { store: String(st.code), txn: makeTxnCode(), date: today, region, items },
    signer.kid,
    signer.privateKey,
    `${env().NEXT_PUBLIC_APP_URL}/b#`,
  );
  return { links, note: null };
}

const settings = z.object({
  name: z.string().min(1).max(80),
  region: z.enum(["in", "uk", "us"]),
  currency: z.enum(["INR", "GBP", "USD", "EUR", "AED", "AUD", "CAD", "SGD"]),
  saleCutoff: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});

export async function updateStoreAction(
  patch: unknown,
): Promise<{ ok: boolean; message?: string; state: StoreState }> {
  const ctx = await requireStore();
  const before = await loadState(ctx);
  const merged = settings.safeParse({ ...before.store, ...(patch as object) });
  if (!merged.success) return { ok: false, message: "Check the store details.", state: before };
  const v = merged.data;
  try {
    await exec(ctx, [
      {
        text: "select public.update_store($1, $2, $3, $4, $5)",
        params: [ctx.storeId, v.name, regionToDb(v.region), v.currency, v.saleCutoff],
      },
    ]);
  } catch (e) {
    return { ok: false, message: plain(e), state: before };
  }
  return { ok: true, state: await loadState(ctx) };
}

const rule = z.object({
  ladder: z
    .array(
      z.object({
        daysLeft: z.number().int().min(0).max(120),
        pct: z.number().int().min(1).max(100),
      }),
    )
    .max(8),
  floorPct: z.number().int().min(0).max(100),
  maxPct: z.number().int().min(0).max(100),
});

export async function setRuleAction(
  category: string,
  r: unknown,
): Promise<{ ok: boolean; message?: string; state: StoreState }> {
  const ctx = await requireStore();
  const cat = z.enum(CATEGORY_IDS as [string, ...string[]]).parse(category);
  const v = rule.parse(r);
  try {
    await exec(ctx, [
      {
        text: `insert into public.markdown_rules (store_id, category, ladder, floor_pct, max_pct) values ($1,$2,$3::jsonb,$4,$5)
               on conflict (store_id, category) do update set ladder = excluded.ladder, floor_pct = excluded.floor_pct, max_pct = excluded.max_pct`,
        params: [ctx.storeId, cat, JSON.stringify(v.ladder), v.floorPct, v.maxPct],
      },
    ]);
  } catch {
    return {
      ok: false,
      message: "Only a manager or owner can change markdown rules.",
      state: await loadState(ctx),
    };
  }
  return { ok: true, state: await loadState(ctx, { refresh: true }) };
}
