"use client";

import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDownUp } from "lucide-react";
import { useMemo, useState } from "react";
import { useStore } from "@/components/store/provider";
import { Empty, Field, inputClass, TextInput } from "@/components/store/ui";
import { GlassButton } from "@/components/ui/button";
import { daysText, StatusChip, urgencyOf } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { CATEGORIES } from "@/lib/categories";
import { diffDays, formatLong, todayIn } from "@/lib/dates";
import { qtyAt } from "@/lib/engine/state";
import type { Location } from "@/lib/types";
import { moveAction, wasteAction } from "@/server/actions";

type Row = {
  id: string;
  product: string;
  category: string;
  lot: string;
  expiry: string;
  days: number;
  status: string;
  backroom: number;
  shelf: number;
  rescue: number;
  est: boolean;
};
const PLACES: Location[] = ["backroom", "shelf", "rescue"];

export default function Stock() {
  const { state, commit } = useStore();
  const notify = useToast();
  const today = todayIn(state.store.timezone, new Date());
  const [q, setQ] = useState("");
  const [loc, setLoc] = useState<"all" | Location>("all");
  const [cat, setCat] = useState("all");
  const [maxDays, setMaxDays] = useState("all");
  const [sorting, setSorting] = useState<SortingState>([{ id: "days", desc: false }]);
  const [open, setOpen] = useState<Row | null>(null);
  const [from, setFrom] = useState<Location>("backroom");
  const [to, setTo] = useState<Location>("shelf");
  const [qty, setQty] = useState(1);

  const rows = useMemo<Row[]>(
    () =>
      Object.values(state.batches)
        .map((b) => {
          const p = state.products[b.gtin];
          return {
            id: b.id,
            product: p?.name ?? b.gtin,
            category: p ? CATEGORIES[p.category].label : "",
            lot: b.lot ?? "",
            expiry: b.expiryDate,
            days: diffDays(today, b.expiryDate),
            status: b.status,
            backroom: qtyAt(state, b.id, "backroom"),
            shelf: qtyAt(state, b.id, "shelf"),
            rescue: qtyAt(state, b.id, "rescue"),
            est: b.estimated,
          };
        })
        .filter((r) => r.backroom + r.shelf + r.rescue > 0)
        .filter((r) => (q ? `${r.product} ${r.lot}`.toLowerCase().includes(q.toLowerCase()) : true))
        .filter((r) => (loc === "all" ? true : r[loc] > 0))
        .filter((r) => (cat === "all" ? true : r.category === cat))
        .filter((r) => (maxDays === "all" ? true : r.days <= Number(maxDays))),
    [state, today, q, loc, cat, maxDays],
  );

  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      { accessorKey: "product", header: "Product" },
      { accessorKey: "lot", header: "Batch" },
      {
        accessorKey: "days",
        header: "Days left",
        cell: ({ row }) => (
          <StatusChip urgency={urgencyOf(row.original.days)}>
            {daysText(row.original.days)}
          </StatusChip>
        ),
      },
      {
        accessorKey: "expiry",
        header: "Expiry",
        cell: ({ row }) => `${formatLong(row.original.expiry)}${row.original.est ? " est." : ""}`,
      },
      { accessorKey: "backroom", header: "Backroom" },
      { accessorKey: "shelf", header: "Shelf" },
      { accessorKey: "rescue", header: "Rescue" },
      { accessorKey: "status", header: "Status" },
    ],
    [],
  );
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });
  const batch = open ? state.batches[open.id] : undefined;
  const history = open
    ? state.audit
        .filter((a) => a.detail.includes(open.id) || (batch && a.detail.includes(batch.gtin)))
        .slice(0, 5)
    : [];

  const doMove = async () => {
    if (!open) return;
    const r = await moveAction(open.id, from, to, qty);
    commit(r.state);
    if (!r.ok) return notify(r.message ?? "That did not go through.");
    const id = open.id;
    const undo = async () => {
      const back = await moveAction(id, to, from, qty);
      commit(back.state);
    };
    notify(`Moved ${qty} to ${to}.`, undo);
    setOpen(null);
  };
  const doWaste = async (reason: "expired" | "donated") => {
    if (!open) return;
    const r = await wasteAction(open.id, from, qty, reason);
    commit(r.state);
    if (!r.ok) return notify(r.message ?? "That did not go through.");
    notify(reason === "donated" ? "Recorded as donated." : "Recorded as written off.");
    setOpen(null);
  };

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Search">
          <TextInput
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Product or batch"
          />
        </Field>
        <Field label="Place">
          <select
            className={inputClass}
            value={loc}
            onChange={(e) => setLoc(e.target.value as typeof loc)}
          >
            <option value="all">All</option>
            {PLACES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Category">
          <select className={inputClass} value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="all">All</option>
            {Object.values(CATEGORIES).map((c) => (
              <option key={c.label}>{c.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Days left">
          <select
            className={inputClass}
            value={maxDays}
            onChange={(e) => setMaxDays(e.target.value)}
          >
            <option value="all">Any</option>
            <option value="1">1 or less</option>
            <option value="3">3 or less</option>
            <option value="7">7 or less</option>
          </select>
        </Field>
      </div>
      {rows.length === 0 ? (
        <Empty message="No stock matches. Clear a filter, or receive a delivery." />
      ) : (
        <div className="overflow-x-auto rounded-card bg-s1">
          <table className="w-full min-w-[46rem] text-left">
            <thead className="border-b border-line bg-s1">
              {table.getHeaderGroups().map((g) => (
                <tr key={g.id}>
                  {g.headers.map((h) => (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={
                        h.column.getIsSorted() === "asc"
                          ? "ascending"
                          : h.column.getIsSorted() === "desc"
                            ? "descending"
                            : "none"
                      }
                      className="p-0"
                    >
                      <button
                        type="button"
                        onClick={h.column.getToggleSortingHandler()}
                        className="flex min-h-12 w-full items-center gap-1 px-3 text-left font-semibold whitespace-nowrap"
                      >
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <ArrowDownUp aria-hidden className="size-[0.9em]" />
                      </button>
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((r) => (
                <tr
                  key={r.id}
                  className="border-b border-line last:border-0 hover:bg-s2 in-data-[density=compact]:text-[0.9375rem]"
                >
                  {r.getVisibleCells().map((c, i) => (
                    <td
                      key={c.id}
                      className="min-h-[3.25rem] px-3 py-2 in-data-[density=compact]:py-1"
                    >
                      {i === 0 ? (
                        <button
                          type="button"
                          className="min-h-11 text-left font-semibold"
                          onClick={() => {
                            setOpen(r.original);
                            setFrom(
                              r.original.backroom
                                ? "backroom"
                                : r.original.shelf
                                  ? "shelf"
                                  : "rescue",
                            );
                            setTo(r.original.backroom ? "shelf" : "rescue");
                            setQty(1);
                          }}
                        >
                          {flexRender(c.column.columnDef.cell, c.getContext())}
                        </button>
                      ) : (
                        flexRender(c.column.columnDef.cell, c.getContext())
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Sheet
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.product ?? "Batch"}
        side="right"
      >
        {open && batch && (
          <>
            <p className="mb-3 text-ink-2">
              Batch {batch.lot ?? "none"} · received {formatLong(batch.receivedAt)} ·{" "}
              {batch.receivedQty} units{batch.shortDated && " · short-dated"}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="From">
                <select
                  className={inputClass}
                  value={from}
                  onChange={(e) => setFrom(e.target.value as Location)}
                >
                  {PLACES.map((p) => (
                    <option key={p} value={p}>
                      {p} ({open[p]})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="To">
                <select
                  className={inputClass}
                  value={to}
                  onChange={(e) => setTo(e.target.value as Location)}
                >
                  {PLACES.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </Field>
              <Field label="Units">
                <TextInput
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                />
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <GlassButton variant="primary" onClick={doMove}>
                Move stock
              </GlassButton>
              <GlassButton onClick={() => doWaste("expired")}>Write off</GlassButton>
              <GlassButton onClick={() => doWaste("donated")}>Donate</GlassButton>
            </div>
            <h3 className="mt-5 text-[1.25rem]">History</h3>
            {history.length ? (
              <ul className="mt-1">
                {history.map((h) => (
                  <li key={h.at + h.detail}>{h.detail}</li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-2">No changes recorded yet.</p>
            )}
          </>
        )}
      </Sheet>
    </>
  );
}
