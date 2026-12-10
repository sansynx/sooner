import { writeFileSync } from "node:fs";
import type { Browser, BrowserContextOptions } from "@playwright/test";
import { test } from "@playwright/test";
import { signBasketParts } from "@/lib/basket";
import { todayIn } from "@/lib/dates";
import { getDb } from "@/server/db";
import { getSigner } from "@/server/signing";
import { loadEnv, MARLOW, owner, resetTestBranch, testRuntimeUrl } from "../db/helpers";

loadEnv();
const APP = process.env.BASE_URL ?? "http://localhost:3400";

export const TABLES = [
  "stores",
  "store_members",
  "signing_keys",
  "products",
  "batches",
  "stock",
  "markdown_rules",
  "markdowns",
  "sales",
  "sale_lines",
  "waste_events",
  "grns",
  "audit_log",
] as const;

export async function rowCounts(): Promise<Record<string, number>> {
  const sql = owner();
  const out: Record<string, number> = {};
  for (const t of TABLES)
    out[t] = Number((await sql.query(`select count(*)::int as n from public.${t}`))[0]?.n);
  return out;
}

export type Baskets = {
  good: string;
  unknownKid: string;
  revokedKid: string;
  items: { name: string; expiry: string }[];
};

/** Resets the test branch, makes a real sale as Marlow staff and signs baskets with the real key. */
export async function makeBaskets(): Promise<Baskets> {
  resetTestBranch();
  const db = getDb(testRuntimeUrl());
  const signer = await getSigner();
  if (!db || !signer) throw new Error("database or signing key is not configured");
  await db.asUser("demo-asha", [
    {
      text: "select public.sell($1, $2, $3::jsonb)",
      params: [
        MARLOW,
        `P-${Date.now()}`,
        JSON.stringify([
          { gtin: "05000169005743", qty: 2 }, // milk, 1 day
          { gtin: "05000169005774", qty: 1 }, // sourdough, today
          { gtin: "05000169005781", qty: 1 }, // strawberries, 2 days
          { gtin: "05000169005750", qty: 1 }, // yoghurt, 2 days
        ]),
      ],
    },
  ]);
  const lines = await owner().query(
    `select p.name, l.qty::int as qty, b.expiry_date::text as expiry, p.category, b.date_type
     from public.sale_lines l join public.batches b on b.id = l.batch_id
     join public.products p on p.store_id = b.store_id and p.gtin = b.gtin
     where l.store_id = $1 order by b.expiry_date`,
    [MARLOW],
  );
  const items = lines.map((l) => ({
    name: String(l.name),
    qty: Number(l.qty),
    expiry: String(l.expiry),
    dateType: l.date_type as "use_by",
    category: l.category as "dairy",
  }));
  const base = {
    store: "MARLOW",
    date: todayIn("Europe/London", new Date()),
    region: "uk" as const,
    items,
  };
  const sign = async (kid: string, txn: string) =>
    (await signBasketParts({ ...base, txn }, kid, signer.privateKey, `${APP}/b#`))[0] as string;
  // A second key id that exists but is revoked, and a third that is unknown to the registry.
  await owner().query(
    `insert into public.signing_keys (store_id, kid, public_jwk, revoked_at)
     select store_id, 'k-revoked', public_jwk, now() from public.signing_keys where kid = $1
     on conflict do nothing`,
    [signer.kid],
  );
  const good = await sign(signer.kid, "GOODTXN1");
  const unknownKid = await sign("k-unknown", "UNKNTXN1");
  const revokedKid = await sign("k-revoked", "REVOKED1");
  writeFileSync(".local/artifacts/shopper-good-link.txt", good);
  return { good, unknownKid, revokedKid, items };
}

/** A new context that keeps the project's device profile (iPhone, desktop) which browser.newContext() would drop. */
export function projectContext(browser: Browser, extra: BrowserContextOptions = {}) {
  const u = test.info().project.use;
  return browser.newContext({
    viewport: u.viewport ?? null,
    userAgent: u.userAgent,
    deviceScaleFactor: u.deviceScaleFactor,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
    ...extra,
  });
}
