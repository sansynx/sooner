import { defineConfig, devices } from "@playwright/test";

const launchOptions = { executablePath: process.env.CHROMIUM_PATH };
// Firefox and WebKit run in CI (ALL_BROWSERS=1); a local Chromium is enough day to day.
const extra = process.env.ALL_BROWSERS
  ? [
      { name: "firefox", use: { ...devices["Desktop Firefox"] } },
      { name: "webkit-iphone", use: { ...devices["iPhone 14"] } },
    ]
  : [];

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  outputDir: ".local/test-results",
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: process.env.BASE_URL ?? "http://localhost:3100", trace: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions } }, ...extra],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "pnpm exec next dev -p 3100",
        url: "http://localhost:3100",
        reuseExistingServer: true,
      },
});
