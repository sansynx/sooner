import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/categories";
import { defaultRule, suggestMarkdown } from "@/lib/markdown";

const milk = { basePrice: 200, unitCost: null };

describe("suggestMarkdown", () => {
  const rule = defaultRule("dairy");
  it("follows the ladder", () => {
    expect(suggestMarkdown(milk, 3, rule)).toBeNull();
    expect(suggestMarkdown(milk, 2, rule)).toEqual({ pct: 25, price: 150 });
    expect(suggestMarkdown(milk, 1, rule)).toEqual({ pct: 50, price: 100 });
    expect(suggestMarkdown(milk, 0, rule)).toEqual({ pct: 50, price: 100 });
  });
  it("never suggests for a date already past", () => {
    expect(suggestMarkdown(milk, -1, rule)).toBeNull();
  });
  it("holds the price floor and the max discount", () => {
    expect(suggestMarkdown(milk, 1, { ...rule, floorPct: 70 })).toEqual({ pct: 30, price: 140 });
    expect(suggestMarkdown(milk, 1, { ...rule, maxPct: 30 })).toEqual({ pct: 30, price: 140 });
  });
  it("never sells below unit cost", () => {
    expect(suggestMarkdown({ basePrice: 200, unitCost: 160 }, 1, rule)).toEqual({
      pct: 20,
      price: 160,
    });
    expect(suggestMarkdown({ basePrice: 200, unitCost: 220 }, 1, rule)).toBeNull();
  });
  it("matches the demo ladders", () => {
    expect(suggestMarkdown(milk, 0, defaultRule("bakery"))?.pct).toBe(50);
    expect(suggestMarkdown(milk, 2, defaultRule("produce"))?.pct).toBe(30);
    expect(suggestMarkdown(milk, 14, defaultRule("ambient"))?.pct).toBe(15);
    expect(suggestMarkdown(milk, 7, defaultRule("ambient"))?.pct).toBe(30);
    expect(CATEGORIES.frozen.ladder).toEqual([]);
  });
});
