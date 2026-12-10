"use client";

import {
  ArrowRight,
  Check,
  Clock,
  History,
  PackageCheck,
  PackagePlus,
  Recycle,
  Tag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BarChart } from "@/components/charts/bar-chart";
import { useStore } from "@/components/store/provider";
import { Empty } from "@/components/store/ui";
import { GlassButton, IconButton } from "@/components/ui/button";
import { Card, Hero, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { CATEGORIES } from "@/lib/categories";
import { diffDays, formatShort, todayIn } from "@/lib/dates";
import { summarise } from "@/lib/engine/reports";
import { qtyAt } from "@/lib/engine/state";
import { formatMoney } from "@/lib/money";
import { decideMarkdownsAction } from "@/server/actions";

const ACTION_ICON: Record<string, typeof Check> = {
  received: PackagePlus,
  accepted: Check,
  moved: Truck,
  waste: Trash2,
  return: Recycle,
  markdown_rejected: X,
};

function ago(iso: string, now: Date): string {
  const m = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

export default function Today() {
  const { state, commit } = useStore();
  const notify = useToast();
  const [filter, setFilter] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const now = new Date();
  const sum = summarise(state, now);
  const today = todayIn(state.store.timezone, now);
  const money = (n: number) => formatMoney(n, state.store.currency);
  const productOf = (batchId: string) => {
    const b = state.batches[batchId];
    return { batch: b, product: b && state.products[b.gtin] };
  };

  const queue = state.markdowns.filter((m) => m.status === "suggested");
  const filtered = queue.filter(
    (m) => filter === "all" || productOf(m.batchId).product?.category === filter,
  );
  const categories = [...new Set(queue.map((m) => productOf(m.batchId).product?.category))].filter(
    (c): c is NonNullable<typeof c> => Boolean(c),
  );
  const visible = showAll ? filtered : filtered.slice(0, 8);

  const decide = async (ids: string[], approve: boolean) => {
    const r = await decideMarkdownsAction(ids, approve);
    commit(r.state);
    if (!r.ok) return notify(r.message ?? "That did not go through.");
    notify(
      approve
        ? ids.length > 1
          ? `${ids.length} marked down. Move the stock to the rescue shelf.`
          : "Marked down. Move the stock to the rescue shelf."
        : "Suggestion dismissed.",
    );
  };

  const onShelf = state.markdowns.filter((m) => m.status === "approved" || m.status === "active");
  const soldOn = (id: string) =>
    state.sales
      .flatMap((s) => s.lines)
      .filter((l) => l.markdownId === id)
      .reduce((n, l) => n + l.qty, 0);
  const todaysBatches = Object.values(state.batches).filter((b) => b.receivedAt === today);
  const deliveries = new Set(todaysBatches.map((b) => b.sourceRef)).size;
  const diff = sum.atRisk - sum.atRiskNext;

  if (Object.keys(state.batches).length === 0 && state.sales.length === 0) {
    return <FirstRun />;
  }

  return (
    <div className="grid grid-cols-1 items-start gap-x-[2.5%] gap-y-8 md:grid-cols-12 [&>*]:min-w-0">
      <div className="md:col-span-12 xl:col-span-5 [&>section]:h-full">
        <Hero
          label="At risk this week, valued at cost"
          value={money(sum.atRisk)}
          spark={sum.valueByDay}
          delta={
            diff === 0
              ? "Same as the week after"
              : `${money(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than the week after`
          }
        />
      </div>
      <div className="md:col-span-12 grid gap-4 sm:grid-cols-3 xl:col-span-7 [&>*]:min-w-0">
        <Stat
          icon={Clock}
          label="Expiring within 3 days"
          value={`${sum.expiringSoon}`}
          note="units in stock"
        />
        <Stat
          icon={Tag}
          label="Rescue sales this week"
          value={`${sum.rescueUnits}`}
          note={`${money(sum.rescueValue)} taken`}
        />
        <Stat
          icon={PackageCheck}
          label="Waste avoided"
          value={money(sum.wasteAvoidedValue)}
          note="at cost, this week"
        />
      </div>

      <Card title="Expiry timeline, next 14 days" className="md:col-span-12 xl:col-span-7">
        <BarChart
          title="Units expiring by day"
          unit="units"
          height={340}
          data={sum.byDay.map((d, i) => ({
            label: formatShort(d.date).slice(4),
            value: d.units,
            urgent: i <= 1,
          }))}
        />
      </Card>

      <Card
        title="Markdown queue"
        className="md:col-span-12 xl:col-span-5"
        action={
          <span className="flex max-w-full flex-wrap items-center justify-end gap-2">
            {categories.length > 1 && (
              <select
                aria-label="Filter by category"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="min-h-10 max-w-full rounded-chip bg-s2 px-3 text-[0.8125rem] font-medium"
              >
                <option value="all">All</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORIES[c].label}
                  </option>
                ))}
              </select>
            )}
            {filtered.length > 0 && (
              <GlassButton
                variant="primary"
                icon={Check}
                size="sm"
                className="max-w-full whitespace-normal"
                onClick={() =>
                  decide(
                    filtered.map((m) => m.id),
                    true,
                  )
                }
              >
                Approve all ({filtered.length})
              </GlassButton>
            )}
          </span>
        }
      >
        {filtered.length === 0 ? (
          <Empty icon={Check} message="Nothing needs marking down right now." />
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((m) => {
              const { batch, product } = productOf(m.batchId);
              const left = batch ? diffDays(today, batch.expiryDate) : 0;
              return (
                <li
                  key={m.id}
                  className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2"
                >
                  <span className="min-w-[50%] flex-1">
                    <span className="block truncate font-medium">{product?.name}</span>
                    <span className="block text-[0.8125rem] text-ink-2">
                      {left} {left === 1 ? "day" : "days"} left · {m.pct}% off
                      <span className="sm:hidden"> · {money(m.price)}</span>
                    </span>
                  </span>
                  <span className="hidden rounded-chip bg-s2 px-2.5 py-1 text-[0.8125rem] font-medium tabular-nums sm:inline">
                    <span className="text-ink-3 line-through">
                      {product && money(product.basePrice)}
                    </span>{" "}
                    <Icon icon={ArrowRight} className="inline size-[0.9em] text-ink-3" />{" "}
                    {money(m.price)}
                  </span>
                  <IconButton
                    icon={Check}
                    label={`Approve ${product?.name}`}
                    tone="gold"
                    onClick={() => decide([m.id], true)}
                  />
                  <IconButton
                    icon={X}
                    label={`Reject ${product?.name}`}
                    onClick={() => decide([m.id], false)}
                  />
                </li>
              );
            })}
          </ul>
        )}
        {filtered.length > 8 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="press mt-2 self-start rounded-chip px-3 py-2 text-[0.8125rem] font-medium text-gold hover:bg-s2"
          >
            {showAll ? "Show fewer" : `${filtered.length - 8} more waiting`}
          </button>
        )}
      </Card>

      <Card
        title="Rescue shelf now"
        className="md:col-span-6 xl:col-span-4"
        action={
          <Link href="/store/rescue" className="text-[0.8125rem] font-medium text-gold">
            Open
          </Link>
        }
      >
        {onShelf.length === 0 ? (
          <Empty icon={Tag} message="Nothing is on the rescue shelf." />
        ) : (
          <ul className="divide-y divide-line">
            {onShelf.slice(0, 5).map((m) => {
              const { product } = productOf(m.batchId);
              return (
                <li
                  key={m.id}
                  className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{product?.name}</span>
                    <span className="block text-[0.8125rem] text-ink-2">
                      {qtyAt(state, m.batchId, "rescue")} on shelf · {soldOn(m.id)} sold
                    </span>
                  </span>
                  <span className="num text-[0.9375rem] text-gold">{money(m.price)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card
        title="Receiving today"
        className="md:col-span-6 xl:col-span-4"
        action={
          <Link href="/store/receiving" className="text-[0.8125rem] font-medium text-gold">
            Open
          </Link>
        }
      >
        {todaysBatches.length === 0 ? (
          <Empty icon={Truck} message="No deliveries received yet today." />
        ) : (
          <>
            <p className="num text-[1.875rem] leading-none">
              {deliveries}{" "}
              <span className="text-[0.9375rem] font-medium tracking-normal text-ink-2">
                {deliveries === 1 ? "delivery" : "deliveries"}
              </span>
            </p>
            <p className="mt-1 text-[0.8125rem] text-ink-2">
              {todaysBatches.length} lines · {sum.shortDated} short-dated flagged
            </p>
          </>
        )}
      </Card>

      <Card title="Recent activity" className="md:col-span-12 xl:col-span-4">
        {state.audit.length === 0 ? (
          <Empty icon={History} message="Activity from the team shows up here." />
        ) : (
          <ul className="divide-y divide-line">
            {state.audit.slice(0, 6).map((a) => (
              <li key={`${a.at}-${a.detail}`} className="flex min-h-12 items-center gap-3 py-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-tile bg-s2 text-ink-2">
                  <Icon icon={ACTION_ICON[a.action] ?? History} />
                </span>
                <span className="min-w-0 flex-1 truncate">{a.detail}</span>
                <span className="shrink-0 text-[0.8125rem] text-ink-3">{ago(a.at, now)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function FirstRun() {
  const steps = [
    {
      href: "/store/receiving",
      icon: PackagePlus,
      title: "Receive a delivery",
      note: "Scan what arrived, with dates.",
    },
    {
      href: "/store/till",
      icon: Tag,
      title: "Ring up sales",
      note: "Rescue prices apply by themselves.",
    },
    {
      href: "/store/settings",
      icon: History,
      title: "Set your markdown rules",
      note: "How fast prices drop near the date.",
    },
  ];
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center py-10 text-center">
      <h2 className="text-[1.75rem] font-semibold tracking-[-0.02em]">Your store is ready</h2>
      <p className="mt-2 text-ink-2">Receive stock and this screen shows what to mark down.</p>
      <ul className="mt-8 w-full divide-y divide-line border-y border-line text-left">
        {steps.map((s) => (
          <li key={s.href}>
            <Link href={s.href} className="press flex min-h-16 items-center gap-3 py-2">
              <span className="grid size-11 shrink-0 place-items-center rounded-tile bg-gold-tint text-gold">
                <Icon icon={s.icon} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{s.title}</span>
                <span className="block text-[0.8125rem] text-ink-2">{s.note}</span>
              </span>
              <Icon icon={ArrowRight} className="text-ink-3" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
