import { mkdirSync, writeFileSync } from "node:fs";

const kid = process.argv[2] ?? `k${new Date().getUTCFullYear()}a`;
const { privateKey, publicKey } = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"],
);
const priv = await crypto.subtle.exportKey("jwk", privateKey);
const pub = await crypto.subtle.exportKey("jwk", publicKey);

mkdirSync(new URL("../.local", import.meta.url), { recursive: true });
writeFileSync(new URL(`../.local/${kid}.private.jwk.json`, import.meta.url), JSON.stringify(priv), {
  mode: 0o600,
});
writeFileSync(
  new URL(`../.local/${kid}.public.jwk.json`, import.meta.url),
  JSON.stringify(pub, null, 2),
);
console.log(
  `Wrote .local/${kid}.private.jwk.json (keep secret) and .local/${kid}.public.jwk.json (publish).`,
);
