import { expect, type Page, test } from "@playwright/test";

const BASKET = {
  date: new Date().toISOString().slice(0, 10),
  region: "in",
  items: [
    {
      name: "Toned milk 1 L",
      qty: 1,
      expiry: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10),
      dateType: "use_by",
      category: "dairy",
    },
  ],
};

/** Records every request a page makes so the privacy promise is tested, not just stated. */
function watch(page: Page) {
  const seen: { method: string; url: string }[] = [];
  page.on("request", (r) => seen.push({ method: r.method(), url: r.url() }));
  return seen;
}

test("opening and saving a basket makes no server write and no third-party request", async ({
  page,
  request,
  baseURL,
}) => {
  const res = await request.post("/api/sign", { data: BASKET });
  expect(res.ok()).toBe(true);
  const { links } = (await res.json()) as { links: string[] };
  expect(links.length).toBeGreaterThan(0);

  const seen = watch(page);
  await page.goto(links[0] as string);
  await expect(page.getByText("Toned milk 1 L").first()).toBeVisible();
  await page.getByRole("button", { name: "Save to my pantry" }).click();
  await expect(page.getByRole("heading", { name: "Pantry", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Toned milk 1 L").first()).toBeVisible();

  const origin = new URL(baseURL as string).origin;
  const outside = seen.filter((r) => !r.url.startsWith(origin) && !r.url.startsWith("data:"));
  const writes = seen.filter((r) => r.method !== "GET" && r.method !== "HEAD");
  expect(outside, "third-party requests").toEqual([]);
  expect(writes, "server writes").toEqual([]);
  // The fragment (the basket) never appears in any request URL.
  expect(seen.filter((r) => r.url.includes("#") || r.url.includes("Toned"))).toEqual([]);
});

test("a tampered basket is rejected", async ({ page, request }) => {
  const res = await request.post("/api/sign", { data: BASKET });
  const { links } = (await res.json()) as { links: string[] };
  const link = links[0] as string;
  const i = link.indexOf("#") + 40;
  const flipped = link.slice(0, i) + (link[i] === "A" ? "B" : "A") + link.slice(i + 1);
  await page.goto(flipped);
  await expect(page.getByText("Toned milk 1 L").first()).toBeHidden();
  await expect(
    page
      .getByRole("alert")
      .or(page.getByText(/could not|not valid|unverified/i))
      .first(),
  ).toBeVisible();
});
