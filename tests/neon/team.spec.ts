import { expect, test } from "@playwright/test";
import { resetTestBranch } from "../db/helpers";
import { one, signIn } from "./console";
import { projectContext } from "./fixtures";

test.beforeAll(() => resetTestBranch());

test("owner adds a till person, they sign in with a one-time password, the owner removes them", async ({
  browser,
}) => {
  const email = `till-${Date.now()}@example.test`;
  const owner = await projectContext(browser);
  const ravi = await owner.newPage();
  await signIn(ravi, "ravi");
  await ravi.goto("/store/settings");
  await ravi.getByLabel("Name", { exact: true }).fill("Test Till");
  await ravi.getByLabel("Work email").fill(email);
  await ravi.getByRole("button", { name: "Add person" }).click();
  const box = ravi.getByRole("status").filter({ hasText: "one-time password" });
  await expect(box).toBeVisible();
  const password = ((await box.locator("code").textContent()) ?? "").trim();
  expect(password.length).toBeGreaterThanOrEqual(16);

  // The password is stored only as a hash, and the membership is staff.
  const account = await one(
    `select a.password, m.role from auth.account a
       join auth."user" u on u.id = a."userId"
       join public.store_members m on m.user_id = u.id
      where u.email = $1`,
    [email],
  );
  expect(account?.role).toBe("staff");
  expect(String(account?.password)).not.toContain(password);
  expect(String(account?.password).length).toBeGreaterThan(40);

  // The new person signs in and sees the console without the Team card.
  const staffCtx = await projectContext(browser);
  const till = await staffCtx.newPage();
  await till.goto("/store/sign-in");
  await till.getByLabel("Email").fill(email);
  await till.getByLabel("Password").fill(password);
  await till.getByRole("button", { name: "Sign in" }).click();
  await expect(till).toHaveURL(/\/store$/);
  await till.goto("/store/settings");
  await expect(till.getByRole("heading", { name: "Change my password" })).toBeVisible();
  await expect(till.getByRole("heading", { name: "Team", exact: true })).toHaveCount(0);

  // Removing them ends access straight away.
  ravi.once("dialog", (d) => d.accept());
  await ravi
    .getByRole("listitem")
    .filter({ hasText: email })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect
    .poll(async () =>
      Number(
        (
          await one(
            `select count(*)::int as n from public.store_members m join auth."user" u on u.id = m.user_id where u.email = $1`,
            [email],
          )
        )?.n,
      ),
    )
    .toBe(0);
  await till.goto("/store");
  await expect(till).toHaveURL(/sign-in/);
  await owner.close();
  await staffCtx.close();
});

test("session cookies are HttpOnly, and unknown stores leak nothing", async ({ browser }) => {
  const ctx = await projectContext(browser);
  const page = await ctx.newPage();
  await signIn(page, "ravi");
  const cookies = await ctx.cookies();
  const session = cookies.find((c) => /session_token/.test(c.name));
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  const res = await ctx.request.get("/api/deals/not-a-store");
  expect([200, 400, 404]).toContain(res.status());
  expect(await res.text()).not.toMatch(/postgres|password|stack|at \w+ \(/i);
  const headers = (await ctx.request.get("/store/sign-in")).headers();
  expect(headers["x-powered-by"]).toBeUndefined();
  expect(headers["strict-transport-security"] ?? "").toMatch(/max-age/);
  await ctx.close();
});
