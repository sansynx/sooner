import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const PUBLIC = ["/", "/shop", "/b", "/privacy", "/terms", "/deals/store", "/store/sign-in"];

async function setPrefs(page: Page, prefs: object) {
  await page.addInitScript((p) => localStorage.setItem("sooner:prefs", JSON.stringify(p)), prefs);
}

for (const variant of ["default", "high contrast"] as const) {
  test(`axe is clean (${variant})`, async ({ page }) => {
    await setPrefs(page, variant === "high contrast" ? { highContrast: true } : {});
    for (const path of PUBLIC) {
      await page.goto(path);
      await page.waitForTimeout(400);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(violations.map((v) => `${path}: ${v.id} (${v.nodes.length})`)).toEqual([]);
    }
  });
}

test("no horizontal scroll at 320px with the largest text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await setPrefs(page, { textScale: 2, bold: true, spacing: "loose" });
  for (const path of PUBLIC) {
    await page.goto(path);
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("reduce transparency swaps glass for solid surfaces", async ({ page }) => {
  await page.goto("/comfort");
  await page.getByRole("switch", { name: "Reduce transparency" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-transparency", "reduced");
  // A visible glass surface: the top bar on a laptop, the tab bar on a phone.
  const blur = await page
    .locator(".glass:visible")
    .first()
    .evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(blur).toBe("none");
});
