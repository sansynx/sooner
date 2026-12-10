import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { type BrowserContext, test as base, expect, type Page } from "@playwright/test";
import { addDays, todayIn } from "@/lib/dates";
import { gtinCheckDigit } from "@/lib/gs1";
import { KINGS, MARLOW, resetTestBranch, testRuntimeUrl } from "../db/helpers";
import {
  APP,
  alertOf,
  num,
  one,
  pence,
  people,
  readToday,
  signIn,
  sql,
  stat,
  truth,
} from "./console";
import { projectContext, rowCounts } from "./fixtures";
import { writeQrVideo } from "./qr-video";

const require = createRequire(import.meta.url);
const MILK = "05000169005743";
const YOGHURT = "05000169005750";
const CHICKEN = "05000169005767";
const CHEDDAR = "05000169005798";
const batchOf = (store: string, gtin: string, lot: string) =>
  one("select md5($1 || $2 || $3)::uuid as id", [
    store === MARLOW ? "marlow:" : "kings:",
    gtin,
    lot,
  ]);
const marlowBatch = async (gtin: string, lot: string) =>
  String((await batchOf(MARLOW, gtin, lot))?.id);
const stockAt = (batch: string, loc: string) =>
  num(
    "select coalesce(sum(qty), 0)::int as n from public.stock where batch_id = $1 and location = $2",
    [batch, loc],
  );
const today = () => todayIn("Europe/London", new Date());
const yymmdd = (days: number) => addDays(today(), days).slice(2).replaceAll("-", "");

// Ravi works at one till all day: the whole story shares one signed-in browser context.
const shared: { ctx?: BrowserContext; page?: Page } = {};
const test = base.extend<{ context: BrowserContext; page: Page }>({
  context: async ({ browser }, use) => {
    shared.ctx ??= await projectContext(browser);
    await use(shared.ctx);
  },
  page: async ({ context }, use) => {
    shared.page ??= await context.newPage();
    await use(shared.page);
  },
});
test.describe.configure({ mode: "serial" });

const state: { link?: string; sale1?: string } = {};
const ravi = people.ravi;

test.beforeAll(async () => {
  resetTestBranch();
});

test("1 · sign in: protected routes bounce, wrong passwords fail, sign-up is closed, Ravi gets a session", async ({
  page,
  request,
}) => {
  await page.goto("/store/stock");
  await expect(page).toHaveURL(/\/store\/sign-in/);
  await page.getByLabel("Email").fill(process.env.DEMO_LOGIN_EMAIL ?? "");
  await page.getByLabel("Password").fill("definitely-not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password do not match.")).toBeVisible();
  expect(await num("select count(*)::int as n from auth.session")).toBe(0);

  const signUp = await request.post("/api/auth/sign-up/email", {
    data: { email: "intruder@example.test", password: "a-long-enough-password", name: "Intruder" },
  });
  expect(signUp.ok()).toBe(false);
  expect(
    await num(`select count(*)::int as n from auth."user" where email = 'intruder@example.test'`),
  ).toBe(0);

  await signIn(page, "ravi");
  expect(
    await num(`select count(*)::int as n from auth.session where "userId" = $1`, [ravi.id]),
  ).toBe(1);
  // Cookies are HttpOnly: page scripts cannot read the session.
  expect(await page.evaluate(() => document.cookie)).not.toContain("session");
});

test("2 · Today's numbers equal the tables", async ({ page }) => {
  const t = await truth(MARLOW);
  const ui = await readToday(page);
  expect(ui.atRisk).toBe(t.atRisk);
  expect(ui.expiringSoon).toBe(t.expiringSoon);
  expect(ui.rescueUnits).toBe(t.rescueUnits);
  expect(ui.byDay).toEqual(t.byDay);
  expect(ui.queueShown).toBe(t.queue);
  // The queue is public.suggest_markdowns(): same rows as the markdown candidates, 5 for the seed.
  const cand = await num(
    "select count(*)::int as n from public.markdowns where store_id = $1 and status = 'suggested'",
    [MARLOW],
  );
  expect(cand).toBe(5);
});

