import { writeFileSync } from "node:fs";
import jsQR from "jsqr";
import { encode } from "uqr";
import { beforeAll, describe, expect, test } from "vitest";
import { decodeBasket, signBasketParts, verifyBasket } from "@/lib/basket";
import { diffDays, todayIn } from "@/lib/dates";
import { parseGs1 } from "@/lib/gs1";
import { suggestMarkdown } from "@/lib/markdown";
import { getDb } from "@/server/db";
import { getSigner } from "@/server/signing";
import {
  CHICKEN,
  KINGS,
  loadEnv,
  MARLOW,
  MILK,
  owner,
  resetTestBranch,
  testRuntimeUrl,
} from "./helpers";

loadEnv();
const GS = "\u001d";
const RAVI = "demo-ravi"; // owner of Marlow Road Market
const ASHA = "demo-asha"; // staff at Marlow Road Market
const ZOE = "demo-zoe"; // owner of Kingsway Foods, a different store

const db = () => {
  const d = getDb(testRuntimeUrl());
  if (!d) throw new Error("no database");
  return d;
};
const as = async (uid: string, text: string, params: unknown[] = []) =>
  (await db().asUser(uid, [{ text, params }]))[0] ?? [];
const truth = (text: string, params: unknown[] = []) => owner().query(text, params);
const num = (v: unknown) => Number(v);

beforeAll(() => resetTestBranch());

describe("runtime role", () => {
  test("is not a superuser, cannot bypass RLS, and sees nothing without a user", async () => {
    const [r] = await truth(
      "select rolsuper, rolbypassrls from pg_roles where rolname = 'app_runtime'",
    );
    expect(r).toEqual({ rolsuper: false, rolbypassrls: false });
    expect((await db().query("select count(*)::int as n from public.stores"))[0]).toEqual({ n: 0 });
  });
});

describe("dashboard numbers match independent SQL", () => {
  test("units expiring within 3 days (TypeScript over RLS rows equals a SQL aggregate)", async () => {
    const today = todayIn("Europe/London", new Date());
    const rows = await as(
      RAVI,
      `select b.expiry_date::text as expiry, s.qty from public.batches b join public.stock s on s.batch_id = b.id
       where b.store_id = $1 and b.status = 'active'`,
      [MARLOW],
    );
    const fromApp = rows
      .filter((r) => diffDays(today, String(r.expiry)) <= 3)
      .reduce((n, r) => n + num(r.qty), 0);
    const [sql] = await truth(
      `select coalesce(sum(s.qty), 0)::int as n from public.batches b join public.stock s on s.batch_id = b.id
       where b.store_id = $1 and b.status = 'active'
         and b.expiry_date - (now() at time zone 'Europe/London')::date <= 3`,
      [MARLOW],
    );
    expect(fromApp).toBe(num(sql?.n));
    expect(fromApp).toBeGreaterThan(0);
  });

  test("the 14-day chart buckets equal the batches", async () => {
    const today = todayIn("Europe/London", new Date());
    const rows = await as(
      RAVI,
      `select b.expiry_date::text as expiry, sum(s.qty)::int as qty from public.batches b
       join public.stock s on s.batch_id = b.id where b.store_id = $1 group by 1`,
      [MARLOW],
    );
    const buckets = new Map<number, number>();
    for (const r of rows) {
      const d = diffDays(today, String(r.expiry));
      if (d >= 0 && d < 14) buckets.set(d, (buckets.get(d) ?? 0) + num(r.qty));
    }
    const [sql] = await truth(
      `select coalesce(sum(s.qty), 0)::int as n from public.batches b join public.stock s on s.batch_id = b.id
       where b.store_id = $1 and b.expiry_date - (now() at time zone 'Europe/London')::date between 0 and 13`,
      [MARLOW],
    );
    expect([...buckets.values()].reduce((a, b) => a + b, 0)).toBe(num(sql?.n));
  });

  test("the markdown queue from suggest_markdowns equals the TypeScript ladder", async () => {
    const today = todayIn("Europe/London", new Date());
    const queue = await as(RAVI, "select * from public.suggest_markdowns($1)", [MARLOW]);
    expect(queue.length).toBeGreaterThan(0);
    const inputs = await as(
      RAVI,
      `select b.id as batch_id, b.expiry_date::text as expiry, p.base_price, p.unit_cost, r.ladder, r.floor_pct, r.max_pct
       from public.batches b join public.products p on p.store_id = b.store_id and p.gtin = b.gtin
       join public.markdown_rules r on r.store_id = b.store_id and r.category = p.category
       where b.store_id = $1 and b.status = 'active'
         and exists (select 1 from public.stock s where s.batch_id = b.id and s.qty > 0)`,
      [MARLOW],
    );
    const expected = inputs
      .map((r) => ({
        id: String(r.batch_id),
        s: suggestMarkdown(
          { basePrice: num(r.base_price), unitCost: r.unit_cost == null ? null : num(r.unit_cost) },
          diffDays(today, String(r.expiry)),
          { ladder: r.ladder as never, floorPct: num(r.floor_pct), maxPct: num(r.max_pct) },
        ),
      }))
      .filter((x) => x.s)
      .map((x) => ({ id: x.id, pct: x.s?.pct, price: x.s?.price }))
      .sort((a, b) => a.id.localeCompare(b.id));
    const actual = queue
      .map((q) => ({ id: String(q.batch_id), pct: num(q.pct), price: num(q.price) }))
      .sort((a, b) => a.id.localeCompare(b.id));
    expect(actual).toEqual(expected);
    // and the rows were stored as suggestions
    const [stored] = await truth(
      "select count(*)::int as n from public.markdowns where store_id = $1 and status = 'suggested'",
      [MARLOW],
    );
    expect(num(stored?.n)).toBe(actual.length);
  });
});

