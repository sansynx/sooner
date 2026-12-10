// Fails if a server-only secret name or a PEM/JWK private marker appears in the client bundle.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const FORBIDDEN = [
  "BASKET_SIGNING_PRIVATE_JWK",
  "EMAIL_API_KEY",
  // BETTER_AUTH_SECRET is not listed: better-auth's client code names it in a lazy env reader. Its value is checked below.
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "AUTH_DATABASE_URL",
  "DEMO_PASSWORD",
  "sooner_auth",
  "app_runtime:",
  "sooner_owner",
  "TURNSTILE_SECRET_KEY",
  "BEGIN PRIVATE KEY",
  "BEGIN EC PRIVATE KEY",
];
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

// Secret values from a local .env.local (when present) must not appear either. Only names are printed.
const secretValues = [];
if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!m || /^NEXT_PUBLIC_/.test(m[1])) continue;
    const value = m[2].replace(/^["']|["']$/g, "");
    if (value.length >= 12 && /(URL|SECRET|KEY|PASSWORD|TOKEN|JWK)/.test(m[1]))
      secretValues.push([m[1], value]);
  }
}
const hits = walk(".next/static").flatMap((file) => {
  const text = readFileSync(file, "utf8");
  return [
    ...FORBIDDEN.filter((s) => text.includes(s)).map((s) => `${file}: ${s}`),
    ...secretValues.filter(([, v]) => text.includes(v)).map(([n]) => `${file}: value of ${n}`),
  ];
});
if (hits.length) {
  console.error(`Server-only names found in the client bundle:\n${hits.join("\n")}`);
  process.exit(1);
}
console.log("client bundle is free of server-only secret names");
