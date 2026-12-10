import { expect, test } from "@playwright/test";

const ROUTES = [
  "/",
  "/shop",
  "/b",
  "/comfort",
  "/deals/store",
  "/privacy",
  "/terms",
  "/store/sign-in",
];

test("every route loads without console errors or failed requests", async ({ page }) => {
  const problems: string[] = [];
  // Without a database the public deals API answers 503 by design; the page shows its empty state.
  let dealsUnavailable = false;
  page.on("response", (r) => {
    if (r.url().includes("/api/deals/") && r.status() === 503) dealsUnavailable = true;
  });
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (dealsUnavailable && m.text().includes("status of 503")) return;
    problems.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`error: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`failed: ${r.url()}`));
  for (const path of ROUTES) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await page.waitForTimeout(300);
  }
  expect(problems).toEqual([]);
});

test("security headers are present", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("no-referrer");
  expect(h["permissions-policy"]).toContain("microphone=()");
  expect(h["x-powered-by"]).toBeUndefined();
  if (process.env.CHECK_PROD_HEADERS) {
    expect(h["strict-transport-security"]).toContain("max-age=");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  }
});

test("private routes are not indexable", async ({ page, request }) => {
  for (const path of ["/b", "/store/sign-in", "/store"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  }
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /store/");
});

test("the health route answers", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(await res.json()).toEqual({ ok: true });
});

test("sign refuses oversize and malformed bodies", async ({ request }) => {
  expect((await request.post("/api/sign", { data: "x".repeat(70_000) })).status()).toBe(413);
  expect((await request.post("/api/sign", { data: { nope: 1 } })).status()).toBe(400);
});

test("keyboard alone reaches the primary action on the shopper home", async ({ page }) => {
  await page.goto("/shop");
  await page.getByRole("button", { name: "Try an example receipt" }).waitFor();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    const name = await page.evaluate(() => document.activeElement?.textContent ?? "");
    if (/example receipt/i.test(name)) return;
  }
  throw new Error("Tab never reached the example receipt button");
});