describe("receiving a delivery", () => {
  const today = todayIn("Europe/London", new Date());
  const yymmdd = (iso: string) => iso.slice(2).replaceAll("-", "");
  const expiry = (days: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const label = (lot: string, days: number, count: number) =>
    `01${MILK}17${yymmdd(expiry(days))}10${lot}${GS}37${count}`;

  async function receive(raw: string, ref: string, shortAfter = 3) {
    const parsed = parseGs1(raw, today);
    if (!parsed.ok) return { ok: false as const, message: parsed.message };
    const v = parsed.value;
    const days = diffDays(today, v.expiry ?? "");
    const rows = await as(
      ASHA,
      "select public.receive_batch($1, $2, $3, $4, $5::date, 'use_by', $6, 'backroom', false, $7) as id",
      [MARLOW, v.gtin, v.lot ?? null, ref, v.expiry, v.count ?? 1, days < shortAfter],
    );
    return { ok: true as const, id: String(rows[0]?.id), expiry: v.expiry, count: v.count };
  }

  test("a valid GS1 label creates a batch and stock with the right expiry and quantity", async () => {
    const r = await receive(label("LOT9", 6, 12), "DN-1001");
    if (!r.ok) throw new Error(r.message);
    const [b] = await truth(
      "select expiry_date::text as e, received_qty, short_dated from public.batches where id = $1",
      [r.id],
    );
    const [s] = await truth("select location, qty from public.stock where batch_id = $1", [r.id]);
    expect(b).toMatchObject({ e: expiry(6), received_qty: 12, short_dated: false });
    expect(s).toMatchObject({ location: "backroom", qty: 12 });
    const [g] = await truth(
      "select line_count from public.grns where store_id = $1 and source_ref = 'DN-1001'",
      [MARLOW],
    );
    expect(num(g?.line_count)).toBe(1);
  });

  test("an invalid label is refused before anything is written", async () => {
    const before = await truth(
      "select count(*)::int as n from public.batches where store_id = $1",
      [MARLOW],
    );
    const r = await receive(`01${MILK.slice(0, 13)}9${GS}17261301`, "DN-BAD");
    expect(r.ok).toBe(false);
    const after = await truth("select count(*)::int as n from public.batches where store_id = $1", [
      MARLOW,
    ]);
    expect(after[0]?.n).toBe(before[0]?.n);
  });

  test("scanning the same delivery line twice is a no-op", async () => {
    const first = await receive(label("LOTD", 7, 5), "DN-1002");
    const again = await receive(label("LOTD", 7, 5), "DN-1002");
    if (!first.ok || !again.ok) throw new Error("receive failed");
    expect(again.id).toBe(first.id);
    const [s] = await truth("select sum(qty)::int as n from public.stock where batch_id = $1", [
      first.id,
    ]);
    expect(num(s?.n)).toBe(5);
  });

  test("a short-dated batch is flagged", async () => {
    const r = await receive(label("LOTS", 1, 4), "DN-1003");
    if (!r.ok) throw new Error(r.message);
    const [b] = await truth("select short_dated from public.batches where id = $1", [r.id]);
    expect(b?.short_dated).toBe(true);
  });
});

describe("markdown approval", () => {
  test("a manager approves, staff cannot, and the stored price is the suggested price", async () => {
    const [m] = await truth(
      "select id, pct, price from public.markdowns where store_id = $1 and status = 'suggested' order by id limit 1",
      [MARLOW],
    );
    expect(m).toBeTruthy();
    const staff = await as(
      ASHA,
      "update public.markdowns set status = 'approved' where id = $1 returning id",
      [m?.id],
    );
    expect(staff).toHaveLength(0);
    const mgr = await as(
      RAVI,
      "update public.markdowns set status = 'approved', approved_by = $2 where id = $1 returning id",
      [m?.id, RAVI],
    );
    expect(mgr).toHaveLength(1);
    const [after] = await truth(
      "select status, price, pct, sticker_code from public.markdowns where id = $1",
      [m?.id],
    );
    expect(after).toMatchObject({ status: "approved", price: m?.price, pct: m?.pct });
    expect(String(after?.sticker_code)).toMatch(/^RS[0-9A-F]{6}$/);
  });
});

describe("till", () => {
  test("FEFO takes the earliest batch first and decrements stock", async () => {
    await as(
      ASHA,
      "select public.move_stock($1, md5('marlow:' || $2 || 'M-B')::uuid, 'backroom', 'shelf', 6)",
      [MARLOW, MILK],
    );
    const [a0] = await truth(
      "select qty from public.stock where batch_id = md5('marlow:' || $1 || 'M-A')::uuid and location = 'shelf'",
      [MILK],
    );
    await as(ASHA, "select public.sell($1, 'T-1', $2::jsonb)", [
      MARLOW,
      JSON.stringify([{ gtin: MILK, qty: 2 }]),
    ]);
    const lines = await truth(
      "select l.qty, b.lot from public.sale_lines l join public.batches b on b.id = l.batch_id where l.sale_id = 'T-1' and l.store_id = $1",
      [MARLOW],
    );
    expect(lines).toEqual([{ qty: 2, lot: "M-A" }]);
    const [a1] = await truth(
      "select qty from public.stock where batch_id = md5('marlow:' || $1 || 'M-A')::uuid and location = 'shelf'",
      [MILK],
    );
    expect(num(a1?.qty)).toBe(num(a0?.qty) - 2);
    // spills into the next batch only when the first is empty
    await as(ASHA, "select public.sell($1, 'T-2', $2::jsonb)", [
      MARLOW,
      JSON.stringify([{ gtin: MILK, qty: 6 }]),
    ]);
    const l2 = await truth(
      "select b.lot, sum(l.qty)::int as q from public.sale_lines l join public.batches b on b.id = l.batch_id where l.sale_id = 'T-2' and l.store_id = $1 group by 1 order by 1",
      [MARLOW],
    );
    expect(l2).toEqual([
      { lot: "M-A", q: 4 },
      { lot: "M-B", q: 2 },
    ]);
    const [sale] = await truth(
      "select total from public.sales where id = 'T-2' and store_id = $1",
      [MARLOW],
    );
    expect(num(sale?.total)).toBeGreaterThan(0);
  });

  test("a sale is idempotent on its id", async () => {
    const t1 = await as(ASHA, "select public.sell($1, 'T-2', $2::jsonb) as t", [
      MARLOW,
      JSON.stringify([{ gtin: MILK, qty: 6 }]),
    ]);
    const [n] = await truth(
      "select count(*)::int as n from public.sales where id = 'T-2' and store_id = $1",
      [MARLOW],
    );
    expect(num(n?.n)).toBe(1);
    expect(num(t1[0]?.t)).toBeGreaterThan(0);
  });

  test("two tills selling the last unit at once: exactly one succeeds", async () => {
    await truth(
      "update public.stock set qty = 0 where store_id = $1 and batch_id in (select id from public.batches where store_id = $1 and gtin = $2)",
      [MARLOW, CHICKEN],
    );
    await truth(
      "update public.stock set qty = 1 where store_id = $1 and location = 'shelf' and batch_id = md5('marlow:' || $2 || 'C-A')::uuid",
      [MARLOW, CHICKEN],
    );
    const items = JSON.stringify([{ gtin: CHICKEN, qty: 1 }]);
    const results = await Promise.allSettled([
      as(ASHA, "select public.sell($1, 'RACE-1', $2::jsonb)", [MARLOW, items]),
      as(RAVI, "select public.sell($1, 'RACE-2', $2::jsonb)", [MARLOW, items]),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const failed = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(String(failed.reason)).toMatch(/not enough sellable stock/);
    const [left] = await truth(
      "select coalesce(sum(qty), 0)::int as n from public.stock where store_id = $1 and batch_id = md5('marlow:' || $2 || 'C-A')::uuid",
      [MARLOW, CHICKEN],
    );
    expect(num(left?.n)).toBe(0);
    const [sold] = await truth(
      "select coalesce(sum(qty), 0)::int as n from public.sale_lines where store_id = $1 and gtin = $2 and sale_id like 'RACE-%'",
      [MARLOW, CHICKEN],
    );
    expect(num(sold?.n)).toBe(1);
    const [lost] = await truth(
      "select count(*)::int as n from public.sales where store_id = $1 and id like 'RACE-%'",
      [MARLOW],
    );
    expect(num(lost?.n)).toBe(1); // the losing sale rolled back completely
  });
});

describe("waste and audit", () => {
  test("a waste event removes stock, stores its value and writes the audit trail", async () => {
    const [b] = await truth(
      "select id from public.batches where store_id = $1 and gtin = '05000169005750' limit 1",
      [MARLOW],
    );
    const [s0] = await truth("select qty, location from public.stock where batch_id = $1", [b?.id]);
    await as(ASHA, "select public.record_waste($1, $2, $3, 2, 'expired')", [
      MARLOW,
      b?.id,
      s0?.location,
    ]);
    const [s1] = await truth("select qty from public.stock where batch_id = $1 and location = $2", [
      b?.id,
      s0?.location,
    ]);
    expect(num(s1?.qty)).toBe(num(s0?.qty) - 2);
    const [w] = await truth(
      "select qty, reason, value_at_cost from public.waste_events where batch_id = $1",
      [b?.id],
    );
    expect(w).toMatchObject({ qty: 2, reason: "expired", value_at_cost: 240 });
    const actions = await truth(
      "select action, actor from public.audit_log where store_id = $1 order by id",
      [MARLOW],
    );
    for (const a of ["receive", "moved", "waste"])
      expect(actions.map((x) => x.action)).toContain(a);
    expect(actions.every((x) => String(x.actor).startsWith("demo-"))).toBe(true);
  });

  test("stock cannot be written off below zero", async () => {
    const [b] = await truth(
      "select id from public.batches where store_id = $1 and gtin = '05000169005750' limit 1",
      [MARLOW],
    );
    await expect(
      as(ASHA, "select public.record_waste($1, $2, 'shelf', 9999, 'expired')", [MARLOW, b?.id]),
    ).rejects.toThrow(/not enough stock/);
  });
});

describe("signed receipt and QR", () => {
  test("the real key signs a basket from the sale, the QR decodes to the link and the registry verifies it", async () => {
    const signer = await getSigner();
    if (!signer) throw new Error("BASKET_SIGNING_PRIVATE_JWK is not set");
    const lines = await truth(
      `select p.name, l.qty::int as qty, b.expiry_date::text as expiry, p.category, b.date_type
       from public.sale_lines l join public.batches b on b.id = l.batch_id
       join public.products p on p.store_id = b.store_id and p.gtin = b.gtin where l.sale_id = 'T-2' and l.store_id = $1`,
      [MARLOW],
    );
    expect(lines.length).toBeGreaterThan(0);
    const origin = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const links = await signBasketParts(
      {
        store: "MARLOW",
        txn: "TESTTXN2",
        date: todayIn("Europe/London", new Date()),
        region: "uk",
        items: lines.map((l) => ({
          name: String(l.name),
          qty: num(l.qty),
          expiry: String(l.expiry),
          dateType: l.date_type as "use_by",
          category: l.category as "dairy",
        })),
      },
      signer.kid,
      signer.privateKey,
      `${origin}/b#`,
    );
    const link = links[0] as string;
    expect(link.startsWith(`${origin}/b#`)).toBe(true);

    // Render the QR as an image, save it under .local and decode the pixels back.
    const matrix = encode(link, { ecc: "L", border: 0 }).data;
    const scale = 8;
    const margin = 4 * scale;
    const size = matrix.length * scale + margin * 2;
    const px = new Uint8ClampedArray(size * size * 4).fill(255);
    for (const [y, row] of (matrix as boolean[][]).entries())
      for (const [x, on] of row.entries()) {
        if (!on) continue;
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) {
            const i = ((margin + y * scale + dy) * size + margin + x * scale + dx) * 4;
            px[i] = px[i + 1] = px[i + 2] = 0;
          }
      }
    const decoded = jsQR(px, size, size);
    expect(decoded?.data).toBe(link);
    const rects = matrix.flatMap((row: boolean[], y: number) =>
      row.map((on, x) => (on ? `<rect x="${x + 4}" y="${y + 4}" width="1" height="1"/>` : "")),
    );
    writeFileSync(
      ".local/artifacts/marlow-receipt-qr.svg",
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${matrix.length + 8} ${matrix.length + 8}"><rect width="100%" height="100%" fill="#fff"/>${rects.join("")}</svg>`,
    );
    writeFileSync(".local/artifacts/marlow-receipt-link.txt", link);

    const keys = (await db().query(
      "select store, kid, name, jwk, revoked from public.published_keys()",
    )) as never[];
    const payload = link.slice(link.indexOf("#") + 1);
    expect(await verifyBasket(decodeBasket(payload), keys)).toBe("verified");
  });
});

describe("store isolation (RLS)", () => {
  test("Kingsway Foods cannot read Marlow's rows", async () => {
    for (const t of [
      "batches",
      "stock",
      "sales",
      "sale_lines",
      "waste_events",
      "audit_log",
      "markdowns",
      "grns",
      "products",
      "markdown_rules",
    ]) {
      const rows = await as(ZOE, `select count(*)::int as n from public.${t} where store_id = $1`, [
        MARLOW,
      ]);
      expect(num(rows[0]?.n), t).toBe(0);
    }
    const own = await as(ZOE, "select count(*)::int as n from public.batches where store_id = $1", [
      KINGS,
    ]);
    expect(num(own[0]?.n)).toBe(1);
  });

  test("Kingsway Foods cannot write to Marlow", async () => {
    await expect(
      as(ZOE, "select public.receive_batch($1, $2, 'X', 'EVIL', current_date + 3, 'use_by', 5)", [
        MARLOW,
        MILK,
      ]),
    ).rejects.toThrow(/not a member/);
    await expect(
      as(ZOE, "select public.sell($1, 'EVIL-SALE', $2::jsonb)", [
        MARLOW,
        JSON.stringify([{ gtin: MILK, qty: 1 }]),
      ]),
    ).rejects.toThrow(/not a member/);
    await expect(as(ZOE, "select public.suggest_markdowns($1)", [MARLOW])).rejects.toThrow(
      /not a member/,
    );
    expect(
      await as(ZOE, "update public.stock set qty = 0 where store_id = $1 returning 1", [MARLOW]),
    ).toHaveLength(0);
    expect(
      await as(ZOE, "update public.products set base_price = 1 where store_id = $1 returning 1", [
        MARLOW,
      ]),
    ).toHaveLength(0);
    await expect(
      as(
        ZOE,
        "insert into public.audit_log (store_id, actor, action, detail) values ($1, $2, 'x', 'y')",
        [MARLOW, ZOE],
      ),
    ).rejects.toThrow(/row-level security/);
    const [n] = await truth(
      "select count(*)::int as n from public.batches where source_ref = 'EVIL'",
    );
    expect(num(n?.n)).toBe(0);
  });

  test("a staff user cannot read another user's membership rows", async () => {
    const rows = await as(ASHA, "select user_id from public.store_members");
    expect(rows).toEqual([{ user_id: ASHA }]);
  });

  test("RLS is enabled on every public data table", async () => {
    const rows = await truth(
      "select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity",
    );
    expect(rows).toEqual([]);
  });
});

describe("team management and hardening", () => {
  const STAFF = "test-staff";
  const BOSS = "test-manager";
  const NEWBIE = "test-newbie";
  beforeAll(async () => {
    for (const [id, role] of [
      [STAFF, "staff"],
      [BOSS, "manager"],
      [NEWBIE, null],
    ] as const) {
      await truth(
        `insert into auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
         values ($1, $1, $1 || '@example.test', true, now(), now()) on conflict do nothing`,
        [id],
      );
      if (role)
        await truth(
          "insert into public.store_members (store_id, user_id, role) values ($1, $2, $3) on conflict do nothing",
          [MARLOW, id, role],
        );
    }
  });

  test("staff cannot see or change the team", async () => {
    await expect(as(STAFF, "select * from public.team_list($1)", [MARLOW])).rejects.toThrow(
      /only a manager or owner/,
    );
    await expect(
      as(STAFF, "select public.team_add($1, $2, 'staff')", [MARLOW, NEWBIE]),
    ).rejects.toThrow(/only an owner/);
    await expect(as(STAFF, "select public.team_remove($1, $2)", [MARLOW, BOSS])).rejects.toThrow(
      /only an owner/,
    );
  });

  test("a manager sees the team but cannot change it", async () => {
    const rows = await as(BOSS, "select * from public.team_list($1)", [MARLOW]);
    expect(rows.map((r) => r.user_id)).toContain(RAVI);
    expect(rows[0]).toMatchObject({ role: "owner" });
    await expect(
      as(BOSS, "select public.team_add($1, $2, 'staff')", [MARLOW, NEWBIE]),
    ).rejects.toThrow(/only an owner/);
    await expect(
      as(BOSS, "select public.team_set_role($1, $2, 'manager')", [MARLOW, STAFF]),
    ).rejects.toThrow(/only an owner/);
  });

  test("another store's owner cannot read or change this team (IDOR)", async () => {
    await expect(as(ZOE, "select * from public.team_list($1)", [MARLOW])).rejects.toThrow(
      /only a manager or owner/,
    );
    await expect(
      as(ZOE, "select public.team_add($1, $2, 'staff')", [MARLOW, NEWBIE]),
    ).rejects.toThrow(/only an owner/);
    await expect(as(ZOE, "select public.team_remove($1, $2)", [MARLOW, STAFF])).rejects.toThrow(
      /only an owner/,
    );
    const still = await truth(
      "select 1 from public.store_members where store_id = $1 and user_id = $2",
      [MARLOW, STAFF],
    );
    expect(still).toHaveLength(1);
  });

  test("an owner adds, re-roles and removes people, never an owner, and every change is audited", async () => {
    await as(RAVI, "select public.team_add($1, $2, 'staff')", [MARLOW, NEWBIE]);
    await as(RAVI, "select public.team_set_role($1, $2, 'manager')", [MARLOW, NEWBIE]);
    const list = await as(RAVI, "select * from public.team_list($1)", [MARLOW]);
    expect(list.find((r) => r.user_id === NEWBIE)).toMatchObject({
      role: "manager",
      email: `${NEWBIE}@example.test`,
    });
    await expect(
      as(RAVI, "select public.team_add($1, $2, 'owner')", [MARLOW, STAFF]),
    ).rejects.toThrow(/manager or staff/);
    await expect(as(RAVI, "select public.team_remove($1, $2)", [MARLOW, RAVI])).rejects.toThrow(
      /is an owner/,
    );
    await expect(
      as(RAVI, "select public.team_set_role($1, $2, 'staff')", [MARLOW, RAVI]),
    ).rejects.toThrow(/is an owner/);
    await as(RAVI, "select public.team_remove($1, $2)", [MARLOW, NEWBIE]);
    const audit = await truth(
      "select action from public.audit_log where store_id = $1 and action like 'team_%' order by at",
      [MARLOW],
    );
    expect(audit.map((a) => a.action)).toEqual(["team_added", "team_role_changed", "team_removed"]);
  });

  test("the runtime role cannot read the auth schema, and sell refuses a staff override in SQL", async () => {
    await expect(as(RAVI, 'select email from auth."user"')).rejects.toThrow(/permission denied/);
    await expect(
      as(STAFF, "select public.sell($1, $2, $3::jsonb)", [
        MARLOW,
        "override-by-staff",
        JSON.stringify([{ gtin: MILK, qty: 1, override: true }]),
      ]),
    ).rejects.toThrow(/only a manager or owner can sell past the date/);
  });

  test("hostile text is data, never SQL", async () => {
    const evil = "x'); drop table public.stores; --";
    await expect(
      as(RAVI, "select public.update_store($1, $2, 'IN', 'INR', '15:00')", [MARLOW, evil]),
    ).resolves.toBeDefined();
    const [row] = await truth(
      "select name, (select count(*) from public.stores) as n from public.stores where id = $1",
      [MARLOW],
    );
    expect(row?.name).toBe(evil);
    expect(Number(row?.n)).toBeGreaterThanOrEqual(2);
    await as(RAVI, "select public.update_store($1, $2, 'IN', 'INR', '15:00')", [
      MARLOW,
      "Marlow Road Market (demo)",
    ]);
  });
});
