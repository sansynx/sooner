import { addDays, todayIn } from "../dates";
import { gtinCheckDigit } from "../gs1";
import type { Currency } from "../money";
import type { Batch, DateType, Product, StockLine, StoreConfig } from "../types";
import { refreshSuggestions } from "./markdowns";
import { cloneState, type Sale, type SaleLine, type StoreState } from "./state";

export const DEMO_STORE: StoreConfig = {
  id: "demo",
  name: "My store",
  code: "DEMO",
  region: "in",
  timezone: "Asia/Kolkata",
  currency: "INR",
  saleCutoff: "20:00",
};

/** Catalogue prices are written in paise. Other currencies use a rough scale, for starter prices only. */
const SCALE: Record<Currency, number> = {
  INR: 1,
  GBP: 0.0097,
  USD: 0.012,
  EUR: 0.011,
  AED: 0.044,
  AUD: 0.018,
  CAD: 0.016,
  SGD: 0.016,
};
const scaled = (paise: number, currency: Currency) =>
  currency === "INR" ? paise : Math.max(5, Math.round((paise * SCALE[currency]) / 5) * 5);

const gtin = (body13: string) => `0${body13}${gtinCheckDigit(`0${body13}`)}`;

type Row = [string, string, Product["category"], number, number, number, DateType, boolean?];
// [body, name, category, price (pence), cost (pence), min shelf life days, date type, regulated]
const ROWS: Row[] = [
  ["500016900574", "Toned milk 1 L", "dairy", 6800, 5500, 3, "use_by"],
  ["500016900575", "Curd 400 g", "dairy", 4500, 3200, 4, "use_by"],
  ["500016900576", "Cheese slices 200 g", "dairy", 14000, 10500, 7, "best_before"],
  ["500016900577", "Chicken curry cut 500 g", "meat", 21000, 16000, 3, "use_by"],
  ["500016900578", "Rohu fish steaks 500 g", "meat", 26000, 19500, 3, "use_by"],
  ["500016900579", "Biryani cook-in kit", "deli", 18000, 12500, 3, "use_by"],
  ["500016900580", "Whole wheat bread 400 g", "bakery", 5500, 3800, 1, "best_before"],
  ["500016900581", "Pav buns x6", "bakery", 4000, 2600, 1, "best_before"],
  ["500016900582", "Bananas 6 pcs", "produce", 6000, 4000, 2, "best_before"],
  ["500016900583", "Spinach 250 g", "produce", 3000, 2000, 3, "use_by"],
  ["500016900584", "Strawberries 250 g", "produce", 12000, 8000, 2, "best_before"],
  ["500016900585", "Tomato puree 200 g", "ambient", 6000, 4000, 60, "best_before"],
  ["500016900586", "Atta noodles 400 g", "ambient", 8000, 5500, 60, "best_before"],
  ["500016900587", "Infant formula stage 1, 400 g", "ambient", 65000, 52000, 90, "use_by", true],
  ["500016900588", "Frozen green peas 500 g", "frozen", 11000, 8000, 60, "best_before"],
];

const demoProducts = (currency: Currency = "INR"): Record<string, Product> =>
  Object.fromEntries(
    ROWS.map(([body, name, category, price, cost, minLife, dateType, regulated]) => [
      gtin(body),
      {
        gtin: gtin(body),
        name,
        category,
        defaultDateType: dateType,
        minShelfLifeDays: minLife,
        basePrice: scaled(price, currency),
        unitCost: scaled(cost, currency),
        freezable: category === "bakery" || category === "meat" || category === "produce",
        regulated: regulated ?? false,
      } satisfies Product,
    ]),
  );

export const demoGtin = (index: number): string => gtin(ROWS[index]?.[0] ?? "");

