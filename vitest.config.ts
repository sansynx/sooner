import { defineConfig } from "vitest/config";

// Critical logic: signing, GS1, dates, reminders, sellability and the whole store engine.
const critical = [
  "src/lib/basket.ts",
  "src/lib/gs1.ts",
  "src/lib/dates.ts",
  "src/lib/ics.ts",
  "src/lib/sellable.ts",
  "src/lib/pantry.ts",
  "src/lib/money.ts",
  "src/lib/engine/**",
];

export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: critical,
      reporter: ["text-summary", "json-summary"],
      reportsDirectory: ".local/coverage",
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 75 },
    },
  },
});