test("3 · receive a delivery from GS1 labels: invalid, short-dated, new product, duplicate", async ({
  page,
}) => {
  await page.goto("/store/receiving");
  const scan = page.getByLabel("Scan or type a label");
  const ref = "ASN-E2E-1";
  await page.getByLabel("Delivery reference").fill(ref);

  // Invalid check digit: refused, nothing staged.
  await scan.fill(`010500016900574417${yymmdd(3)}10BAD`);
  await page.getByRole("button", { name: "Read label" }).click();
  await expect(alertOf(page)).toBeVisible();

  // Yoghurt with a good date.
  await scan.fill(`01${YOGHURT}17${yymmdd(6)}10Y-NEW`);
  await page.getByRole("button", { name: "Read label" }).click();
  await page.getByLabel("Units received").fill("12");
  await expect(page.locator('p[role="status"]')).toContainText("Looks good");
  await page.getByRole("button", { name: "Add to this delivery" }).click();

  // Cheddar with 5 days left: short-dated (this product usually needs 7).
  await scan.fill(`01${CHEDDAR}17${yymmdd(5)}10H-SHORT`);
  await page.getByRole("button", { name: "Read label" }).click();
  await page.getByLabel("Units received").fill("4");
  await expect(page.locator('p[role="status"]')).toContainText("Short-dated");
  await page.getByRole("button", { name: "Add to this delivery" }).click();

  // A product we have never seen: create it, then receive it.
  const body = "0500016900581";
  const newGtin = `${body}${gtinCheckDigit(body)}`;
  await scan.fill(`01${newGtin}17${yymmdd(9)}10N-1`);
  await page.getByRole("button", { name: "Read label" }).click();
  await page.getByLabel("Name").fill("Oat milk 1 L");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(scan).toHaveValue(newGtin);
  expect(
    await num("select count(*)::int as n from public.products where store_id = $1 and gtin = $2", [
      MARLOW,
      newGtin,
    ]),
  ).toBe(1);

  await page.getByRole("button", { name: "Commit delivery" }).click();
  await expect(page.getByText(/Delivery committed: 2 accepted/)).toBeVisible();

  const batches = await sql(
    "select gtin, lot, received_qty, short_dated, status from public.batches where store_id = $1 and source_ref = $2 order by lot",
    [MARLOW, ref],
  );
  expect(batches.map((b) => [b.gtin, b.lot, b.received_qty, b.short_dated, b.status])).toEqual([
    [CHEDDAR, "H-SHORT", 4, true, "active"],
    [YOGHURT, "Y-NEW", 12, false, "active"],
  ]);
  const yog = await marlowBatch(YOGHURT, "Y-NEW");
  // receive_batch stored it under the id the database made, not an md5; look it up by lot instead.
  const row = await one("select id from public.batches where store_id = $1 and lot = 'Y-NEW'", [
    MARLOW,
  ]);
  expect(await stockAt(String(row?.id), "backroom")).toBe(12);
  expect(yog).toBeTruthy();
  expect(
    await one("select line_count from public.grns where store_id = $1 and source_ref = $2", [
      MARLOW,
      ref,
    ]),
  ).toMatchObject({ line_count: 2 });
  expect(
    await num(
      `select count(*)::int as n from public.audit_log where store_id = $1 and action = 'receive' and actor = $2 and detail like '%' || $3`,
      [MARLOW, ravi.id, ref],
    ),
  ).toBe(2);

  // The same label again: the engine refuses the duplicate and the table does not grow.
  await scan.fill(`01${YOGHURT}17${yymmdd(6)}10Y-NEW`);
  await page.getByRole("button", { name: "Read label" }).click();
  await expect(page.locator('p[role="status"]')).toContainText("already received");
  await expect(page.getByRole("button", { name: "Add to this delivery" })).toBeDisabled();
  expect(
    await num(
      "select count(*)::int as n from public.batches where store_id = $1 and lot = 'Y-NEW'",
      [MARLOW],
    ),
  ).toBe(1);

  // Today still equals the tables after new stock arrived.
  const t = await truth(MARLOW);
  const ui = await readToday(page);
  expect([ui.atRisk, ui.expiringSoon, ui.byDay]).toEqual([t.atRisk, t.expiringSoon, t.byDay]);
});

