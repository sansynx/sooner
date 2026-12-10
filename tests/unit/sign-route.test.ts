import { expect, test } from "vitest";
import { GET as health } from "@/app/api/health/route";
import { POST } from "@/app/api/sign/route";

const post = (body: string, headers: Record<string, string> = {}) =>
  POST(
    new Request("http://localhost/api/sign", {
      method: "POST",
      body,
      headers: { "x-forwarded-for": `t-${Math.random()}`, ...headers },
    }),
  );

test("health reports ok and is not cached", async () => {
  const res = health();
  expect(await res.json()).toEqual({ ok: true });
  expect(res.headers.get("cache-control")).toBe("no-store");
});

test("sign refuses a body over the size limit", async () => {
  expect((await post("x".repeat(70_000))).status).toBe(413);
});

test("sign refuses malformed JSON and bad shapes with a plain message", async () => {
  for (const body of ["not json", "{}", JSON.stringify({ date: "2026-13-40" })]) {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/could not be turned/);
  }
});

test("sign rate-limits one caller", async () => {
  const ip = { "x-forwarded-for": "9.9.9.9" };
  let last = 0;
  for (let i = 0; i < 31; i++) last = (await post("{}", ip)).status;
  expect(last).toBe(429);
});
