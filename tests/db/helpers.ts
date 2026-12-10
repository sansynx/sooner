import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

/** Loads .env.local into process.env without printing anything. */
export function loadEnv() {
  if (!existsSync(".env.local")) return;
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m?.[1] && !(m[1] in process.env))
      process.env[m[1]] = (m[2] ?? "").replace(/^"(.*)"$/, "$1");
  }
}
loadEnv();

export const MARLOW = "11111111-1111-4111-8111-111111111111";
export const KINGS = "22222222-2222-4222-8222-222222222222";
export const MILK = "05000169005743";
export const CHICKEN = "05000169005767";

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set (see .env.example)`);
  return v;
};

/** Ground truth: queries as the owner, independent of the runtime role and of RLS. */
export const owner = () => neon(need("TEST_DATABASE_URL_OWNER_UNPOOLED"));

/** Wipes and reseeds the Neon test branch, and publishes the signing key for the demo stores. */
export function resetTestBranch() {
  const env = { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" };
  for (const args of [["reset"], ["secrets"], ["seed-login"]]) {
    const r = spawnSync(
      "node",
      ["scripts/db.mjs", ...args, "--owner", "TEST_DATABASE_URL_OWNER_UNPOOLED"],
      {
        env,
        encoding: "utf8",
      },
    );
    if (r.status !== 0) throw new Error(`db.mjs ${args[0]} failed: ${r.stderr.slice(0, 300)}`);
  }
}

export const testRuntimeUrl = () => need("TEST_DATABASE_URL");
