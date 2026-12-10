import type { Region } from "./dates";
import type { Currency } from "./money";

export type { Region };
export type DateType = "use_by" | "best_before" | "sell_by";
export type Location = "backroom" | "shelf" | "rescue";
type BatchStatus = "active" | "quarantine" | "recalled" | "closed";
export type CategoryId = "dairy" | "bakery" | "produce" | "meat" | "deli" | "ambient" | "frozen";

/** Prices are integer minor units (pence or cents). */
export type Product = {
  gtin: string;
  name: string;
  category: CategoryId;
  defaultDateType: DateType;
  minShelfLifeDays: number;
  basePrice: number;
  unitCost: number | null;
  freezable: boolean;
  regulated: boolean;
};

export type Batch = {
  id: string;
  gtin: string;
  lot: string | null;
  sscc: string | null;
  sourceRef: string;
  expiryDate: string;
  dateType: DateType;
  receivedAt: string;
  receivedQty: number;
  status: BatchStatus;
  estimated: boolean;
  shortDated: boolean;
};

export type StockLine = { batchId: string; location: Location; qty: number };

export type StoreConfig = {
  id: string;
  name: string;
  code: string;
  region: Region;
  timezone: string;
  currency: Currency;
  saleCutoff: string;
};
