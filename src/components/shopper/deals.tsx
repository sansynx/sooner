"use client";

import { Tag } from "lucide-react";
import { useEffect, useState } from "react";
import { LargeTitle } from "@/components/ui/bars";
import { Empty } from "@/components/ui/empty";
import { InsetList, ListRow } from "@/components/ui/list";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { formatLong } from "@/lib/dates";
import { type Currency, formatMoney } from "@/lib/money";
import { dateTypeLabel } from "@/lib/sellable";
import type { DateType, Region } from "@/lib/types";
import { ShopperShell } from "./shell";

type Deal = { name: string; price: string; was: string; expiry: string; label: string };
type Raw = {
  name: string;
  price: number;
  was: number;
  expiry: string;
  dateType: DateType;
  currency: string;
  region: Region;
};
export type DealsData = { store: string | null; deals: Raw[] };

const show = (d: Raw): Deal => ({
  name: d.name,
  price: formatMoney(d.price, d.currency as Currency),
  was: formatMoney(d.was, d.currency as Currency),
  expiry: formatLong(d.expiry),
  label: dateTypeLabel(d.dateType, d.region),
});

/**
 * Today's rescue items for one store. The server sends the list in the first HTML; if the database
 * was unreachable there, the browser asks the public deals endpoint, which carries only the store code.
 */
export function Deals({ store, initial }: { store: string; initial: DealsData | null }) {
  const [deals, setDeals] = useState<Deal[] | null>(initial ? initial.deals.map(show) : null);
  const [name, setName] = useState(initial?.store ?? "");

  useEffect(() => {
    if (initial) return;
    void (async () => {
      try {
        const res = await fetch(`/api/deals/${encodeURIComponent(store)}`);
        const json = (await res.json()) as { store?: string | null; deals: Raw[] };
        setName(json.store ?? "");
        setDeals(json.deals.map(show));
      } catch {
        setDeals([]);
      }
    })();
  }, [store, initial]);

  return (
    <ShopperShell>
      <LargeTitle title="Deals" subtitle={name || "Today's rescue items"} />
      {deals === null ? (
        <div className="mt-4">
          <RowsSkeleton rows={4} />
        </div>
      ) : deals.length === 0 ? (
        <Empty
          icon={Tag}
          message="No rescue items are on sale right now. Check again later today."
        />
      ) : (
        <InsetList className="mt-4">
          {deals.map((d) => (
            <ListRow
              key={d.name}
              icon={Tag}
              title={d.name}
              subtitle={`${d.label} ${d.expiry}`}
              trailing={
                <span className="text-right">
                  <span className="num block text-[1.125rem]">{d.price}</span>
                  <span className="text-[0.875rem] text-ink-2 line-through">{d.was}</span>
                </span>
              }
            />
          ))}
        </InsetList>
      )}
    </ShopperShell>
  );
}