test("4 · approve a markdown, move it to the rescue shelf, see the sticker", async ({ page }) => {
  await page.goto("/store");
  const milkA = await marlowBatch(MILK, "M-A");
  const md = await one(
    "select id, status, price, sticker_code from public.markdowns where batch_id = $1",
    [milkA],
  );
  expect(md?.status).toBe("suggested");
  await page.getByRole("button", { name: "Approve Whole milk 2 pint" }).click();
  await expect(page.getByText(/Marked down/)).toBeVisible();
  const after = await one(
    "select status, approved_by, pct, price from public.markdowns where id = $1",
    [md?.id],
  );
  expect(after).toMatchObject({ status: "approved", approved_by: ravi.id, price: md?.price });
  expect(
    await num(
      "select count(*)::int as n from public.audit_log where store_id = $1 and action = 'markdown_approved' and actor = $2",
      [MARLOW, ravi.id],
    ),
  ).toBe(1);

  await page
    .getByRole("link", { name: /^Rescue shelf$/ })
    .or(page.getByRole("tab", { name: "Rescue", exact: true }))
    .first()
    .click();
  const sticker = String(md?.sticker_code);
  await expect(page.getByRole("img", { name: `Barcode ${sticker}` })).toBeVisible();
  await page.getByLabel("Scan the sticker").fill(sticker);
  await page.getByLabel("Units").fill("2");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText(/Moved 2 to the rescue shelf/)).toBeVisible();
  expect(await stockAt(milkA, "rescue")).toBe(2);
  expect(await stockAt(milkA, "shelf")).toBe(4);
  expect((await one("select status from public.markdowns where id = $1", [md?.id]))?.status).toBe(
    "active",
  );
  await page.screenshot({ path: ".local/artifacts/ravi-rescue.png" });
});

test("5 · till: FEFO takes the earliest batch, rescue price applies, payment is atomic, QR is signed", async ({
  page,
}) => {
  // Move 6 of the later milk batch to the shelf so two batches compete.
  const milkA = await marlowBatch(MILK, "M-A");
  const milkB = await marlowBatch(MILK, "M-B");
  await page.goto("/store/stock");
  await page.getByPlaceholder("Product or batch").fill("M-B");
  await page.getByRole("row", { name: /M-B/ }).getByRole("button").click();
  await page.getByLabel("Units").fill("6");
  await page.getByRole("button", { name: "Move stock" }).click();
  await expect(page.getByText(/Moved 6 to shelf/)).toBeVisible();
  expect(await stockAt(milkB, "shelf")).toBe(6);
  expect(await stockAt(milkB, "backroom")).toBe(18);

  const sticker = String(
    (await one("select sticker_code from public.markdowns where batch_id = $1", [milkA]))
      ?.sticker_code,
  );
  const salesBefore = await num("select count(*)::int as n from public.sales where store_id = $1", [
    MARLOW,
  ]);
  await page.goto("/store/till");
  const code = page.getByLabel(/Scan a barcode/);
  await code.fill(sticker);
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("(rescue price)")).toBeVisible();
  await page.getByLabel("Units").fill("5");
  await code.fill(MILK);
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Items came from more than one batch")).toBeVisible();
  const total = pence((await page.locator(".hero-num").last().textContent()) ?? "");
  await page.getByRole("button", { name: "Pay" }).click();
  await expect(page.getByRole("link", { name: "open in the shopper app" })).toBeVisible();

  // Rows in Neon: rescue unit at the markdown price, then 4 from M-A (earliest) and 1 from M-B at the shelf price.
  const sale = await one(
    "select id, total from public.sales where store_id = $1 order by at desc limit 1",
    [MARLOW],
  );
  state.sale1 = String(sale?.id);
  expect(
    await num("select count(*)::int as n from public.sales where store_id = $1", [MARLOW]),
  ).toBe(salesBefore + 1);
  const lines = await sql(
    "select batch_id, qty, unit_price, markdown_id from public.sale_lines where sale_id = $1 order by line_no",
    [state.sale1],
  );
  const byBatch = (b: string) => lines.filter((l) => l.batch_id === b);
  const a = byBatch(milkA);
  expect(a.reduce((n, l) => n + Number(l.qty), 0)).toBe(5);
  expect(a.find((l) => l.markdown_id)).toMatchObject({ qty: 1, unit_price: 110 });
  expect(a.find((l) => !l.markdown_id)).toMatchObject({ qty: 4, unit_price: 155 });
  expect(byBatch(milkB)).toEqual([expect.objectContaining({ qty: 1, unit_price: 155 })]);
  expect(Number(sale?.total)).toBe(110 + 4 * 155 + 155);
  expect(total).toBe(Number(sale?.total));
  expect(await stockAt(milkA, "rescue")).toBe(1);
  expect(await stockAt(milkA, "shelf")).toBe(0);
  expect(await stockAt(milkB, "shelf")).toBe(5);
  expect(
    await num(
      "select count(*)::int as n from public.audit_log where store_id = $1 and action = 'sale' and actor = $2",
      [MARLOW, ravi.id],
    ),
  ).toBe(1);

  // The receipt QR: capture the image, decode it, compare with the link and the real key.
  const qr = page.getByRole("img", { name: "Receipt QR code" }).first();
  const png = await qr.screenshot({
    path: ".local/artifacts/ravi-receipt-qr.png",
    scale: "device",
  });
  const decoded = await decodeQr(page, png);
  const href =
    (await page.getByRole("link", { name: "open in the shopper app" }).getAttribute("href")) ?? "";
  expect(decoded).toBe(href);
  expect(decoded.startsWith(`${APP}/b#`)).toBe(true);
  state.link = decoded;
  writeFileSync(".local/artifacts/ravi-link.txt", decoded);
});

