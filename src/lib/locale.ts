import type { Region } from "./dates";
import { type Currency, DEFAULT_CURRENCY } from "./money";

export type Detected = { region: Region; currency: Currency; timezone: string };

const FALLBACK: Detected = { region: "in", currency: DEFAULT_CURRENCY, timezone: "Asia/Kolkata" };

type Hit = Pick<Detected, "region" | "currency">;

/** Time zone decides. Anything not clearly elsewhere stays on rupees, including UTC and unknown zones. */
function fromTimezone(tz: string): Hit | null {
  if (/^Asia\/(Kolkata|Calcutta)$/.test(tz)) return { region: "in", currency: "INR" };
  if (tz === "Europe/London") return { region: "uk", currency: "GBP" };
  if (tz === "Europe/Dublin" || /^Europe\//.test(tz)) return { region: "uk", currency: "EUR" };
  if (/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina)$/.test(tz))
    return { region: "us", currency: "CAD" };
  if (/^America\//.test(tz) || /^US\//.test(tz) || tz.startsWith("Pacific/Honolulu"))
    return { region: "us", currency: "USD" };
  if (/^Australia\//.test(tz)) return { region: "uk", currency: "AUD" };
  if (tz === "Asia/Dubai") return { region: "uk", currency: "AED" };
  if (tz === "Asia/Singapore") return { region: "uk", currency: "SGD" };
  return null;
}

/**
 * Picks region, currency and time zone from the device. India is the default: the time zone is the signal
 * (browser language is not, because many phones in India use en-US), and anything unrecognised stays on rupees.
 */
export function detectLocale(): Detected {
  if (typeof Intl === "undefined") return FALLBACK;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!timezone || timezone === "UTC" || timezone === "Etc/UTC") return FALLBACK;
  const hit = fromTimezone(timezone);
  return hit ? { ...hit, timezone } : { ...FALLBACK, timezone };
}
