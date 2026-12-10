import { parseGs1Date } from "./dates";

export const GS = "\u001d";

export type Gs1Element = {
  sscc?: string;
  gtin?: string;
  lot?: string;
  productionDate?: string;
  bestBefore?: string;
  expiry?: string;
  count?: number;
};

export type Gs1Result =
  | { ok: true; value: Gs1Element }
  | { ok: false; code: Gs1ErrorCode; message: string };

type Gs1ErrorCode =
  | "empty"
  | "unknown_ai"
  | "truncated"
  | "bad_check_digit"
  | "bad_date"
  | "missing_separator";

const FIXED: Record<string, number> = { "00": 18, "01": 14, "11": 6, "15": 6, "17": 6 };
const VARIABLE_MAX: Record<string, number> = { "10": 20, "37": 8 };

export function gtinCheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const digit = Number(body[body.length - 1 - i]);
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidGtin(value: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(value)) return false;
  return gtinCheckDigit(value.slice(0, -1)) === Number(value.at(-1));
}

/** Pads GTIN-8/12/13 to GTIN-14 so one product has one key. Null when invalid. */
export function normaliseGtin(value: string): string | null {
  const digits = value.trim();
  if (!isValidGtin(digits)) return null;
  return digits.padStart(14, "0");
}

function stripSymbologyId(text: string): string {
  return text.replace(/^\][A-Za-z]\d/, "").replace(/^ñ/, "");
}

/** Converts "(01)...(17)..." human-readable form to the raw element string. */
function fromParentheses(text: string): string {
  const parts = [...text.matchAll(/\((\d{2,4})\)([^(]*)/g)];
  return parts
    .map(([, ai = "", data = ""], i) =>
      ai in VARIABLE_MAX && i < parts.length - 1 ? `${ai}${data}${GS}` : `${ai}${data}`,
    )
    .join("");
}

/**
 * Parses a GS1-128 or GS1 DataMatrix element string. Handles FNC1 prefixes and ASCII 29
 * separators, and the "(01)..." form used when pasting.
 */
export function parseGs1(input: string, today: string): Gs1Result {
  let rest = stripSymbologyId(input.trim());
  if (rest.startsWith("(")) rest = fromParentheses(rest);
  if (!rest) return { ok: false, code: "empty", message: "Nothing to read. Scan the label again." };

  const out: Gs1Element = {};
  while (rest.length > 0) {
    if (rest.startsWith(GS)) {
      rest = rest.slice(1);
      continue;
    }
    const ai = rest.slice(0, 2);
    const fixed = FIXED[ai];
    const variableMax = VARIABLE_MAX[ai];
    let data: string;
    if (fixed !== undefined) {
      data = rest.slice(2, 2 + fixed);
      if (data.length < fixed || !/^\d+$/.test(data)) return truncated(ai);
      rest = rest.slice(2 + fixed);
    } else if (variableMax !== undefined) {
      const end = rest.indexOf(GS);
      const body = end < 0 ? rest.slice(2) : rest.slice(2, end);
      if (body.length > variableMax) {
        return {
          ok: false,
          code: "missing_separator",
          message: `The label code is missing a separator after the ${ai === "10" ? "batch" : "count"}. Enter the details by hand.`,
        };
      }
      data = body;
      rest = end < 0 ? "" : rest.slice(end + 1);
    } else {
      return {
        ok: false,
        code: "unknown_ai",
        message: `This label has a field (${ai}) Sooner does not read. Enter the details by hand.`,
      };
    }
    const err = assign(out, ai, data, today);
    if (err) return err;
  }
  return { ok: true, value: out };
}

function truncated(ai: string): Gs1Result {
  return {
    ok: false,
    code: "truncated",
    message: `The label code looks cut short near field ${ai}. Scan it again.`,
  };
}

function assign(out: Gs1Element, ai: string, data: string, today: string): Gs1Result | null {
  switch (ai) {
    case "00":
      out.sscc = data;
      return null;
    case "01":
      if (!isValidGtin(data)) {
        return {
          ok: false,
          code: "bad_check_digit",
          message: "This product code is not valid. Scan the label again or type it in.",
        };
      }
      out.gtin = data;
      return null;
    case "10":
      out.lot = data;
      return null;
    case "37":
      out.count = Number(data);
      return null;
    case "11":
    case "15":
    case "17": {
      const iso = parseGs1Date(data, today);
      if (!iso) {
        return {
          ok: false,
          code: "bad_date",
          message: "The date on this label is not a real date. Enter it by hand.",
        };
      }
      if (ai === "11") out.productionDate = iso;
      else if (ai === "15") out.bestBefore = iso;
      else out.expiry = iso;
      return null;
    }
    default:
      return null;
  }
}