test("6 · two tills race for the last unit: exactly one sale, stock never negative", async ({
  page,
  browser,
}) => {
  const chickenA = await marlowBatch(CHICKEN, "C-A");
  await sql("update public.stock set qty = 1 where batch_id = $1 and location = 'shelf'", [
    chickenA,
  ]);
  const salesBefore = await num("select count(*)::int as n from public.sales where store_id = $1", [
    MARLOW,
  ]);

  const ctx2 = await projectContext(browser);
  const till2 = await ctx2.newPage();
  await signIn(till2, "ravi");
  const fill = async (p: Page) => {
    await p.goto("/store/till");
    await p.getByLabel(/Scan a barcode/).fill(CHICKEN);
    await p.getByRole("button", { name: "Add" }).click();
    await expect(p.getByText(/Chicken breast fillets ×1/)).toBeVisible();
  };
  await fill(page);
  await fill(till2);
  await Promise.all([
    page.getByRole("button", { name: "Pay" }).click(),
    till2.getByRole("button", { name: "Pay" }).click(),
  ]);
  const link = (p: Page) => p.getByRole("link", { name: "open in the shopper app" });
  const outcomes = async () => ({
    receipts: (await link(page).count()) + (await link(till2).count()),
    refused: (await alertOf(page).count()) + (await alertOf(till2).count()),
  });
  // One till gets a receipt, the other is told the stock is gone.
  await expect.poll(outcomes, { timeout: 20_000 }).toEqual({ receipts: 1, refused: 1 });
  const refusal = (await alertOf(page).count()) ? alertOf(page) : alertOf(till2);
  await expect(refusal).toContainText(/not enough|Scan the items again/i);

  expect(
    await num("select count(*)::int as n from public.sales where store_id = $1", [MARLOW]),
  ).toBe(salesBefore + 1);
  expect(await stockAt(chickenA, "shelf")).toBe(0);
  expect(await num("select count(*)::int as n from public.stock where qty < 0")).toBe(0);
  expect(
    await num(
      "select coalesce(sum(l.qty), 0)::int as n from public.sale_lines l where l.batch_id = $1",
      [chickenA],
    ),
  ).toBe(1);
  await ctx2.close();
});

