import { getDb } from "./db";

export type PublicDeal = {
  name: string;
  price: number;
  was: number;
  expiry: string;
  dateType: "use_by" | "best_before" | "sell_by";
  currency: string;
  region: "in" | "uk" | "us";
};

/** The store code in a URL: "store" means the demo store. Null when it is not a valid code. */
export function storeCode(param: string): string | null {
  const code = param === "store" ? (process.env.NEXT_PUBLIC_DEMO_STORE_CODE ?? "MARLOW") : param;
  return /^[A-Za-z0-9]{2,12}$/.test(code) ? code : null;
}

/** Today's public rescue items for one store, from the security-definer `published_deals` function. Null when the database is unavailable. */
export async function loadDeals(
  code: string,
): Promise<{ store: string | null; deals: PublicDeal[] } | null> {
  const db = getDb();
  if (!db) return null;
  const rows = await db.query(
    "select store_name, currency, region, name, price, was, to_char(expiry, 'YYYY-MM-DD') as expiry, date_type from public.published_deals($1)",
    [code],
  );
  return {
    store: rows[0] ? String(rows[0].store_name) : null,
    deals: rows.map((r) => ({
      name: String(r.name),
      price: Number(r.price),
      was: Number(r.was),
      expiry: String(r.expiry),
      dateType: r.date_type as PublicDeal["dateType"],
      currency: String(r.currency),
      region: String(r.region) === "IN" ? "in" : String(r.region) === "US" ? "us" : "uk",
    })),
  };
}
