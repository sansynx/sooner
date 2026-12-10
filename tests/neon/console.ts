import { expect, type Page } from "@playwright/test";
import { loadEnv, owner } from "../db/helpers";

loadEnv();
export const APP = process.env.BASE_URL ?? "http://localhost:3400";

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set (run: node scripts/db.mjs secrets)`);
  return v;
};

/** Demo accounts. Credentials come from the environment (DEMO_*), never from the repository. */
export const people = {
  ravi: { id: "demo-ravi", name: "Ravi", role: "owner", pre: "DEMO_LOGIN" },
  asha: { id: "demo-asha", name: "Asha", role: "staff", pre: "DEMO_STAFF" },
  zoe: { id: "demo-zoe", name: "Zoe", role: "owner", pre: "DEMO_STOREB" },
} as const;
export type Who = keyof typeof people;

export async function signIn(page: Page, who: Who) {
  const p = people[who];
  await page.goto("/store/sign-in");
  await page.getByLabel("Email").fill(need(`${p.pre}_EMAIL`));
  await page.getByLabel("Password").fill(need(`${p.pre}_PASSWORD`));
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/store");
  await expect(page.getByTestId("whoami")).toHaveText(`${p.name}, ${p.role}`);
}

/** Money text such as "£1,234.50" to minor units. */
export const pence = (text: string) => Math.round(Number(text.replace(/[^0-9.]/g, "")) * 100);
export const stat = (page: Page, label: string) =>
  page.locator(`[data-stat="${label}"] [data-stat-value]`);

export const sql = (text: string, params: unknown[] = []) =>
  owner().query(text, params) as Promise<Array<Record<string, unknown>>>;
export const one = async (text: string, params: unknown[] = []) => (await sql(text, params))[0];
export const num = async (text: string, params: unknown[] = []) =>
  Number((await one(text, params))?.n ?? 0);

/** What Today and Reports should show, computed straight from the tables (not from app code). */
export async function truth(storeId: string) {
  const days = await sql(
    `with c as (select (now() at time zone timezone)::date as today from public.stores where id = $1)
     select (b.expiry_date - c.today) as d,
            sum(st.qty)::int as units,
            sum(st.qty * coalesce(p.unit_cost, round(p.base_price * 0.6)))::int as cost
     from public.batches b
     join public.stock st on st.batch_id = b.id
     join public.products p on p.store_id = b.store_id and p.gtin = b.gtin
     cross join c
     where b.store_id = $1 and b.status = 'active' and st.qty > 0
     group by 1`,
    [storeId],
  );
  const by = (n: number) => days.find((r) => Number(r.d) === n);
  const byDay = Array.from({ length: 14 }, (_, i) => Number(by(i)?.units ?? 0));
  const costDay = Array.from({ length: 14 }, (_, i) => Number(by(i)?.cost ?? 0));
  const resc = await one(
    `with c as (select (now() at time zone timezone)::date - 7 as wk from public.stores where id = $1)
     select coalesce(sum(l.qty), 0)::int as units,
            coalesce(sum(l.qty * l.unit_price), 0)::int as taken,
            coalesce(sum(l.qty * coalesce(p.unit_cost, round(p.base_price * 0.6))), 0)::int as avoided
     from public.sale_lines l
     join public.sales s on s.store_id = l.store_id and s.id = l.sale_id
     join public.products p on p.store_id = l.store_id and p.gtin = l.gtin
     cross join c
     where l.store_id = $1 and l.markdown_id is not null and (s.at at time zone 'utc')::date >= c.wk`,
    [storeId],
  );
  const waste = await one(
    `with c as (select (now() at time zone timezone)::date - 7 as wk, timezone from public.stores where id = $1)
     select coalesce(sum(w.value_at_cost) filter (where w.reason <> 'donated'), 0)::int as written_off,
            coalesce(sum(w.qty) filter (where w.reason = 'donated'), 0)::int as donated
     from public.waste_events w cross join c
     where w.store_id = $1 and (w.at at time zone c.timezone)::date >= c.wk`,
    [storeId],
  );
  const queue = await num(
    "select count(*)::int as n from public.markdowns where store_id = $1 and status = 'suggested'",
    [storeId],
  );
  return {
    expiringSoon: byDay.slice(0, 4).reduce((a, b) => a + b, 0),
    byDay,
    atRisk: costDay.slice(0, 7).reduce((a, b) => a + b, 0),
    atRiskNext: costDay.slice(7).reduce((a, b) => a + b, 0),
    rescueUnits: Number(resc?.units),
    rescueValue: Number(resc?.taken),
    wasteAvoided: Number(resc?.avoided),
    writtenOff: Number(waste?.written_off),
    donated: Number(waste?.donated),
    queue,
  };
}

/** Today's figures as shown on screen. */
export async function readToday(page: Page) {
  await page.goto("/store");
  await expect(page.getByRole("heading", { name: "Markdown queue" })).toBeVisible();
  const text = async (l: string) => ((await stat(page, l).textContent()) ?? "").trim();
  await page.getByRole("button", { name: "View as table" }).first().click();
  const cells = await page.locator("table td").allInnerTexts();
  const queueButtons = await page.getByRole("button", { name: /^Approve (?!all)/ }).count();
  return {
    atRisk: pence(await text("At risk this week, valued at cost")),
    expiringSoon: Number(await text("Expiring within 3 days")),
    rescueUnits: Number(await text("Rescue sales this week")),
    wasteAvoided: pence(await text("Waste avoided")),
    byDay: cells.map(Number),
    queueShown: queueButtons,
  };
}

/** Inline alerts, without Next's empty route announcer (which also has role=alert). */
export const alertOf = (page: Page) =>
  page.locator('[role="alert"]:not(#__next-route-announcer__)');
