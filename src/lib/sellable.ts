import { diffDays, todayIn } from "./dates";
import type { Batch, DateType, Product, Region, StoreConfig } from "./types";

export type Verdict =
  | { kind: "sell" }
  | { kind: "block"; reason: string }
  | { kind: "override"; reason: string }
  | { kind: "discretion"; reason: string };

const DATE_LABELS: Record<Region, Record<DateType, string>> = {
  in: { use_by: "Use by", best_before: "Best before", sell_by: "Sell by" },
  uk: { use_by: "Use by", best_before: "Best before", sell_by: "Sell by" },
  us: { use_by: "Use by", best_before: "Best by", sell_by: "Sell by" },
};

export const dateTypeLabel = (type: DateType, region: Region): string => DATE_LABELS[region][type];

export const dateTypesFor = (region: Region): DateType[] =>
  region !== "us" ? ["use_by", "best_before"] : ["sell_by", "best_before", "use_by"];

/** Regulated products (for example infant formula) always follow use-by rules. */
function effectiveDateType(
  batch: Pick<Batch, "dateType">,
  product: Pick<Product, "regulated">,
): DateType {
  return product.regulated ? "use_by" : batch.dateType;
}

function localMinutes(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

function isPastDate(
  expiryDate: string,
  store: Pick<StoreConfig, "timezone" | "saleCutoff">,
  now: Date,
): boolean {
  const days = diffDays(expiryDate, todayIn(store.timezone, now));
  if (days > 0) return true;
  if (days < 0) return false;
  const [h = 0, m = 0] = store.saleCutoff.split(":").map(Number);
  return localMinutes(now, store.timezone) >= h * 60 + m;
}

export function sellability(
  batch: Pick<Batch, "expiryDate" | "dateType" | "status">,
  product: Pick<Product, "regulated">,
  store: Pick<StoreConfig, "timezone" | "saleCutoff" | "region">,
  now: Date,
): Verdict {
  if (batch.status === "quarantine")
    return { kind: "block", reason: "This delivery is in quarantine." };
  if (batch.status === "recalled")
    return { kind: "block", reason: "This batch has been recalled." };
  if (batch.status === "closed") return { kind: "block", reason: "This batch is closed." };
  if (!isPastDate(batch.expiryDate, store, now)) return { kind: "sell" };
  const type = effectiveDateType(batch, product);
  const label = dateTypeLabel(type, store.region);
  switch (type) {
    case "use_by":
      return {
        kind: "block",
        reason: `Past its ${label.toLowerCase()} date. Remove it from sale.`,
      };
    case "best_before":
      return {
        kind: "override",
        reason: `Past its ${label.toLowerCase()} date. A manager must approve this sale.`,
      };
    case "sell_by":
      return {
        kind: "discretion",
        reason: `Past its ${label.toLowerCase()} date. Manager discretion applies.`,
      };
  }
}
