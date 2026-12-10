import { ES256 } from "@/lib/basket";
import { DEMO_STORE } from "@/lib/engine/demo";
import { getDb } from "./db";
import { env } from "./env";

type Signer = { kid: string; privateKey: CryptoKey; publicJwk: JsonWebKey };

const g = globalThis as { __soonerDevSigner?: Promise<Signer> };

const publicPart = (jwk: JsonWebKey): JsonWebKey => ({
  kty: jwk.kty,
  crv: jwk.crv,
  x: jwk.x,
  y: jwk.y,
});

async function fromEnv(raw: string, kid: string): Promise<Signer> {
  const jwk = JSON.parse(raw) as JsonWebKey;
  const privateKey = await crypto.subtle.importKey("jwk", jwk, ES256, false, ["sign"]);
  return { kid, privateKey, publicJwk: publicPart(jwk) };
}

/**
 * The signing key lives only in an Amplify secret. In development without one, a throwaway
 * key keeps the demo working; in production its absence disables signing instead.
 */
export async function getSigner(): Promise<Signer | null> {
  const { BASKET_SIGNING_PRIVATE_JWK, BASKET_KID } = env();
  if (BASKET_SIGNING_PRIVATE_JWK) return fromEnv(BASKET_SIGNING_PRIVATE_JWK, BASKET_KID);
  if (process.env.NODE_ENV === "production") return null;
  g.__soonerDevSigner ??= crypto.subtle
    .generateKey(ES256, true, ["sign", "verify"])
    .then(async (pair) => ({
      kid: "dev",
      privateKey: pair.privateKey,
      publicJwk: publicPart(await crypto.subtle.exportKey("jwk", pair.publicKey)),
    }));
  return g.__soonerDevSigner;
}

type Published = { store: string; kid: string; name: string; jwk: JsonWebKey; revoked: boolean };

/** Keys stored in the database (when configured), plus the environment signer for the demo store. */
export async function publishedKeys(): Promise<Published[]> {
  const keys: Published[] = [];
  const db = getDb();
  if (db) {
    try {
      const rows = await db.query(
        "select store, kid, name, jwk, revoked from public.published_keys()",
      );
      keys.push(...(rows as unknown as Published[]));
    } catch {
      // The key list must keep working when the database is unreachable; the error is not logged with details.
    }
  }
  const s = await getSigner();
  if (s && !keys.some((k) => k.store === DEMO_STORE.code && k.kid === s.kid))
    keys.push({
      store: DEMO_STORE.code,
      kid: s.kid,
      name: DEMO_STORE.name,
      jwk: s.publicJwk,
      revoked: false,
    });
  return keys;
}