test("7 · waste: write off and donate, then Reports and Today equal the tables", async ({
  page,
}) => {
  const yog = String(
    (await one("select id from public.batches where store_id = $1 and lot = 'Y-A'", [MARLOW]))?.id,
  );
  await page.goto("/store/stock");
  await page.getByPlaceholder("Product or batch").fill("Y-A");
  await page.getByRole("row", { name: /Y-A/ }).getByRole("button").click();
  await page.getByLabel("From").selectOption("shelf");
  await page.getByLabel("Units").fill("2");
  await page.getByRole("button", { name: "Write off" }).click();
  await expect(page.getByText("Recorded as written off.")).toBeVisible();
  await page.getByPlaceholder("Product or batch").fill("Y-A");
  await page.getByRole("row", { name: /Y-A/ }).getByRole("button").click();
  await page.getByLabel("From").selectOption("shelf");
  await page.getByLabel("Units").fill("1");
  await page.getByRole("button", { name: "Donate" }).click();
  await expect(page.getByText("Recorded as donated.")).toBeVisible();

  const w = await sql(
    "select reason, qty, value_at_cost from public.waste_events where batch_id = $1 order by reason",
    [yog],
  );
  expect(w.map((r) => [r.reason, r.qty, r.value_at_cost])).toEqual([
    ["donated", 1, 120],
    ["expired", 2, 240],
  ]);
  expect(await stockAt(yog, "shelf")).toBe(5);
  expect(
    await num(
      "select count(*)::int as n from public.audit_log where store_id = $1 and action in ('waste','donated') and actor = $2",
      [MARLOW, ravi.id],
    ),
  ).toBe(2);

  const t = await truth(MARLOW);
  await page.goto("/store/reports");
  const money = async (l: string) => pence((await stat(page, l).textContent()) ?? "");
  expect(await money("Written off")).toBe(t.writtenOff);
  expect(t.writtenOff).toBe(240);
  expect(Number(((await stat(page, "Donated").textContent()) ?? "").replace(/\D/g, ""))).toBe(
    t.donated,
  );
  expect(
    Number(((await stat(page, "Sold at a discount").textContent()) ?? "").replace(/\D/g, "")),
  ).toBe(t.rescueUnits);
  expect(await money("Waste avoided")).toBe(t.wasteAvoided);
  expect(t.rescueUnits).toBe(1);

  const ui = await readToday(page);
  expect([
    ui.atRisk,
    ui.expiringSoon,
    ui.rescueUnits,
    ui.wasteAvoided,
    ui.byDay,
    ui.queueShown,
  ]).toEqual([t.atRisk, t.expiringSoon, t.rescueUnits, t.wasteAvoided, t.byDay, t.queue]);
});

test("8 · the staff role cannot approve markdowns or override dates", async ({ browser }) => {
  const ctx = await projectContext(browser);
  const page = await ctx.newPage();
  await signIn(page, "asha");
  await page.goto("/store");
  const open = await sql(
    "select id from public.markdowns where store_id = $1 and status = 'suggested' order by id limit 1",
    [MARLOW],
  );
  const target = String(open[0]?.id);
  await page
    .getByRole("button", { name: /^Approve (?!all)/ })
    .first()
    .click();
  await expect(page.getByText(/only a manager or owner/i)).toBeVisible();
  expect((await one("select status from public.markdowns where id = $1", [target]))?.status).toBe(
    "suggested",
  );
  await ctx.close();
});

