// Starts the production build against the Neon test branch (not main). Secrets are read from .env.local, never printed.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const env = { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" };
for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
}
env.DATABASE_URL = env.TEST_DATABASE_URL;
env.DATABASE_URL_UNPOOLED = env.TEST_DATABASE_URL_UNPOOLED;
env.AUTH_DATABASE_URL = env.TEST_AUTH_DATABASE_URL;
env.AUTH_SIGNIN_RATE_MAX = "500"; // the suites sign in many times a minute from one address
env.NEXT_PUBLIC_APP_URL = `http://localhost:${process.argv[2] ?? 3400}`;
spawn("pnpm", ["exec", "next", "start", "-p", process.argv[2] ?? "3400"], {
  env,
  stdio: "inherit",
});
