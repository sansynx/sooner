import "./zod-config";
import { decode, encode } from "cborg";
import { deflateSync, inflateSync } from "fflate";
import { z } from "zod";
import { CATEGORIES, categoryByCode } from "./categories";
import { fromDays2020, isIsoDate, toDays2020 } from "./dates";
import type { CategoryId, DateType, Region } from "./types";

const BASKET_VERSION = 1;
const MAX_ITEMS_PER_CODE = 25;
export const MAX_NAME_LENGTH = 24;
const MAX_LINK_CHARS = 900;
const MAX_PAYLOAD_CHARS = 8000;
const MAX_INFLATED_BYTES = 32_768;
const SIGNATURE_BYTES = 64;
const DATE_TYPE_CODES: DateType[] = ["use_by", "best_before", "sell_by"];

export type BasketItem = {
  name: string;
  qty: number;
  expiry: string;
  dateType: DateType;
  category: CategoryId;
  batch?: string;
};

export type Basket = {
  store: string;
  txn: string;
  date: string;
  region: Region;
  part: [number, number];
  items: BasketItem[];
};

export type BasketErrorCode = "malformed" | "unsupported_version" | "too_large";

export class BasketError extends Error {
  constructor(
    readonly code: BasketErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export function sanitiseName(raw: string): string {
  const clean = raw
    .normalize("NFKC")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping control characters is the point
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return [...clean].slice(0, MAX_NAME_LENGTH).join("");
}

const wireItem = z.tuple([
  z.string().min(1).max(64),
  z.number().int().min(1).max(99),
  z.number().int().min(0).max(40_000),
  z.number().int().min(0).max(2),
  z.number().int().min(1).max(9),
  z.string().max(12).optional(),
]);

const wireBody = z.object({
  s: z.string().min(1).max(12),
  t: z.string().regex(/^[A-Za-z0-9]{8}$/),
  d: z.string().refine(isIsoDate),
  r: z.enum(["in", "uk", "us"]),
  p: z.tuple([z.number().int().min(1).max(20), z.number().int().min(1).max(20)]),
  i: z.array(wireItem).min(1).max(MAX_ITEMS_PER_CODE),
});

function toWire(b: Basket): z.infer<typeof wireBody> {
  return {
    s: b.store,
    t: b.txn,
    d: b.date,
    r: b.region,
    p: b.part,
    i: b.items.map((it) => {
      const row: [string, number, number, number, number, string?] = [
        sanitiseName(it.name),
        it.qty,
        toDays2020(it.expiry),
        DATE_TYPE_CODES.indexOf(it.dateType),
        CATEGORIES[it.category].code,
      ];
      if (it.batch) row.push(it.batch);
      return row;
    }),
  };
}

function fromWire(w: z.infer<typeof wireBody>): Basket {
  return {
    store: w.s,
    txn: w.t,
    date: w.d,
    region: w.r,
    part: w.p,
    items: w.i.map(([name, qty, expiry, dt, cat, batch]) => {
      const category = categoryByCode(cat);
      const dateType = DATE_TYPE_CODES[dt];
      if (!category || !dateType)
        throw new BasketError("malformed", "This receipt has an item type we do not know.");
      const item: BasketItem = {
        name: sanitiseName(name),
        qty,
        expiry: fromDays2020(expiry),
        dateType,
        category,
      };
      if (batch) item.batch = batch;
      return item;
    }),
  };
}

type Bytes = Uint8Array<ArrayBuffer>;

const b64urlEncode = (bytes: Uint8Array): string => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};

const b64urlDecode = (text: string): Bytes => {
  if (!/^[A-Za-z0-9_-]+$/.test(text))
    throw new BasketError("malformed", "This receipt link is damaged.");
  const bin = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const concat = (...parts: Uint8Array[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

const enc = new TextEncoder();
const dec = new TextDecoder();

function signedPart(kid: string, body: Uint8Array): Bytes {
  const kidBytes = enc.encode(kid);
  return concat(Uint8Array.of(BASKET_VERSION, kidBytes.length), kidBytes, body);
}

export const ES256 = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;

/** Builds the signed, compressed, base64url payload that follows the # in the receipt link. */
export async function signBasket(
  basket: Basket,
  kid: string,
  privateKey: CryptoKey,
): Promise<string> {
  const body = deflateSync(encode(toWire(basket)), { level: 9 });
  const message = signedPart(kid, body);
  const sig = new Uint8Array(await crypto.subtle.sign(SIGN, privateKey, message));
  const kidBytes = enc.encode(kid);
  return b64urlEncode(concat(Uint8Array.of(BASKET_VERSION, kidBytes.length), kidBytes, sig, body));
}

export type DecodedBasket = {
  basket: Basket;
  kid: string;
  /** Everything the signature covers, kept so it can be verified later, offline. */
  message: Bytes;
  signature: Bytes;
};

/** Parses and validates a payload without trusting it. Signature checking is separate. */
export function decodeBasket(payload: string): DecodedBasket {
  if (payload.length > MAX_PAYLOAD_CHARS)
    throw new BasketError("too_large", "This receipt link is too long to be real.");
  const bytes = b64urlDecode(payload);
  const version = bytes[0];
  if (version !== BASKET_VERSION) {
    throw new BasketError(
      "unsupported_version",
      "This receipt was made by a newer version of Sooner. Update the app and try again.",
    );
  }
  const kidLen = bytes[1] ?? 0;
  const kidEnd = 2 + kidLen;
  if (kidLen === 0 || bytes.length <= kidEnd + SIGNATURE_BYTES)
    throw new BasketError("malformed", "This receipt link is damaged.");
  const kid = dec.decode(bytes.slice(2, kidEnd));
  const signature = bytes.slice(kidEnd, kidEnd + SIGNATURE_BYTES);
  const body = bytes.slice(kidEnd + SIGNATURE_BYTES);
  try {
    const inflated = inflateSync(body);
    if (inflated.length > MAX_INFLATED_BYTES)
      throw new BasketError("too_large", "This receipt is too large to be real.");
    const basket = fromWire(wireBody.parse(decode(inflated)));
    return { basket, kid, message: signedPart(kid, body), signature };
  } catch (e) {
    if (e instanceof BasketError) throw e;
    throw new BasketError("malformed", "This receipt link is damaged. Try scanning the QR again.");
  }
}

export type KeyRecord = { kid: string; store: string; jwk: JsonWebKey; revoked: boolean };
export type Trust = "verified" | "unknown_key" | "revoked" | "invalid_signature";

async function importPublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey("jwk", jwk, ES256, true, ["verify"]);
}

/** Checks the signature against the store's published key. */
export async function verifyBasket(decoded: DecodedBasket, keys: KeyRecord[]): Promise<Trust> {
  const record = keys.find((k) => k.kid === decoded.kid && k.store === decoded.basket.store);
  if (!record) return "unknown_key";
  if (record.revoked) return "revoked";
  const key = await importPublicKey(record.jwk);
  const ok = await crypto.subtle.verify(SIGN, key, decoded.signature, decoded.message);
  return ok ? "verified" : "invalid_signature";
}

export function makeTxnCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** Splits a large basket into independently signed parts that share one transaction code. */
export async function signBasketParts(
  base: Omit<Basket, "part">,
  kid: string,
  privateKey: CryptoKey,
  linkPrefix: string,
): Promise<string[]> {
  let size = MAX_ITEMS_PER_CODE;
  for (;;) {
    const chunks: BasketItem[][] = [];
    for (let i = 0; i < base.items.length; i += size) chunks.push(base.items.slice(i, i + size));
    const links = await Promise.all(
      chunks.map(
        async (items, i) =>
          linkPrefix +
          (await signBasket({ ...base, part: [i + 1, chunks.length], items }, kid, privateKey)),
      ),
    );
    if (size === 1 || links.every((l) => l.length <= MAX_LINK_CHARS)) return links;
    size = Math.max(1, Math.floor(size / 2));
  }
}

/** Combines parts that share a transaction code into one basket, de-duplicating repeat scans. */
export function mergeParts(parts: Basket[]): Basket {
  const first = parts[0];
  if (!first) throw new BasketError("malformed", "There is nothing to merge.");
  const sorted = [...parts].sort((a, b) => a.part[0] - b.part[0]);
  const seen = new Set<number>();
  const items: BasketItem[] = [];
  for (const p of sorted) {
    if (seen.has(p.part[0])) continue;
    seen.add(p.part[0]);
    items.push(...p.items);
  }
  return { ...first, part: [seen.size, first.part[1]], items };
}
