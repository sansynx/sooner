"use client";

import { Gift, PackageCheck, Tag, Trash2 } from "lucide-react";
import { BarChart } from "@/components/charts/bar-chart";
import { useStore } from "@/components/store/provider";
import { Card, Stat } from "@/components/ui/card";
import { addDays, formatShort, todayIn } from "@/lib/dates";
import { summarise } from "@/lib/engine/reports";
import { formatMoney } from "@/lib/money";

export default function Reports() {
  const { state } = useStore();
  const sum = summarise(state, new Date());
  const today = todayIn(state.store.timezone, new Date());
  const money = (n: number) => formatMoney(n, state.store.currency);
  return (
    <>
      <p className="mb-5 text-ink-2">Last 7 days. Savings are valued at cost.</p>
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={Tag}
          label="Sold at a discount"
          value={`${sum.rescueUnits} units`}
          note={`${money(sum.rescueValue)} taken`}
        />
        <Stat
          icon={PackageCheck}
          label="Waste avoided"
          value={money(sum.wasteAvoidedValue)}
          note="cost of stock rescued"
        />
        <Stat icon={Trash2} label="Written off" value={money(sum.writtenOffValue)} note="at cost" />
        <Stat icon={Gift} label="Donated" value={`${sum.donatedUnits} units`} note="last 7 days" />
      </div>
      <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <Card title="Rescued and wasted, by category">
          {sum.byCategory.length === 0 ? (
            <p className="text-ink-2">Nothing sold or wasted yet.</p>
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="text-[0.8125rem] text-ink-2 [&>th]:py-2 [&>th]:font-medium">
                  <th scope="col">Category</th>
                  <th scope="col">Rescued</th>
                  <th scope="col">Wasted</th>
                </tr>
              </thead>
              <tbody>
                {sum.byCategory.map((c) => (
                  <tr key={c.category} className="border-t border-line">
                    <th scope="row" className="py-2 font-normal">
                      {c.category}
                    </th>
                    <td>{c.rescued}</td>
                    <td>{c.wasted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="CO2e estimate">
          <p className="num text-[2.5rem] leading-none">{sum.co2eKg} kg</p>
          <p className="mt-2 text-ink-2">An estimate: units rescued times a factor per category.</p>
        </Card>
      </div>
      <Card title="Rescue sales by day" className="mt-8">
        <BarChart
          title="Units sold at a discount, last 7 days"
          unit="units"
          marker="Today"
          markerAt={6}
          data={sum.rescueUnitsByDay.map((v, i) => ({
            label: i === 6 ? "Today" : formatShort(addDays(today, i - 6)).slice(4),
            value: v,
          }))}
        />
      </Card>
    </>
  );
}
