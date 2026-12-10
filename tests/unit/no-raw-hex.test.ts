import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// Colours live in tokens.css. Icons, metadata and generated images need literal values because they render outside
// the CSS cascade; QR codes and print rules are plain black on white by design.
const ALLOWED = new Set([
  "styles/tokens.css",
  "styles/globals.css",
  "app/icon.svg",
  "app/icon-art.tsx",
  "app/apple-icon.tsx",
  "app/opengraph-image.tsx",
  "app/manifest.ts",
  "app/layout.tsx",
  "app/store/(console)/rescue/page.tsx",
  "components/qr.tsx",
]);
const root = join(import.meta.dirname, "../../src");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

test("no raw hex colours outside the token and icon files", () => {
  const offenders: string[] = [];
  for (const file of walk(root)) {
    const rel = file.slice(root.length + 1);
    if (ALLOWED.has(rel) || !/\.(tsx?|css|svg)$/.test(rel)) continue;
    const text = readFileSync(file, "utf8");
    if (/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])/.test(text)) offenders.push(rel);
  }
  expect(offenders).toEqual([]);
});

test("no leftovers from earlier designs", () => {
  const banned = /claret|data-theme|#7B2432|\bbone\b/i;
  const offenders = walk(root)
    .filter((f) => /\.(tsx?|css)$/.test(f))
    .filter((f) => banned.test(readFileSync(f, "utf8")))
    .map((f) => f.slice(root.length + 1));
  expect(offenders).toEqual([]);
});
