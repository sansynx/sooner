import { type BrowserContext, test as base, expect, type Page } from "@playwright/test";
import { type Baskets, makeBaskets, projectContext, rowCounts } from "./fixtures";
import { writeQrVideo } from "./qr-video";

const VIDEO = ".local/artifacts/qr-camera.y4m";
let baskets: Baskets;
let before: Record<string, number>;
const seen: { method: string; url: string }[] = [];

// Margaret uses one phone for the whole story, so every test shares one browser context (and its IndexedDB).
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
test.beforeAll(async () => {
  baskets = await makeBaskets();
  writeQrVideo(baskets.good, VIDEO);
  before = await rowCounts();
});

const hash = (link: string) => link.slice(link.indexOf("#"));
const readItems = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ name: string; expiry: string; state: string }[]>((resolve, reject) => {
        const open = indexedDB.open("sooner");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction("items").objectStore("items").getAll();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        };
      }),
  );

test("Margaret opens the receipt link: verified, right items, saved on the device", async ({
  page,
}) => {
  page.on("request", (r) => seen.push({ method: r.method(), url: r.url() }));
  await page.goto(`/b${hash(baskets.good)}`);
  await expect(page.getByText("Verified", { exact: true })).toBeVisible();
  await expect(page.getByText(/4 items to track/)).toBeVisible();
  for (const it of baskets.items) await expect(page.getByText(it.name).first()).toBeVisible();
  await page.getByRole("button", { name: "Save to my pantry" }).click();
  await expect(page.getByRole("heading", { name: "Pantry", exact: true })).toBeVisible();

  const stored = await readItems(page);
  expect(stored.map((i) => i.name).sort()).toEqual(baskets.items.map((i) => i.name).sort());
  expect(stored.map((i) => i.expiry).sort()).toEqual(baskets.items.map((i) => i.expiry).sort());
  await expect(page.getByText("Use today", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: ".local/artifacts/shopper-pantry.png" });
});

test("the pantry survives a reload, and stays readable with the network off", async ({
  page,
  context,
}) => {
  await page.goto("/shop");
  await expect(page.getByRole("heading", { name: "Pantry", exact: true })).toBeVisible();
  expect((await readItems(page)).length).toBe(baskets.items.length);
  await context.setOffline(true);
  expect((await readItems(page)).length).toBe(baskets.items.length);
  await context.setOffline(false);
});

test("the calendar file has one event per item, alarms and stable UIDs", async ({ page }) => {
  await page.goto("/shop");
  const get = async () => {
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Add to my calendar" }).click();
    const path = await (await dl).path();
    return (await import("node:fs")).readFileSync(path, "utf8");
  };
  const uids = (t: string) => [...t.matchAll(/^UID:(.+)$/gm)].map((m) => m[1]);
  const a = await get();
  const b = await get();
  // One all-day event per expiry date (items sharing a date share an event).
  const dates = [...new Set(baskets.items.map((i) => i.expiry))];
  expect(a.match(/BEGIN:VEVENT/g)).toHaveLength(dates.length);
  for (const d of dates) expect(a).toContain(`DTSTART;VALUE=DATE:${d.replaceAll("-", "")}`);
  for (const it of baskets.items) expect(a.replace(/\r\n /g, "")).toContain(it.name);
  expect(uids(a).every((u) => /^GOODTXN1-\d{8}@sooner\.app$/.test(String(u)))).toBe(true);
  expect(a).toContain("BEGIN:VALARM");
  expect(a).toMatch(/DTSTART;VALUE=DATE:\d{8}/);
  expect(uids(a)).toEqual(uids(b));
  expect(new Set(uids(a)).size).toBe(dates.length);
  const seq = (t: string) => Number(t.match(/SEQUENCE:(\d+)/)?.[1]);
  expect(seq(b)).toBeGreaterThanOrEqual(seq(a));
});

test("scanning the QR with the in-app scanner (fake camera) opens the same verified receipt", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "the fake camera is a Chromium feature");
  const ctx = await projectContext(browser, { permissions: ["camera"] });
  const page = await ctx.newPage();
  await page.goto("/shop");
  await page.getByRole("button", { name: /scan/i }).first().click();
  await expect(page.getByText("Verified", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/4 items to track/)).toBeVisible();
  await ctx.close();
});

test("a tampered payload is rejected", async ({ page }) => {
  const h = hash(baskets.good);
  const i = h.length - 20;
  const bad = h.slice(0, i) + (h[i] === "A" ? "B" : "A") + h.slice(i + 1);
  await page.goto(`/b${bad}`);
  await expect(page.getByText("Verified", { exact: true })).toBeHidden();
  await expect(
    page
      .getByRole("alert")
      .or(page.getByText(/does not match its signature|could not|not a valid/i))
      .first(),
  ).toBeVisible();
});

test("an unknown key id and a revoked key id each show a clear message", async ({ context }) => {
  // A new page for each link: changing only the #fragment would not reload the app.
  const unknown = await context.newPage();
  await unknown.goto(`/b${hash(baskets.unknownKid)}`);
  await expect(unknown.getByText("Not verified")).toBeVisible();
  await expect(unknown.getByText(/could not check who made this receipt/)).toBeVisible();
  await expect(unknown.getByText("Marlow Road Market (demo)")).toBeVisible();
  const revoked = await context.newPage();
  await revoked.goto(`/b${hash(baskets.revokedKid)}`);
  await expect(revoked.getByText("Not verified")).toBeVisible();
  await expect(revoked.getByText(/withdrawn the key that signed this receipt/)).toBeVisible();
  await unknown.close();
  await revoked.close();
});

test("200% text and reduced transparency do not clip the pantry or the receipt", async ({
  browser,
}) => {
  const ctx = await projectContext(browser, { viewport: { width: 320, height: 640 } });
  await ctx.addInitScript(() =>
    localStorage.setItem(
      "sooner:prefs",
      JSON.stringify({ textScale: 2, reduceTransparency: true, bold: true }),
    ),
  );
  const page = await ctx.newPage();
  for (const url of ["/shop", `/b${hash(baskets.good)}`]) {
    await page.goto(url);
    await page.waitForTimeout(800);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, url).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: ".local/artifacts/shopper-200pct.png" });
  await ctx.close();
});

test("storage: the shopper flow wrote nothing to the server and called no third party", async () => {
  const after = await rowCounts();
  expect(after).toEqual(before);
  const sql = (await import("../db/helpers")).owner();
  const audit = await sql.query(
    "select count(*)::int as n from public.audit_log where actor not like 'demo-%'",
  );
  expect(Number(audit[0]?.n)).toBe(0);
  const origin = new URL(process.env.BASE_URL ?? "http://localhost:3400").origin;
  expect(seen.filter((r) => !r.url.startsWith(origin) && !r.url.startsWith("data:"))).toEqual([]);
  expect(seen.filter((r) => r.method !== "GET" && r.method !== "HEAD")).toEqual([]);
  expect(seen.filter((r) => r.url.includes("MARLOW") || r.url.includes("Whole milk"))).toEqual([]);
});
