import { loadDeals, storeCode } from "@/server/deals";

/** Public, read-only: today's rescue items for one store. Carries no shopper data in either direction. */
export async function GET(_req: Request, { params }: { params: Promise<{ store: string }> }) {
  const code = storeCode((await params).store);
  if (!code) return Response.json({ deals: [] }, { status: 400 });
  const data = await loadDeals(code).catch(() => null);
  // Unavailable is not an error the browser should log: answer 200 with an empty list and say why.
  if (!data)
    return Response.json(
      { deals: [], unavailable: true },
      { headers: { "cache-control": "no-store" } },
    );
  return Response.json(data, {
    headers: { "cache-control": "public, max-age=30, stale-while-revalidate=60" },
  });
}
