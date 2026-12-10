import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { resetTestBranch } from "../db/helpers";
import { signIn } from "./console";
import { projectContext } from "./fixtures";

const ROUTES = [
  "/store",
  "/store/receiving",
  "/store/stock",
  "/store/rescue",
  "/store/till",
  "/store/reports",
  "/store/settings",
];

test.describe.configure({ mode: "serial" });
test.beforeAll(() => resetTestBranch());

for (const variant of ["default", "high contrast"] as const) {
  test(`console axe is clean on every screen (${variant})`, async ({ browser }) => {
    const ctx = await projectContext(browser);
    await ctx.addInitScript(
      (p) => localStorage.setItem("sooner:prefs", JSON.stringify(p)),
      variant === "high contrast" ? { highContrast: true } : {},
    );
    const page = await ctx.newPage();
    await signIn(page, "ravi");
    for (const path of ROUTES) {
      await page.goto(path);
      await page.waitForTimeout(400);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(violations.map((v) => `${path}: ${v.id} (${v.nodes.length})`)).toEqual([]);
    }
    await ctx.close();
  });
}

test("no horizontal scroll at 320px with the largest text, and none at 375, 768, 1280 or 1920", async ({
  browser,
}) => {
  const ctx = await projectContext(browser, { viewport: { width: 320, height: 700 } });
  await ctx.addInitScript(() =>
    localStorage.setItem(
      "sooner:prefs",
      JSON.stringify({ textScale: 2, bold: true, spacing: "loose" }),
    ),
  );
  const page = await ctx.newPage();
  await signIn(page, "ravi");
  const widths = [320, 375, 768, 1280, 1920];
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: 900 });
    for (const path of ROUTES) {
      await page.goto(path);
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} at ${w}px`).toBeLessThanOrEqual(0);
    }
    if (w !== 320) {
      await page.goto("/store");
      await page.screenshot({ path: `.local/artifacts/today-${w}.png` });
    }
  }
  await ctx.close();
});

test("every console route loads without console errors or failed requests", async ({ browser }) => {
  const ctx = await projectContext(browser);
  const page = await ctx.newPage();
  const problems: string[] = [];
  // Firefox logs a font download cancelled by the next navigation (NS_BINDING_ABORTED); that is not a failure.
  const aborted = /downloadable font: download failed.*status=2152398850/;
  page.on(
    "console",
    (m) => m.type() === "error" && !aborted.test(m.text()) && problems.push(`console: ${m.text()}`),
  );
  page.on("pageerror", (e) => problems.push(`error: ${e.message}`));
  // A navigation cancels Next's in-flight background prefetches (`?_rsc=`); Firefox reports those as failed.
  page.on(
    "requestfailed",
    (r) => !r.url().includes("_rsc=") && problems.push(`failed: ${r.url()}`),
  );
  await signIn(page, "ravi");
  for (const path of ROUTES) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await page.waitForTimeout(300);
  }
  expect(problems).toEqual([]);
  await ctx.close();
});

test("the landing page offers both personas and the demo signs the owner in", async ({
  browser,
}) => {
  const ctx = await projectContext(browser);
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "I bought food" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "I run a store" })).toBeVisible();
  await page.getByRole("link", { name: /Open my pantry/ }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await page.goto("/");
  await page.getByRole("button", { name: /demo as the owner/ }).click();
  await expect(page).toHaveURL(/\/store$/);
  await expect(page.getByText(/Ravi, owner/)).toBeVisible();
  await ctx.close();
});
