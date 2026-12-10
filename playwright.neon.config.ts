import { existsSync, mkdirSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { writeQrVideo } from "./tests/neon/qr-video";

// Persona suites (Ravi at the console, Margaret on her phone) against a production build wired to the
// Neon test branch. Start the app with `node scripts/start-test-app.mjs 3400`, then:
//   BASE_URL=http://localhost:3400 pnpm exec playwright test -c playwright.neon.config.ts
//   ALL_BROWSERS=1 adds Firefox and WebKit (iPhone profile).
const executablePath = process.env.CHROMIUM_PATH;
const CAMERA = `${process.cwd()}/.local/artifacts/qr-camera.y4m`;
mkdirSync(".local/artifacts", { recursive: true });
// Chromium's fake camera needs the file to exist when the browser starts; tests overwrite it before scanning.
if (!existsSync(CAMERA)) writeQrVideo("https://example.invalid/b#placeholder", CAMERA);

const extra = process.env.ALL_BROWSERS
  ? [
      { name: "firefox", use: { ...devices["Desktop Firefox"] } },
      { name: "webkit-iphone", use: { ...devices["iPhone 14"] } },
    ]
  : [];

export default defineConfig({
  testDir: "tests/neon",
  timeout: 180_000,
  workers: 1,
  outputDir: ".local/test-results-neon",
  reporter: "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3400",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          executablePath,
          args: [
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            `--use-file-for-fake-video-capture=${CAMERA}`,
          ],
        },
      },
    },
    ...extra,
  ],
});