// [row index, days until expiry, lot, shelf, backroom, rescue]
const BATCHES: Array<[number, number, string, number, number, number]> = [
  [0, 1, "M2611A", 6, 0, 0],
  [0, 5, "M2615C", 8, 24, 0],
  [1, 2, "Y4402", 5, 6, 0],
  [2, 11, "C9921", 7, 12, 0],
  [3, 1, "CH118", 4, 0, 0],
  [4, 2, "SA77", 3, 4, 0],
  [5, 2, "LG204", 4, 0, 0],
  [6, 0, "SD-0912", 6, 0, 0],
  [7, 1, "CR-0913", 8, 0, 0],
  [8, 2, "BN551", 10, 0, 0],
  [9, 3, "SP88", 6, 6, 0],
  [10, 2, "ST31", 5, 0, 0],
  [11, 240, "TT551", 30, 40, 0],
  [12, 9, "WP002", 12, 0, 0],
  [13, 150, "IF1109", 4, 6, 0],
  [14, 300, "GP0071", 10, 20, 0],
];

export function createDemoState(now: Date, store: StoreConfig = DEMO_STORE): StoreState {
  const today = todayIn(store.timezone, now);
  const half = (row: number) => Math.round(scaled(ROWS[row]?.[3] ?? 0, store.currency) / 2);
  const cost = (row: number) => scaled(ROWS[row]?.[4] ?? 0, store.currency);
  const line = (
    row: number,
    batchId: string,
    qty: number,
    unitPrice: number,
    markdownId: string,
  ): SaleLine => ({
    gtin: demoGtin(row),
    name: ROWS[row]?.[1] ?? "",
    batchId,
    qty,
    unitPrice,
    markdownId,
    location: "rescue",
  });
  const history = (id: string, daysAgo: number, lines: SaleLine[]): Sale => ({
    id,
    at: `${addDays(today, -daysAgo)}T11:00:00.000Z`,
    total: lines.reduce((n, l) => n + l.unitPrice * l.qty, 0),
    lines,
  });
  const batches: Record<string, Batch> = {};
  const stock: StockLine[] = [];
  BATCHES.forEach(([row, days, lot, shelf, back, rescue], i) => {
    const id = `B${(i + 1).toString(36).toUpperCase().padStart(4, "0")}`;
    const g = demoGtin(row);
    batches[id] = {
      id,
      gtin: g,
      lot,
      sscc: null,
      sourceRef: `GRN-${1000 + i}`,
      expiryDate: addDays(today, days),
      dateType: ROWS[row]?.[6] ?? "use_by",
      receivedAt: addDays(today, -2),
      receivedQty: shelf + back + rescue,
      status: "active",
      estimated: false,
      shortDated: false,
    };
    for (const [location, qty] of [
      ["shelf", shelf],
      ["backroom", back],
      ["rescue", rescue],
    ] as const) {
      if (qty > 0) stock.push({ batchId: id, location, qty });
    }
  });
  const state: StoreState = {
    store,
    products: demoProducts(store.currency),
    batches,
    stock,
    markdowns: [
      {
        id: "MH01",
        batchId: "B0001",
        pct: 50,
        price: half(0),
        status: "ended",
        stickerCode: "RSH01",
        approvedBy: "Ravi",
      },
      {
        id: "MH02",
        batchId: "B0007",
        pct: 50,
        price: half(6),
        status: "ended",
        stickerCode: "RSH02",
        approvedBy: "Ravi",
      },
    ],
    rules: {},
    sales: [
      history("S-H1", 1, [line(0, "B0001", 4, half(0), "MH01")]),
      history("S-H2", 2, [
        line(6, "B0008", 5, half(6), "MH02"),
        line(0, "B0001", 3, half(0), "MH01"),
      ]),
      history("S-H3", 4, [line(6, "B0008", 6, half(6), "MH02")]),
    ],
    waste: [
      {
        id: "W0001",
        batchId: "B0001",
        qty: 3,
        reason: "expired",
        valueAtCost: cost(0) * 3,
        at: addDays(today, -3),
      },
    ],
    audit: [],
    seq: 100,
  };
  return refreshSuggestions(cloneState(state), now);
}

/** A new store: the product catalogue and nothing else. Stock arrives through Receiving. */
export function createStarterState(store: StoreConfig = DEMO_STORE): StoreState {
  return {
    store,
    products: demoProducts(store.currency),
    batches: {},
    stock: [],
    markdowns: [],
    rules: {},
    sales: [],
    waste: [],
    audit: [],
    seq: 0,
  };
}
