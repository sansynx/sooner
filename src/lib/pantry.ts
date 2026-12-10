import { diffDays } from "./dates";
import type { CategoryId, DateType, Region } from "./types";

export type ItemState = "active" | "used" | "frozen" | "binned";

export type PantryItem = {
  id: string;
  txn: string;
  name: string;
  qty: number;
  expiry: string;
  dateType: DateType;
  category: CategoryId;
  state: ItemState;
  /** New use-within date once the item is frozen. */
  frozenUntil?: string;
  storeName: string;
  region: Region;
};

export type Group = "past" | "first" | "soon" | "fine";

export const GROUP_LABEL: Record<Group, string> = {
  past: "Past its date",
  first: "Use today",
  soon: "Use soon",
  fine: "Fine",
};

export const GROUP_ORDER: Group[] = ["past", "first", "soon", "fine"];

export const effectiveDate = (item: PantryItem): string =>
  item.state === "frozen" && item.frozenUntil ? item.frozenUntil : item.expiry;

export const isOpen = (item: PantryItem): boolean =>
  item.state === "active" || item.state === "frozen";

function groupOf(daysLeft: number): Group {
  if (daysLeft < 0) return "past";
  if (daysLeft <= 1) return "first";
  if (daysLeft <= 3) return "soon";
  return "fine";
}

export function groupPantry(items: PantryItem[], today: string): Record<Group, PantryItem[]> {
  const out: Record<Group, PantryItem[]> = { past: [], first: [], soon: [], fine: [] };
  for (const item of items.filter(isOpen))
    out[groupOf(diffDays(today, effectiveDate(item)))].push(item);
  for (const list of Object.values(out))
    list.sort((a, b) => effectiveDate(a).localeCompare(effectiveDate(b)));
  return out;
}

/** The sentence read aloud and shown when the app opens. */
export function digest(items: PantryItem[], today: string): string {
  const g = groupPantry(items, today);
  const names = (list: PantryItem[]) => list.map((i) => i.name).join(", ");
  const today0 = g.first.filter((i) => diffDays(today, effectiveDate(i)) === 0);
  const tomorrow = g.first.filter((i) => diffDays(today, effectiveDate(i)) === 1);
  const parts: string[] = [];
  if (g.past.length) parts.push(`Past its date: ${names(g.past)}.`);
  if (today0.length) parts.push(`Use today: ${names(today0)}.`);
  if (tomorrow.length) parts.push(`Use tomorrow: ${names(tomorrow)}.`);
  if (g.soon.length) parts.push(`Use soon: ${names(g.soon)}.`);
  return parts.length ? parts.join(" ") : "Nothing needs using up right now.";
}

export const DATE_TYPE_HELP: Record<DateType, string> = {
  use_by:
    "A use by date is about safety. Do not eat the food after this date, even if it looks and smells fine.",
  best_before:
    "A best before date is about quality. After it the food is usually still safe to eat but may not be at its best. Use your judgement.",
  sell_by:
    "A sell by date is for the shop, not for you. The food is normally fine for a little while after it.",
};