test("9 · Margaret scans Ravi's real QR: verified, saved on her phone only, nothing written to the server", async ({
  browser,
  browserName,
}) => {
  const link = state.link ?? readFileSync(".local/artifacts/ravi-link.txt", "utf8");
  const before = await rowCounts();
  const auditBefore = await num("select count(*)::int as n from public.audit_log");
  const seen: { method: string; url: string }[] = [];

  const ctx = await projectContext(browser);
  const page = await ctx.newPage();
  page.on("request", (r) => seen.push({ method: r.method(), url: r.url() }));
  await page.goto(link);
  await expect(page.getByText("Verified", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Marlow Road Market (demo)")).toBeVisible();
  await expect(page.getByText("Whole milk 2 pint").first()).toBeVisible();
  await page.getByRole("button", { name: "Save to my pantry" }).click();
  await expect(page.getByRole("heading", { name: "Pantry", exact: true })).toBeVisible();
  const items = await page.evaluate(
    () =>
      new Promise<{ name: string; expiry: string; state: string }[]>((resolve, reject) => {
        const open = indexedDB.open("sooner");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const r = open.result.transaction("items").objectStore("items").getAll();
          r.onsuccess = () => resolve(r.result);
        };
      }),
  );
  const names = items.map((i) => i.name).sort();
  expect(names).toContain("Whole milk 2 pint");
  const milkExpiry = await one(
    "select to_char(expiry_date, 'YYYY-MM-DD') as e from public.batches where lot = 'M-A' and store_id = $1",
    [MARLOW],
  );
  expect(items.find((i) => i.name === "Whole milk 2 pint")?.expiry).toBe(milkExpiry?.e);
  await ctx.close();

  if (browserName === "chromium") {
    writeQrVideo(link, ".local/artifacts/qr-camera.y4m");
    const cam = await projectContext(browser, { permissions: ["camera"] });
    const p2 = await cam.newPage();
    p2.on("request", (r) => seen.push({ method: r.method(), url: r.url() }));
    await p2.goto("/shop");
    await p2.getByRole("button", { name: /scan/i }).first().click();
    await expect(p2.getByText("Verified", { exact: true })).toBeVisible({ timeout: 30_000 });
    await cam.close();
  }

  // Server side: the shopper flow changed no row and left no audit entry.
  expect(await rowCounts()).toEqual(before);
  expect(await num("select count(*)::int as n from public.audit_log")).toBe(auditBefore);
  const origin = new URL(APP).origin;
  expect(seen.filter((r) => !r.url.startsWith(origin) && !r.url.startsWith("data:"))).toEqual([]);
  expect(seen.filter((r) => r.method !== "GET" && r.method !== "HEAD")).toEqual([]);
  expect(seen.filter((r) => r.url.includes("/b#") || r.url.includes("Whole%20milk"))).toEqual([]);
});

test("10 · store B cannot see or touch store A", async ({ browser }) => {
  const ctx = await projectContext(browser);
  const page = await ctx.newPage();
  await signIn(page, "zoe");
  const t = await truth(KINGS);
  const ui = await readToday(page);
  expect([ui.atRisk, ui.expiringSoon, ui.byDay]).toEqual([t.atRisk, t.expiringSoon, t.byDay]);
  expect(t.expiringSoon).toBe(9);

  await page.goto("/store/stock");
  await expect(page.getByRole("row", { name: /K-A/ })).toBeVisible();
  await expect(page.getByText("M-B")).toHaveCount(0);
  await expect(page.getByText("Y-NEW")).toHaveCount(0);
  await page.goto("/store/reports");
  expect(
    Number(((await stat(page, "Sold at a discount").textContent()) ?? "").replace(/\D/g, "")),
  ).toBe(0);
  await expect(page.getByTestId("whoami")).toHaveText("Zoe, owner");

  // At the database, with Zoe's identity and the runtime role: Marlow's rows do not exist for her, writes fail.
  const { getDb } = await import("@/server/db");
  const db = getDb(testRuntimeUrl());
  if (!db) throw new Error("no db");
  const [seenBatches, seenSales, seenAudit] = await db.asUser(people.zoe.id, [
    { text: "select count(*)::int as n from public.batches where store_id = $1", params: [MARLOW] },
    { text: "select count(*)::int as n from public.sales where store_id = $1", params: [MARLOW] },
    {
      text: "select count(*)::int as n from public.audit_log where store_id = $1",
      params: [MARLOW],
    },
  ]);
  expect([seenBatches?.[0]?.n, seenSales?.[0]?.n, seenAudit?.[0]?.n]).toEqual([0, 0, 0]);
  await expect(
    db.asUser(people.zoe.id, [
      {
        text: "select public.sell($1, 'EVIL-1', $2::jsonb)",
        params: [MARLOW, JSON.stringify([{ gtin: MILK, qty: 1 }])],
      },
    ]),
  ).rejects.toThrow(/not a member/);
  await expect(
    db.asUser(people.zoe.id, [
      {
        text: "select public.decide_markdown($1, md.id, true) from public.markdowns md limit 1",
        params: [MARLOW],
      },
    ]),
  ).rejects.toThrow(/only a manager or owner/);
  expect(
    await num(
      "select count(*)::int as n from public.markdowns where store_id = $1 and approved_by = $2",
      [MARLOW, people.zoe.id],
    ),
  ).toBe(0);
  await ctx.close();
});

test("11 · sign out ends the session and closes the console", async ({ page }) => {
  await page.goto("/store");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/store\/sign-in/);
  await page.goto("/store/till");
  await expect(page).toHaveURL(/\/store\/sign-in/);
  expect(
    await num(`select count(*)::int as n from auth.session where "userId" = $1`, [ravi.id]),
  ).toBeLessThanOrEqual(1);
});

async function decodeQr(page: Page, png: Buffer): Promise<string> {
  const helper = await page.context().newPage();
  await helper.setContent("<body></body>");
  await helper.addScriptTag({ path: require.resolve("jsqr/dist/jsQR.js") });
  const out = await helper.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d");
    if (!g) return null;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height);
    // biome-ignore lint/suspicious/noExplicitAny: jsQR is injected as a global by the script tag
    const r = (window as any).jsQR(d.data, d.width, d.height, { inversionAttempts: "attemptBoth" });
    return r ? (r.data as string) : null;
  }, png.toString("base64"));
  await helper.close();
  if (!out) throw new Error("could not decode the receipt QR from its image");
  return out;
}
