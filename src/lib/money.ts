export const CURRENCIES = {
  INR: { label: "Indian rupee (₹)", locale: "en-IN" },
  GBP: { label: "Pound sterling (£)", locale: "en-GB" },
  USD: { label: "US dollar ($)", locale: "en-US" },
  EUR: { label: "Euro (€)", locale: "en-IE" },
  AED: { label: "UAE dirham (AED)", locale: "en-AE" },
  AUD: { label: "Australian dollar (A$)", locale: "en-AU" },
  CAD: { label: "Canadian dollar (C$)", locale: "en-CA" },
  SGD: { label: "Singapore dollar (S$)", locale: "en-SG" },
} as const;

export type Currency = keyof typeof CURRENCIES;
export const CURRENCY_IDS = Object.keys(CURRENCIES) as Currency[];
export const DEFAULT_CURRENCY: Currency = "INR";

const formatters = new Map<Currency, Intl.NumberFormat>();

/** Amounts are stored as whole minor units (paise, pence, cents) and shown with the currency's own grouping. */
export function formatMoney(minor: number, currency: Currency): string {
  let f = formatters.get(currency);
  if (!f) {
    f = new Intl.NumberFormat(CURRENCIES[currency].locale, { style: "currency", currency });
    formatters.set(currency, f);
  }
  return f.format(minor / 100);
}

export function applyPercentOff(base: number, pct: number): number {
  return Math.round((base * (100 - pct)) / 100);
}
