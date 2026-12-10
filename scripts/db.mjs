// Database tooling over HTTPS (Neon's serverless driver), so it works where raw Postgres ports are closed.
//   node scripts/db.mjs migrate [--owner VAR]       apply db/neon-shim.sql (neon only) and migrations/*.sql
//   node scripts/db.mjs roles [--owner VAR] [--prefix P] [--rotate]   create the least-privilege runtime role
//   node scripts/db.mjs seed [--owner VAR]          idempotent demo data
//   node scripts/db.mjs seed-login [--owner VAR]    demo sign-in accounts (credentials come from DEMO_* env, never from git)
//   node scripts/db.mjs status [--owner VAR]        table list, RLS flags and row counts (no secrets)
// Secrets are read from the environment or .env.local and are never printed.
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const ROOT = new URL("..", import.meta.url).pathname;
const ENV_FILE = `${ROOT}.env.local`;

function loadEnv() {
  if (!existsSync(ENV_FILE)) return;
  for (const line of readFileSync(ENV_FILE, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  }
}
function setEnvFile(pairs) {
  const lines = existsSync(ENV_FILE)
    ? readFileSync(ENV_FILE, "utf8").split("\n").filter(Boolean)
    : [];
  const map = new Map(lines.map((l) => [l.split("=")[0], l]));
  for (const [k, v] of Object.entries(pairs))
    map.set(k, v.includes('"') ? `${k}=${v}` : `${k}="${v}"`);
  writeFileSync(ENV_FILE, `${[...map.values()].join("\n")}\n`, { mode: 0o600 });
}
const mask = (s) => `…${String(s).slice(-4)}`;

/** Splits SQL on top-level semicolons, respecting comments, quotes and $tag$ bodies. */
export function splitSql(text) {
  const out = [];
  let cur = "";
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    const two = text.slice(i, i + 2);
    if (two === "--") {
      const j = text.indexOf("\n", i);
      const end = j === -1 ? text.length : j;
      cur += text.slice(i, end);
      i = end;
    } else if (two === "/*") {
      const j = text.indexOf("*/", i + 2);
      const end = j === -1 ? text.length : j + 2;
      cur += text.slice(i, end);
      i = end;
    } else if (c === "'") {
      let j = i + 1;
      while (j < text.length) {
        if (text[j] === "'" && text[j + 1] === "'") j += 2;
        else if (text[j] === "'") break;
        else j++;
      }
      cur += text.slice(i, j + 1);
      i = j + 1;
    } else if (c === "$") {
      const m = text.slice(i).match(/^\$[A-Za-z_]*\$/);
      if (m) {
        const j = text.indexOf(m[0], i + m[0].length);
        const end = j === -1 ? text.length : j + m[0].length;
        cur += text.slice(i, end);
        i = end;
      } else {
        cur += c;
        i++;
      }
    } else if (c === ";") {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
      i++;
    } else {
      cur += c;
      i++;
    }
  }
  if (cur.trim().replace(/--.*$/gm, "").trim()) out.push(cur.trim());
  return out.filter((s) => s.replace(/--.*$/gm, "").trim());
}

const args = process.argv.slice(2);
const cmd = args[0];
const flag = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
loadEnv();
const ownerVar = flag("owner", "DATABASE_URL_OWNER_UNPOOLED");
const ownerUrl = process.env[ownerVar];
if (!ownerUrl) {
  console.error(
    `Set ${ownerVar} in .env.local (owner connection string; see docs/ARCHITECTURE.md).`,
  );
  process.exit(1);
}
const sql = neon(ownerUrl);
const run = (text, params = []) => sql.query(text, params);
const runFile = async (text) => {
  const stmts = splitSql(text);
  await sql.transaction((t) => stmts.map((s) => t.query(s)));
  return stmts.length;
};

