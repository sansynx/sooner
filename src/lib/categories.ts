import type { CategoryId } from "./types";

export type LadderStep = { daysLeft: number; pct: number };

export type CategoryPolicy = {
  label: string;
  /** Perishables with no printed date are blocked at receiving. */
  requiresDate: boolean;
  /** Fresh items with no printed date get an estimate from the received date. */
  estimateDays: number | null;
  /** Default days to use after freezing. */
  freezeDays: number | null;
  ladder: LadderStep[];
  /** Editable estimate: kg CO2e avoided per unit kept out of the bin. */
  co2ePerUnit: number;
  /** Code used in the basket QR. */
  code: number;
};

export const CATEGORIES: Record<CategoryId, CategoryPolicy> = {
  dairy: {
    label: "Dairy",
    requiresDate: true,
    estimateDays: null,
    freezeDays: null,
    ladder: [
      { daysLeft: 2, pct: 25 },
      { daysLeft: 1, pct: 50 },
    ],
    co2ePerUnit: 1.9,
    code: 1,
  },
  bakery: {
    label: "Bakery",
    requiresDate: false,
    estimateDays: 2,
    freezeDays: 90,
    ladder: [{ daysLeft: 0, pct: 50 }],
    co2ePerUnit: 0.9,
    code: 2,
  },
  produce: {
    label: "Fruit and veg",
    requiresDate: false,
    estimateDays: 5,
    freezeDays: 90,
    ladder: [{ daysLeft: 2, pct: 30 }],
    co2ePerUnit: 0.6,
    code: 3,
  },
  meat: {
    label: "Meat and fish",
    requiresDate: true,
    estimateDays: null,
    freezeDays: 90,
    ladder: [
      { daysLeft: 2, pct: 25 },
      { daysLeft: 1, pct: 50 },
    ],
    co2ePerUnit: 6.5,
    code: 4,
  },
  deli: {
    label: "Deli and ready meals",
    requiresDate: true,
    estimateDays: null,
    freezeDays: null,
    ladder: [
      { daysLeft: 2, pct: 25 },
      { daysLeft: 1, pct: 50 },
    ],
    co2ePerUnit: 2.4,
    code: 5,
  },
  ambient: {
    label: "Cupboard",
    requiresDate: false,
    estimateDays: null,
    freezeDays: null,
    ladder: [
      { daysLeft: 14, pct: 15 },
      { daysLeft: 7, pct: 30 },
    ],
    co2ePerUnit: 0.8,
    code: 6,
  },
  frozen: {
    label: "Frozen",
    requiresDate: false,
    estimateDays: null,
    freezeDays: null,
    ladder: [],
    co2ePerUnit: 1.2,
    code: 7,
  },
};

export const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];

export const categoryByCode = (code: number): CategoryId | undefined =>
  CATEGORY_IDS.find((id) => CATEGORIES[id].code === code);

/** Shelf-stable and frozen goods are not tracked in the shopper basket. */
export function isTrackedForShopper(category: CategoryId): boolean {
  return category !== "ambient" && category !== "frozen";
}
