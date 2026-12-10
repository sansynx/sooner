import type { Metadata } from "next";
import { Deals, type DealsData } from "@/components/shopper/deals";
import { loadDeals, storeCode } from "@/server/deals";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ store: string }>;
}): Promise<Metadata> {
  const { store } = await params;
  return {
    title: "Today's rescue deals",
    description:
      "Near-expiry food on sale today at reduced prices, with expiry dates. No account needed.",
    alternates: { canonical: `/deals/${encodeURIComponent(store)}` },
  };
}

export default async function DealsPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  const code = storeCode(store);
  const initial: DealsData | null = code ? await loadDeals(code).catch(() => null) : null;
  return <Deals store={store} initial={initial} />;
}