if (cmd === "migrate") {
  await run(
    "create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  await run("alter table public.schema_migrations enable row level security");
  if ((process.env.DB_PROVIDER ?? "neon") === "neon") {
    await runFile(readFileSync(`${ROOT}db/neon-shim.sql`, "utf8"));
    console.log("applied provider shim (neon)");
  }
  const done = new Set((await run("select name from public.schema_migrations")).map((r) => r.name));
  for (const f of readdirSync(`${ROOT}migrations`)
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    if (done.has(f)) {
      console.log(`skip    ${f}`);
      continue;
    }
    const n = await runFile(readFileSync(`${ROOT}migrations/${f}`, "utf8"));
    await run("insert into public.schema_migrations (name) values ($1)", [f]);
    console.log(`applied ${f} (${n} statements)`);
  }
} else if (cmd === "roles") {
  const prefix = flag("prefix", "");
  const exists = (await run("select 1 from pg_roles where rolname = 'app_runtime'")).length > 0;
  const needPassword = !exists || args.includes("--rotate");
  const password = needPassword ? randomBytes(24).toString("base64url") : null;
  if (!exists)
    await run(
      `create role app_runtime login nosuperuser nobypassrls nocreatedb nocreaterole noinherit password '${password}'`,
    );
  else if (password) await run(`alter role app_runtime password '${password}'`);
  // INHERIT is needed so the runtime role gets the privileges and policies granted to "authenticated".
  await run("alter role app_runtime inherit");
  await run("grant authenticated to app_runtime");
  await run("grant usage on schema public, private to app_runtime");
  // The auth service role owns nothing; it can only touch the auth schema (users, sessions, accounts).
  const authExists = (await run("select 1 from pg_roles where rolname = 'sooner_auth'")).length > 0;
  const authPassword =
    !authExists || args.includes("--rotate") ? randomBytes(24).toString("base64url") : null;
  if (!authExists)
    await run(
      `create role sooner_auth login nosuperuser nobypassrls nocreatedb nocreaterole password '${authPassword}'`,
    );
  else if (authPassword) await run(`alter role sooner_auth password '${authPassword}'`);
  await run("grant usage on schema auth to sooner_auth");
  await run("grant select, insert, update, delete on all tables in schema auth to sooner_auth");
  await run(
    "alter default privileges in schema auth grant select, insert, update, delete on tables to sooner_auth",
  );
  const flags = await run(
    "select rolsuper, rolbypassrls, rolcreatedb from pg_roles where rolname = 'app_runtime'",
  );
  console.log("app_runtime flags", JSON.stringify(flags[0]));
  if (authPassword) {
    const u = new URL(ownerUrl);
    const pooled = u.host.includes("-pooler") ? u.host : u.host.replace(/^([^.]+)/, "$1-pooler");
    setEnvFile({
      [`${prefix}AUTH_DATABASE_URL`]: `postgresql://sooner_auth:${authPassword}@${pooled}${u.pathname}?sslmode=require`,
    });
    console.log(`wrote ${prefix}AUTH_DATABASE_URL (password ${mask(authPassword)})`);
  }
  if (password) {
    const u = new URL(ownerUrl);
    const host = u.host;
    const pooled = host.includes("-pooler") ? host : host.replace(/^([^.]+)/, "$1-pooler");
    const unpooled = host.replace("-pooler", "");
    const mk = (h) => `postgresql://app_runtime:${password}@${h}${u.pathname}?sslmode=require`;
    setEnvFile({
      [`${prefix}DATABASE_URL`]: mk(pooled),
      [`${prefix}DATABASE_URL_UNPOOLED`]: mk(unpooled),
    });
    console.log(
      `wrote ${prefix}DATABASE_URL and ${prefix}DATABASE_URL_UNPOOLED (password ${mask(password)})`,
    );
  } else {
    console.log("role exists; password unchanged (use --rotate)");
  }
} else if (cmd === "secrets") {
  // Generates what is missing (never overwrites) and publishes the public half of the signing key.
  const have = (k) => Boolean(process.env[k]);
  const add = {};
  if (!have("BETTER_AUTH_SECRET")) add.BETTER_AUTH_SECRET = randomBytes(32).toString("base64url");
  if (!have("NEXT_PUBLIC_APP_URL")) add.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
  if (!have("BASKET_SIGNING_PRIVATE_JWK")) {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    add.BASKET_SIGNING_PRIVATE_JWK = JSON.stringify(
      await crypto.subtle.exportKey("jwk", pair.privateKey),
    );
    add.BASKET_KID = "k2026n";
  }
  const pw = () => randomBytes(15).toString("base64url");
  if (!have("DEMO_LOGIN_EMAIL")) add.DEMO_LOGIN_EMAIL = "ravi@marlow-demo.test";
  if (!have("DEMO_LOGIN_PASSWORD")) add.DEMO_LOGIN_PASSWORD = pw();
  if (!have("DEMO_STAFF_EMAIL")) add.DEMO_STAFF_EMAIL = "asha@marlow-demo.test";
  if (!have("DEMO_STAFF_PASSWORD")) add.DEMO_STAFF_PASSWORD = pw();
  if (!have("DEMO_STOREB_EMAIL")) add.DEMO_STOREB_EMAIL = "zoe@kings-demo.test";
  if (!have("DEMO_STOREB_PASSWORD")) add.DEMO_STOREB_PASSWORD = pw();
  if (Object.keys(add).length) setEnvFile(add);
  const priv = JSON.parse(add.BASKET_SIGNING_PRIVATE_JWK ?? process.env.BASKET_SIGNING_PRIVATE_JWK);
  const kid = add.BASKET_KID ?? process.env.BASKET_KID ?? "k2026n";
  const pub = JSON.stringify({ kty: priv.kty, crv: priv.crv, x: priv.x, y: priv.y });
  await run(
    `insert into public.signing_keys (store_id, kid, public_jwk)
     select id, $1, $2::jsonb from public.stores where is_demo
     on conflict (store_id, kid) do update set public_jwk = excluded.public_jwk`,
    [kid, pub],
  );
  console.log(
    `generated: ${Object.keys(add).join(", ") || "nothing (all present)"}; public key ${kid} published for demo stores`,
  );
} else if (cmd === "seed") {
  const n = await runFile(readFileSync(`${ROOT}db/seed.sql`, "utf8"));
  console.log(`seed applied (${n} statements)`);
} else if (cmd === "seed-login") {
  // Gives the seeded demo users an email and a password hash. The passwords are read from the environment.
  const { hashPassword } = await import("better-auth/crypto");
  const people = [
    ["demo-ravi", "Ravi", "DEMO_LOGIN"],
    ["demo-asha", "Asha", "DEMO_STAFF"],
    ["demo-zoe", "Zoe", "DEMO_STOREB"],
  ];
  for (const [id, name, pre] of people) {
    const email = process.env[`${pre}_EMAIL`];
    const password = process.env[`${pre}_PASSWORD`];
    if (!email || !password) {
      console.error(`Set ${pre}_EMAIL and ${pre}_PASSWORD (run: node scripts/db.mjs secrets)`);
      process.exit(1);
    }
    await run(
      `update auth."user" set name = $2, email = $3, "emailVerified" = true, "updatedAt" = now() where id = $1`,
      [id, name, email.toLowerCase()],
    );
    const hash = await hashPassword(password);
    await run(`delete from auth.account where "userId" = $1 and "providerId" = 'credential'`, [id]);
    await run(
      `insert into auth.account (id, "accountId", "providerId", "userId", password) values ($1, $2, 'credential', $2, $3)`,
      [`acct-${id}`, id, hash],
    );
    console.log(`login ready for ${name} (${email.replace(/^(.).*@/, "$1***@")})`);
  }
} else if (cmd === "reset") {
  // Wipes every data table, then reseeds. Allowed on the test branch, or anywhere that holds only demo stores.
  const real = await run("select count(*)::int as n from public.stores where not is_demo");
  if (!ownerVar.startsWith("TEST_") && real[0].n > 0) {
    console.error("refusing: this database holds non-demo stores");
    process.exit(1);
  }
  await run(`truncate public.audit_log, public.waste_events, public.sale_lines, public.sales, public.markdowns,
    public.stock, public.batches, public.grns, public.markdown_rules, public.products, public.signing_keys,
    public.store_members, public.stores restart identity cascade`);
  await run(`delete from auth."user"`);
  await runFile(readFileSync(`${ROOT}db/seed.sql`, "utf8"));
  console.log("test branch reset and reseeded");
} else if (cmd === "status") {
  const rows = await run(`
    select c.relname as table, c.relrowsecurity as rls, c.relforcerowsecurity as forced,
           (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::int as rows
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' order by 1`);
  for (const r of rows) console.log(`${r.table.padEnd(18)} rls=${r.rls} rows=${r.rows}`);
} else {
  console.error("usage: db.mjs migrate|roles|seed|seed-login|secrets|reset|status [--owner VAR]");
  process.exit(1);
}
