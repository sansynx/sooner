import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, type Prefs, parsePrefs, prefsToAttrs } from "@/lib/prefs";
import { PREFS_SCRIPT } from "@/lib/prefs-script";

function runScript(stored: unknown) {
  const style: Record<string, string> = {};
  const attrs: Record<string, string> = {};
  const root = {
    style: {
      setProperty: (k: string, v: string) => {
        style[k] = v;
      },
    },
    setAttribute: (k: string, v: string) => {
      attrs[k] = v;
    },
  };
  runInNewContext(PREFS_SCRIPT, {
    localStorage: { getItem: () => (stored === null ? null : JSON.stringify(stored)) },
    document: { documentElement: root },
    JSON,
    String,
  });
  return { vars: style, data: attrs };
}

describe("prefs", () => {
  it("falls back to defaults on bad input", () => {
    expect(parsePrefs("not json")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"textScale":3}')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
  });

  it("pre-paint script matches prefsToAttrs", () => {
    const cases: Prefs[] = [
      DEFAULT_PREFS,
      { ...DEFAULT_PREFS, textScale: 2, bold: true, spacing: "loose" },
      {
        ...DEFAULT_PREFS,
        highContrast: true,
        reduceMotion: true,
        reduceTransparency: true,
        density: "compact",
      },
    ];
    for (const prefs of cases) {
      expect(runScript(prefs)).toEqual(prefsToAttrs(prefs));
    }
  });
});
