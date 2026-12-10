import { expect, test } from "@playwright/test";

test("sample receipt to pantry to calendar download", async ({ page }) => {
  await page.goto("/shop");
  await page.getByRole("button", { name: "Try an example receipt" }).click();
  await expect(page.getByText("Example receipt, made on this phone")).toBeVisible();
  await page.getByRole("button", { name: "Save to my pantry" }).click();
  await expect(page.getByRole("heading", { name: "Pantry", exact: true })).toBeVisible();
  await expect(page.getByText("Use today", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: /Sourdough loaf/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: "Used it" })).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to my calendar" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("sooner-reminders.ics");
});
