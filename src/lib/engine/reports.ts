import { CATEGORIES } from "../categories";
import { addDays, diffDays, todayIn } from "../dates";
import type { StoreState } from "./state";

export type Summary = {
  expiringSoon: number;
  rescueUnits: number;
  rescueValue: number;
  wasteAvoidedValue: number;
  shortDated: number;
  writtenOffValue: number;
  donatedUnits: number;
  co2eKg: number;
  byDay: Array<{ date: string; units: number }>;
  /** Stock value at cost by expiry day for the next 14 days. */
  valueByDay: number[];
  /** Value at cost expiring in the next 7 days, and in the 7 days after that. */
  atRisk: number;
  atRiskNext: number;
  /** Last 7 days, oldest first. */
  rescueUnitsByDay: number[];
  avoidedByDay: number[];
  byCategory: Array<{ category: string; rescued: number; wasted: number }>;
};

/** Everything a store sees on Today and Reports, computed from state so it can never drift. */
export function summarise(state: StoreState, now: Date): Summary {
  const today = todayIn(state.store.timezone, now);
  const weekAgo = addDays(today, -7);
  const unitsByBatch = new Map<string, number>();
  for (const s of state.stock)
    unitsByBatch.set(s.batchId, (unitsByBatch.get(s.batchId) ?? 0) + s.qty);

  const costOf = (gtin: string) => {
    const p = state.products[gtin];
    return p ? (p.unitCost ?? Math.round(p.basePrice * 0.6)) : 0;
  };
  const valueByDay = Array.from({ length: 14 }, () => 0);
  let expiringSoon = 0;
  const byDay = Array.from({ length: 14 }, (_, i) => ({ date: addDays(today, i), units: 0 }));
  for (const b of Object.values(state.batches)) {
    const units = unitsByBatch.get(b.id) ?? 0;
    if (b.status !== "active" || units === 0) continue;
    const d = diffDays(today, b.expiryDate);
    if (d >= 0 && d <= 3) expiringSoon += units;
    const slot = byDay[d];
    if (d >= 0 && slot) {
      slot.units += units;
      valueByDay[d] = (valueByDay[d] ?? 0) + units * costOf(b.gtin);
    }
  }

  const rescueUnitsByDay = Array.from({ length: 7 }, () => 0);
  const avoidedByDay = Array.from({ length: 7 }, () => 0);
  let rescueUnits = 0;
  let rescueValue = 0;
  let wasteAvoidedValue = 0;
  let co2eKg = 0;
  const cat = new Map<string, { rescued: number; wasted: number }>();
  const bump = (id: string, key: "rescued" | "wasted", n: number) => {
    const row = cat.get(id) ?? { rescued: 0, wasted: 0 };
    row[key] += n;
    cat.set(id, row);
  };
  for (const sale of state.sales) {
    if (sale.at.slice(0, 10) < weekAgo) continue;
    for (const l of sale.lines) {
      if (!l.markdownId) continue;
      const product = state.products[l.gtin];
      if (!product) continue;
      const slot = 6 - diffDays(sale.at.slice(0, 10), today);
      if (slot >= 0 && slot < 7) {
        rescueUnitsByDay[slot] = (rescueUnitsByDay[slot] ?? 0) + l.qty;
        avoidedByDay[slot] = (avoidedByDay[slot] ?? 0) + costOf(l.gtin) * l.qty;
      }
      rescueUnits += l.qty;
      rescueValue += l.unitPrice * l.qty;
      wasteAvoidedValue += (product.unitCost ?? Math.round(product.basePrice * 0.6)) * l.qty;
      co2eKg += CATEGORIES[product.category].co2ePerUnit * l.qty;
      bump(CATEGORIES[product.category].label, "rescued", l.qty);
    }
  }
  let writtenOffValue = 0;
  let donatedUnits = 0;
  for (const w of state.waste) {
    if (w.at < weekAgo) continue;
    const batch = state.batches[w.batchId];
    const product = batch && state.products[batch.gtin];
    if (w.reason === "donated") donatedUnits += w.qty;
    else writtenOffValue += w.valueAtCost;
    if (product) bump(CATEGORIES[product.category].label, "wasted", w.qty);
  }
  return {
    expiringSoon,
    rescueUnits,
    rescueValue,
    wasteAvoidedValue,
    shortDated: Object.values(state.batches).filter((b) => b.shortDated && b.status === "active")
      .length,
    writtenOffValue,
    donatedUnits,
    co2eKg: Math.round(co2eKg * 10) / 10,
    byDay,
    valueByDay,
    atRisk: valueByDay.slice(0, 7).reduce((a, b) => a + b, 0),
    atRiskNext: valueByDay.slice(7).reduce((a, b) => a + b, 0),
    rescueUnitsByDay,
    avoidedByDay,
    byCategory: [...cat.entries()].map(([category, v]) => ({ category, ...v })),
  };
}
