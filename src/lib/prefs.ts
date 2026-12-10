import "./zod-config";
import { z } from "zod";

export const PREFS_KEY = "sooner:prefs";

export const TEXT_SIZES = [1, 1.25, 1.5, 2] as const;
const LINE_SPACINGS = { normal: 1.4, relaxed: 1.6, loose: 1.85 } as const;

const prefsSchema = z.object({
  textScale: z.union([z.literal(1), z.literal(1.25), z.literal(1.5), z.literal(2)]).default(1),
  bold: z.boolean().default(false),
  spacing: z.enum(["normal", "relaxed", "loose"]).default("normal"),
  highContrast: z.boolean().default(false),
  reduceMotion: z.boolean().default(false),
  reduceTransparency: z.boolean().default(false),
  density: z.enum(["comfortable", "compact"]).default("comfortable"),
  /** How many days ahead calendar reminders fire. */
  remindDays: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(7)]).default(1),
});

export type Prefs = z.infer<typeof prefsSchema>;

export const DEFAULT_PREFS: Prefs = prefsSchema.parse({});

export function parsePrefs(raw: string | null | undefined): Prefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const parsed = prefsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export type RootAttrs = {
  vars: Record<string, string>;
  data: Record<string, string>;
};

export function prefsToAttrs(prefs: Prefs): RootAttrs {
  return {
    vars: {
      "--text-scale": String(prefs.textScale),
      "--text-weight": prefs.bold ? "700" : "400",
      "--line-height": String(LINE_SPACINGS[prefs.spacing]),
    },
    data: {
      "data-contrast": prefs.highContrast ? "high" : "standard",
      "data-motion": prefs.reduceMotion ? "reduce" : "full",
      "data-transparency": prefs.reduceTransparency ? "reduced" : "auto",
      "data-density": prefs.density,
    },
  };
}

export function applyPrefs(root: HTMLElement, prefs: Prefs): void {
  const { vars, data } = prefsToAttrs(prefs);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  for (const [k, v] of Object.entries(data)) root.setAttribute(k, v);
}
