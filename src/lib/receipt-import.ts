import type { BasketItem } from "./basket";
import {
  type Basket,
  type DecodedBasket,
  decodeBasket,
  ES256,
  type KeyRecord,
  makeTxnCode,
  signBasket,
  type Trust,
  verifyBasket,
} from "./basket";
import { addDays } from "./dates";
import { loadRegistry } from "./registry";

export type Preview = {
  payload: string;
  decoded: DecodedBasket;
  trust: Trust | "sample";
  storeName: string;
};

/** Accepts a full receipt link, a bare payload, or text that contains either. */
export function extractPayload(text: string): string {
  const trimmed = text.trim();
  const hash = trimmed.lastIndexOf("#");
  return (hash >= 0 ? trimmed.slice(hash + 1) : trimmed).replace(/\s+/g, "");
}

export async function previewPayload(
  payload: string,
  extraKeys: Array<KeyRecord & { name: string }> = [],
): Promise<Preview> {
  const decoded = decodeBasket(payload);
  const keys = [...extraKeys, ...(await loadRegistry())];
  const trust = await verifyBasket(decoded, keys);
  const storeName =
    keys.find((k) => k.store === decoded.basket.store)?.name ?? `Store ${decoded.basket.store}`;
  return { payload, decoded, trust, storeName };
}

export async function reverify(payload: string): Promise<Trust> {
  return verifyBasket(decodeBasket(payload), await loadRegistry());
}

type Row = [string, number, number, BasketItem["dateType"], BasketItem["category"], string?];
const SAMPLE_ROWS: Row[] = [
  ["Sourdough loaf", 1, 0, "best_before", "bakery"],
  ["Strawberries 400g", 1, 1, "best_before", "produce"],
  ["Whole milk 2 pint", 2, 2, "use_by", "dairy", "M2611A"],
  ["Chicken breast fillets", 1, 3, "use_by", "meat", "CH118"],
  ["Greek yoghurt 500g", 1, 5, "use_by", "dairy", "Y4402"],
  ["Mature cheddar 350g", 1, 21, "best_before", "dairy", "C9921"],
];

/** A sample receipt signed on this device with a throwaway key, so it works with no network. */
export async function makeSamplePreview(today: string): Promise<Preview> {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(ES256, true, [
    "sign",
    "verify",
  ]);
  const basket: Basket = {
    store: "SAMPLE",
    txn: makeTxnCode(),
    date: today,
    region: "in",
    part: [1, 1],
    items: SAMPLE_ROWS.map(([name, qty, days, dateType, category, batch]) => ({
      name,
      qty,
      expiry: addDays(today, days),
      dateType,
      category,
      ...(batch ? { batch } : {}),
    })),
  };
  const payload = await signBasket(basket, "sample", privateKey);
  const jwk = await crypto.subtle.exportKey("jwk", publicKey);
  const preview = await previewPayload(payload, [
    { kid: "sample", store: "SAMPLE", jwk, revoked: false, name: "Sample receipt" },
  ]);
  return { ...preview, trust: "sample" };
}
