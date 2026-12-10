import { z } from "zod";
import { MAX_NAME_LENGTH, makeTxnCode, signBasketParts } from "@/lib/basket";
import { CATEGORY_IDS, isTrackedForShopper } from "@/lib/categories";
import { diffDays, isIsoDate } from "@/lib/dates";
import { DEMO_STORE } from "@/lib/engine/demo";
import { allow } from "@/server/rate-limit";
import { getSigner } from "@/server/signing";

const body = z.object({
  date: z.string().refine(isIsoDate),
  region: z.enum(["in", "uk", "us"]),
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        qty: z.number().int().min(1).max(99),
        expiry: z.string().refine(isIsoDate),
        dateType: z.enum(["use_by", "best_before", "sell_by"]),
        category: z.enum(CATEGORY_IDS as [string, ...string[]]),
        batch: z.string().max(12).optional(),
      }),
    )
    .max(200),
});

const MAX_BODY_BYTES = 64_000;

const reply = (message: string, status: number) => Response.json({ message }, { status });

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Demo-store receipts. Signs only baskets for the demo store, tracked categories and the next 90 days. */
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!allow(`sign:${ip}`, 30, 60_000))
    return reply("Too many receipts at once. Wait a minute and try again.", 429);

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES)
    return reply("That sale is too large to turn into a receipt code.", 413);
  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES)
    return reply("That sale is too large to turn into a receipt code.", 413);
  const parsed = body.safeParse(safeJson(raw));
  if (!parsed.success) return reply("That sale could not be turned into a receipt code.", 400);
  const signer = await getSigner();
  if (!signer) return reply("Receipt codes are not switched on for this site yet.", 503);

  const { date, region, items } = parsed.data;
  const tracked = items
    .filter((i) => isTrackedForShopper(i.category as never) && diffDays(date, i.expiry) <= 90)
    .map((i) => ({
      ...i,
      name: i.name.slice(0, MAX_NAME_LENGTH * 2),
      category: i.category as never,
    }));
  if (!tracked.length) return Response.json({ links: [] });

  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
  const links = await signBasketParts(
    { store: DEMO_STORE.code, txn: makeTxnCode(), date, region, items: tracked },
    signer.kid,
    signer.privateKey,
    `${origin}/b#`,
  );
  return Response.json({ links });
}
