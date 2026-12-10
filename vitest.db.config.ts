import { defineConfig } from "vitest/config";

// Runs against the real Neon test branch. Needs .env.local (TEST_* names) and network access.
export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  test: {
    include: ["tests/db/**/*.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    env: {},
  },
});
