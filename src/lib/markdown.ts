import { CATEGORIES, type LadderStep } from "./categories";
import { applyPercentOff } from "./money";
import type { CategoryId, Product } from "./types";

export type MarkdownRule = {
  ladder: LadderStep[];
  /** Price never drops below this share of the base price. */
  floorPct: number;
  /** Largest discount allowed. */
  maxPct: number;
};

export const defaultRule = (category: CategoryId): MarkdownRule => ({
  ladder: CATEGORIES[category].ladder,
  floorPct: 40,
  maxPct: 60,
});

export type Suggestion = { pct: number; price: number };

/** Best discount for the days left, held to the max discount and a hard price floor. */
export function suggestMarkdown(
  product: Pick<Product, "basePrice" | "unitCost">,
  daysLeft: number,
  rule: MarkdownRule,
): Suggestion | null {
  if (daysLeft < 0) return null;
  const wanted = Math.max(
    0,
    ...rule.ladder.filter((s) => daysLeft <= s.daysLeft).map((s) => s.pct),
  );
  if (wanted === 0) return null;
  const pct = Math.min(wanted, rule.maxPct);
  const floor = Math.max(
    Math.round((product.basePrice * rule.floorPct) / 100),
    product.unitCost ?? 0,
  );
  const price = Math.max(applyPercentOff(product.basePrice, pct), floor);
  if (price >= product.basePrice) return null;
  return { pct: Math.round(((product.basePrice - price) / product.basePrice) * 100), price };
}
