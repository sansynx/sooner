import { beforeAll, describe, expect, it } from "vitest";
import {
  type Basket,
  type BasketItem,
  decodeBasket,
  ES256,
  type KeyRecord,
  makeTxnCode,
  mergeParts,
  sanitiseName,
  signBasket,
  signBasketParts,
  verifyBasket,
} from "@/lib/basket";

let priv: CryptoKey;
let keys: KeyRecord[];
let otherKeys: KeyRecord[];

beforeAll(async () => {
  const a = await crypto.subtle.generateKey(ES256, true, ["sign", "verify"]);
  const b = await crypto.subtle.generateKey(ES256, true, ["sign", "verify"]);
  priv = a.privateKey;
  keys = [
    {
      kid: "k1",
      store: "DEMO",
      jwk: await crypto.subtle.exportKey("jwk", a.publicKey),
      revoked: false,
    },
  ];
  otherKeys = [
    {
      kid: "k1",
      store: "DEMO",
      jwk: await crypto.subtle.exportKey("jwk", b.publicKey),
      revoked: false,
    },
  ];
});

const item = (i: number): BasketItem => ({
  name: `Organic whole milk ${i}`,
  qty: 1 + (i % 3),
  expiry: `2026-12-1${i % 9}`,
  dateType: "use_by",
  category: "dairy",
  batch: `L${i}`,
});
const basket = (n: number): Basket => ({
  store: "DEMO",
  txn: "AB23CD45",
  date: "2026-12-09",
  region: "uk",
  part: [1, 1],
  items: Array.from({ length: n }, (_, i) => item(i)),
});

describe("basket payload", () => {
  it("round trips and verifies", async () => {
    const payload = await signBasket(basket(5), "k1", priv);
    const decoded = decodeBasket(payload);
    expect(decoded.basket).toEqual(basket(5));
    expect(await verifyBasket(decoded, keys)).toBe("verified");
  });

  it("stays small for a typical basket", async () => {
    const payload = await signBasket(basket(8), "k1", priv);
    expect(payload.length).toBeLessThan(600);
  });

  it("detects tampering anywhere in the signed bytes", async () => {
    const payload = await signBasket(basket(3), "k1", priv);
    for (const at of [4, 20, 70, payload.length - 3]) {
      const swapped = payload[at] === "A" ? "B" : "A";
      const forged = payload.slice(0, at) + swapped + payload.slice(at + 1);
      let trust: string;
      try {
        trust = await verifyBasket(decodeBasket(forged), keys);
      } catch {
        trust = "rejected";
      }
      expect(trust).not.toBe("verified");
    }
  });

  it("rejects a signature from a different key", async () => {
    const decoded = decodeBasket(await signBasket(basket(2), "k1", priv));
    expect(await verifyBasket(decoded, otherKeys)).toBe("invalid_signature");
  });

  it("flags unknown and revoked keys", async () => {
    const decoded = decodeBasket(await signBasket(basket(2), "k1", priv));
    expect(await verifyBasket(decoded, [])).toBe("unknown_key");
    expect(
      await verifyBasket(
        decoded,
        keys.map((k) => ({ ...k, revoked: true })),
      ),
    ).toBe("revoked");
  });

  it("refuses garbage, other versions and oversize links", () => {
    expect(() => decodeBasket("!!!")).toThrow();
    expect(() => decodeBasket("AAAA")).toThrow();
    expect(() => decodeBasket("A".repeat(9000))).toThrow(/too long/);
    expect(() => decodeBasket(`Ag${"A".repeat(200)}`)).toThrow(/newer version/);
  });

  it("sanitises names", () => {
    expect(sanitiseName("  Milk\u0000‮  2L  ")).toBe("Milk 2L");
    expect(sanitiseName("<b>Fancy</b> ＭＩＬＫ")).toBe("<b>Fancy</b> MILK");
    expect([...sanitiseName("x".repeat(40))]).toHaveLength(24);
  });

  it("splits more than 25 items into independently signed parts and merges them", async () => {
    const links = await signBasketParts(
      { ...basket(40), part: undefined } as never,
      "k1",
      priv,
      "https://x/b#",
    );
    expect(links.length).toBeGreaterThan(1);
    const parts = await Promise.all(
      links.map(async (l) => {
        const d = decodeBasket(l.split("#")[1] ?? "");
        expect(await verifyBasket(d, keys)).toBe("verified");
        expect(d.basket.items.length).toBeLessThanOrEqual(25);
        return d.basket;
      }),
    );
    const merged = mergeParts([...parts, parts[0] as Basket]);
    expect(merged.items).toHaveLength(40);
    expect(new Set(parts.map((p) => p.txn)).size).toBe(1);
  });

  it("makes 8-character transaction codes", () => {
    expect(makeTxnCode()).toMatch(/^[A-Z2-9]{8}$/);
  });
});
