import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");

type RGBA = [number, number, number, number];

function parse(v: string): RGBA {
  const hex = v.match(/^#([0-9a-f]{6})$/i);
  if (hex?.[1]) {
    const h = hex[1];
    return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)).concat(1) as RGBA;
  }
  const m = v.match(/^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)(?:\s*\/\s*([\d.]+))?\s*\)$/);
  if (!m) throw new Error(`Cannot parse ${v}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? Number(m[4]) : 1];
}

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`Missing ${selector}`);
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*((?:#[0-9a-fA-F]{6})|(?:rgb\([^)]*\)))\s*;/g)].map((m) => [
      m[1] as string,
      m[2] as string,
    ]),
  );
}

const base = block(":root");
const sets: Record<string, Record<string, string>> = {
  obsidian: base,
  "obsidian-high": { ...base, ...block('[data-contrast="high"]') },
};

const lum = ([r, g, b]: RGBA) => {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
};
const ratio = (a: RGBA, b: RGBA) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};
const over = (top: RGBA, under: RGBA): RGBA => {
  const a = top[3];
  return [0, 1, 2].map((i) => (top[i] ?? 0) * a + (under[i] ?? 0) * (1 - a)).concat(1) as RGBA;
};

let failed = false;
for (const [name, t] of Object.entries(sets)) {
  const get = (k: string): RGBA => {
    const v = t[k];
    if (!v) throw new Error(`Missing token ${k}`);
    return parse(v);
  };
  const s1 = get("s1");
  const tinted = (k: string) => over(get(k), s1);
  // Glass sits over page content or the ambient lights: use the lightest and darkest plausible backdrops.
  const backdrops: Array<[string, RGBA]> = [
    ["bg", get("bg")],
    ["s3", get("s3")],
  ];
  const glass = get("glass");

  // [foreground, background, minimum ratio, label]
  const pairs: Array<[string, RGBA, RGBA, number]> = [];
  const add = (label: string, fg: RGBA, bg: RGBA, min: number) => pairs.push([label, fg, bg, min]);
  for (const bgName of ["bg", "s1", "s2", "s3"]) {
    add(`ink on ${bgName}`, get("ink"), get(bgName), 7);
    add(`ink-2 on ${bgName}`, get("ink-2"), get(bgName), 4.5);
  }
  add("ink-3 on s1", get("ink-3"), s1, 3);
  add("gold on bg", get("gold"), get("bg"), 4.5);
  add("gold on s1", get("gold"), s1, 4.5);
  add("gold on s2", get("gold"), get("s2"), 4.5);
  add("on-gold on gold", get("on-gold"), get("gold"), 7);
  add("on-gold on gold-press", get("on-gold"), get("gold-press"), 4.5);
  add("rose on rose-tint", get("rose"), tinted("rose-tint"), 4.5);
  add("soon on soon-tint", get("soon"), tinted("soon-tint"), 4.5);
  add("silver on silver-tint", get("silver"), tinted("silver-tint"), 4.5);
  add("gold on gold-tint", get("gold"), tinted("gold-tint"), 4.5);
  add("control border on s1", over(get("line-strong"), s1), s1, 1.3);
  for (const [bn, b] of backdrops) {
    const surface = over(glass, b);
    add(`ink on glass over ${bn}`, get("ink"), surface, 7);
    add(`ink-2 on glass over ${bn}`, get("ink-2"), surface, 4.5);
    add(`gold on glass over ${bn}`, get("gold"), surface, 4.5);
  }

  for (const [label, fg, bg, min] of pairs) {
    const r = ratio(fg, bg);
    const ok = r >= min;
    if (!ok) failed = true;
    console.log(
      `${ok ? "pass" : "FAIL"} ${name.padEnd(14)} ${r.toFixed(2).padStart(6)} (min ${min}) ${label}`,
    );
  }
}
if (failed) {
  console.error("\nContrast check failed.");
  process.exit(1);
}
console.log("\nAll contrast pairs pass.");
