import { type DBSchema, type IDBPDatabase, openDB } from "idb";
import type { Basket, Trust } from "./basket";
import type { ItemState, PantryItem } from "./pantry";

export type StoredBasket = {
  txn: string;
  parts: Record<number, string>;
  total: number;
  trust: Trust | "sample";
  storeName: string;
  savedAt: string;
};

interface Schema extends DBSchema {
  baskets: { key: string; value: StoredBasket };
  items: { key: string; value: PantryItem };
}

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;

const db = () => {
  dbPromise ??= openDB<Schema>("sooner", 1, {
    upgrade(d) {
      d.createObjectStore("baskets", { keyPath: "txn" });
      d.createObjectStore("items", { keyPath: "id" });
    },
  });
  return dbPromise;
};

export async function listItems(): Promise<PantryItem[]> {
  return (await db()).getAll("items");
}

export async function listBaskets(): Promise<StoredBasket[]> {
  return (await db()).getAll("baskets");
}

/** Saves one printed code. Saving the same code twice changes nothing. */
export async function saveBasketPart(
  basket: Basket,
  payload: string,
  trust: StoredBasket["trust"],
  storeName: string,
  now: Date,
): Promise<{ added: number; duplicate: boolean }> {
  const d = await db();
  const tx = d.transaction(["baskets", "items"], "readwrite");
  const existing = await tx.objectStore("baskets").get(basket.txn);
  const [partNo, total] = basket.part;
  if (existing?.parts[partNo]) {
    await tx.done;
    return { added: 0, duplicate: true };
  }
  await tx.objectStore("baskets").put({
    txn: basket.txn,
    parts: { ...existing?.parts, [partNo]: payload },
    total,
    trust,
    storeName,
    savedAt: existing?.savedAt ?? now.toISOString(),
  });
  for (const [i, it] of basket.items.entries()) {
    await tx.objectStore("items").put({
      ...it,
      id: `${basket.txn}:${partNo}:${i}`,
      txn: basket.txn,
      state: "active",
      storeName,
      region: basket.region,
    });
  }
  await tx.done;
  return { added: basket.items.length, duplicate: false };
}

export async function setBasketTrust(txn: string, trust: StoredBasket["trust"]): Promise<void> {
  const d = await db();
  const b = await d.get("baskets", txn);
  if (b) await d.put("baskets", { ...b, trust });
}

export async function setItemState(
  id: string,
  state: ItemState,
  frozenUntil?: string,
): Promise<void> {
  const d = await db();
  const item = await d.get("items", id);
  if (item) await d.put("items", { ...item, state, frozenUntil });
}

export async function exportAll(): Promise<string> {
  const d = await db();
  return JSON.stringify({
    app: "sooner",
    version: 1,
    baskets: await d.getAll("baskets"),
    items: await d.getAll("items"),
  });
}
