"use client";

import { Plus, ScanLine, Trash2, Truck } from "lucide-react";
import { useRef, useState } from "react";
import { useStore } from "@/components/store/provider";
import { Card, Empty, Field, inputClass, TextInput } from "@/components/store/ui";
import { GlassButton } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { CATEGORIES, CATEGORY_IDS } from "@/lib/categories";
import { formatLong, parseTypedDate, todayIn } from "@/lib/dates";
import { type ReceiveInput, type ReceiveOutcome, receive } from "@/lib/engine/receiving";
import { type Gs1Element, normaliseGtin, parseGs1 } from "@/lib/gs1";
import { dateTypeLabel, dateTypesFor } from "@/lib/sellable";
import type { CategoryId, DateType, Product } from "@/lib/types";
import { addProductAction, receiveAction } from "@/server/actions";

type Parsed = {
  gtin: string | null;
  lot?: string;
  sscc?: string;
  expiry?: string;
  productionDate?: string;
  qty?: number;
  dateType?: DateType;
};

function fromScan(text: string, today: string): { parsed?: Parsed; error?: string } {
  const t = text.trim();
  if (/^\d{8,14}$/.test(t)) {
    const gtin = normaliseGtin(t);
    return gtin
      ? { parsed: { gtin } }
      : { error: "This product code is not valid. Scan it again or type it in." };
  }
  const r = parseGs1(t, today);
  if (!r.ok) return { error: r.message };
  const v: Gs1Element = r.value;
  return {
    parsed: {
      gtin: v.gtin ?? null,
      lot: v.lot,
      sscc: v.sscc,
      expiry: v.expiry ?? v.bestBefore,
      productionDate: v.productionDate,
      qty: v.count,
      dateType: v.expiry ? "use_by" : v.bestBefore ? "best_before" : undefined,
    },
  };
}

export default function Receiving() {
  const { state, commit } = useStore();
  const notify = useToast();
  const scanRef = useRef<HTMLInputElement>(null);
  const today = todayIn(state.store.timezone, new Date());
  const [scan, setScan] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<(Parsed & { typed: string; qty: number }) | null>(null);
  const [ref, setRef] = useState(`ASN-${today.replaceAll("-", "")}`);
  const [list, setList] = useState<ReceiveInput[]>([]);
  const [unknown, setUnknown] = useState<string | null>(null);

  const onScan = () => {
    setError(null);
    const { parsed, error: e } = fromScan(scan, today);
    if (e || !parsed?.gtin)
      return setError(e ?? "This label has no product code. Type the code in by hand.");
    setScan("");
    if (!state.products[normaliseGtin(parsed.gtin) ?? ""]) return setUnknown(parsed.gtin);
    setDraft({ ...parsed, typed: parsed.expiry ?? "", qty: parsed.qty ?? 1 });
  };

  const typed = draft ? parseTypedDate(draft.typed, state.store.region, today) : null;
  const expiry = draft?.expiry && draft.typed === draft.expiry ? draft.expiry : typed?.iso;
  const input: ReceiveInput | null = draft?.gtin
    ? {
        gtin: draft.gtin,
        qty: draft.qty,
        sourceRef: ref,
        lot: draft.lot ?? null,
        sscc: draft.sscc ?? null,
        productionDate: draft.productionDate ?? null,
        expiry: expiry ?? null,
        dateType: draft.dateType,
      }
    : null;
  const outcome: ReceiveOutcome | null = input
    ? receive(state, input, "Ravi", new Date()).outcome
    : null;
  const product = draft?.gtin ? state.products[normaliseGtin(draft.gtin) ?? ""] : undefined;

  const add = () => {
    if (!input) return;
    setList((l) => [...l, input]);
    setDraft(null);
    scanRef.current?.focus();
  };

  const [saving, setSaving] = useState(false);
  const commitDelivery = async () => {
    setSaving(true);
    try {
      const r = await receiveAction(list);
      commit(r.state);
      const accepted = r.outcomes.filter((o) => o.kind === "accepted").length;
      const held = r.outcomes.filter((o) => o.kind === "quarantined").length;
      const failed = r.outcomes.filter(
        (o) => o.kind === "rejected" || o.kind === "unknown_product",
      ).length;
      setList([]);
      notify(
        `Delivery committed: ${accepted} accepted${held ? `, ${held} held in quarantine` : ""}${failed ? `, ${failed} not saved` : ""}.`,
      );
    } catch {
      notify("The delivery could not be saved. Check the connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const recent = Object.values(state.batches)
    .reduce<Array<{ ref: string; day: string; lines: number; units: number }>>((acc, b) => {
      const hit = acc.find((r) => r.ref === b.sourceRef);
      if (hit) {
        hit.lines += 1;
        hit.units += b.receivedQty;
      } else acc.push({ ref: b.sourceRef, day: b.receivedAt, lines: 1, units: b.receivedQty });
      return acc;
    }, [])
    .sort((a, b) => b.day.localeCompare(a.day))
    .slice(0, 5);

  return (
    <>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2 [&>*]:min-w-0">
        <Card title="Scan a label">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onScan();
            }}
          >
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <Field label="Scan or type a label">
                <TextInput
                  ref={scanRef}
                  value={scan}
                  onChange={(e) => setScan(e.target.value)}
                  placeholder="Scan here"
                  autoComplete="off"
                  autoFocus
                />
              </Field>
              <GlassButton type="submit" variant="tint" icon={ScanLine}>
                Read label
              </GlassButton>
            </div>
            <p className="mt-1 text-[0.8125rem] text-ink-3">
              GS1 labels, barcodes or pasted codes.
            </p>
          </form>
          <div className="mt-3" aria-live="polite">
            {error && (
              <p role="alert" className="rounded-card bg-gold-tint p-4 text-gold">
                {error}
              </p>
            )}
          </div>
          {unknown && (
            <QuickCreate
              gtin={unknown}
              onDone={() => {
                const g = unknown;
                setUnknown(null);
                setScan(g);
              }}
              onCancel={() => setUnknown(null)}
            />
          )}
          {draft && product && (
            <div className="mt-6 border-t border-line pt-4">
              <p className="text-[1.25rem] font-semibold">{product.name}</p>
              <p className="text-ink-2">
                {CATEGORIES[product.category].label}
                {draft.lot && ` · batch ${draft.lot}`}
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field
                  label={`Expiry date (${state.store.region === "us" ? "month first" : "day first"})`}
                  hint={
                    typed
                      ? `Reads as ${typed.display}`
                      : draft.typed
                        ? "Not a date we can read"
                        : CATEGORIES[product.category].estimateDays
                          ? "Leave empty to estimate from today"
                          : "Required for this product"
                  }
                >
                  <TextInput
                    value={draft.typed}
                    onChange={(e) =>
                      setDraft({ ...draft, typed: e.target.value, expiry: undefined })
                    }
                    placeholder={state.store.region === "us" ? "03/12/2027" : "12/03/2027"}
                  />
                </Field>
                <Field label="Units received">
                  <TextInput
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={draft.qty}
                    onChange={(e) =>
                      setDraft({ ...draft, qty: Math.max(1, Number(e.target.value) || 1) })
                    }
                  />
                </Field>
                <Field label="Date type">
                  <select
                    className={inputClass}
                    value={draft.dateType ?? product.defaultDateType}
                    onChange={(e) => setDraft({ ...draft, dateType: e.target.value as DateType })}
                  >
                    {dateTypesFor(state.store.region).map((t) => (
                      <option key={t} value={t}>
                        {dateTypeLabel(t, state.store.region)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {outcome && <Verdict outcome={outcome} />}
              <GlassButton
                variant="tint"
                icon={Plus}
                className="mt-3"
                onClick={add}
                disabled={!outcome || outcome.kind === "rejected" || outcome.kind === "duplicate"}
              >
                Add to this delivery
              </GlassButton>
            </div>
          )}
        </Card>
        <Card title="This delivery">
          <Field label="Delivery reference">
            <TextInput value={ref} onChange={(e) => setRef(e.target.value)} />
          </Field>
          {list.length === 0 ? (
            <div className="mt-3">
              <Empty icon={ScanLine} message="Nothing added yet. Scan the first label." />
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {list.map((l, i) => (
                <li
                  key={`${l.gtin}-${l.lot}-${i}`}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <span>
                    {state.products[normaliseGtin(l.gtin) ?? ""]?.name} ×{l.qty}
                    {l.expiry ? ` · ${formatLong(l.expiry)}` : " · est."}
                  </span>
                  <GlassButton
                    variant="text"
                    icon={Trash2}
                    aria-label="Remove line"
                    onClick={() => setList((x) => x.filter((_, j) => j !== i))}
                    className="min-w-10 px-2"
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
        {recent.length > 0 && (
          <Card title="Recent deliveries" className="lg:col-span-2">
            <ul className="divide-y divide-line">
              {recent.map((r) => (
                <li key={r.ref} className="flex min-h-14 items-center gap-3 py-2">
                  <span className="grid size-10 shrink-0 place-items-center rounded-tile bg-s2 text-ink-2">
                    <Truck className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.ref}</span>
                    <span className="block text-[0.8125rem] text-ink-2">{formatLong(r.day)}</span>
                  </span>
                  <span className="num text-[0.9375rem] text-ink-2">
                    {r.lines} {r.lines === 1 ? "line" : "lines"} · {r.units} units
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <div className="glass sticky bottom-24 z-30 mx-auto mt-8 flex max-w-xl items-center justify-between gap-4 rounded-chip p-2 pl-6 md:bottom-4">
        <span className="text-ink-2" aria-live="polite">
          {list.length === 0
            ? "No lines yet"
            : `${list.length} ${list.length === 1 ? "line" : "lines"} ready`}
        </span>
        <GlassButton
          variant="primary"
          disabled={list.length === 0 || saving}
          onClick={commitDelivery}
        >
          Commit delivery
        </GlassButton>
      </div>
    </>
  );
}

function Verdict({ outcome }: { outcome: ReceiveOutcome }) {
  const bad =
    outcome.kind === "rejected" || outcome.kind === "quarantined" || outcome.kind === "duplicate";
  const text =
    outcome.kind === "accepted"
      ? outcome.notes.length
        ? outcome.notes.join(" ")
        : "Looks good."
      : outcome.kind === "quarantined"
        ? "Already past its date. It will be held in quarantine and logged, not put on sale."
        : outcome.kind === "duplicate"
          ? "This exact delivery line was already received. Nothing will be added twice."
          : outcome.kind === "rejected"
            ? outcome.message
            : "We do not know this product yet.";
  return (
    <p
      role="status"
      className={`mt-3 rounded-card p-4 ${bad ? "bg-rose-tint text-rose" : outcome.kind === "accepted" && outcome.notes.length ? "bg-soon-tint text-soon" : "bg-silver-tint text-silver"}`}
    >
      {text}
    </p>
  );
}

function QuickCreate({
  gtin,
  onDone,
  onCancel,
}: {
  gtin: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { state, commit } = useStore();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<CategoryId>("dairy");
  const [price, setPrice] = useState("1.50");
  return (
    <form
      className="mt-6 border-t border-line pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        const g = normaliseGtin(gtin);
        if (!g || !name.trim()) return;
        const p: Product = {
          gtin: g,
          name: name.trim(),
          category,
          defaultDateType: "use_by",
          minShelfLifeDays: 3,
          basePrice: Math.round(Number(price) * 100) || 100,
          unitCost: null,
          freezable: false,
          regulated: false,
        };
        void addProductAction(p).then((r) => {
          commit(r.state);
          onDone();
        });
      }}
    >
      <p className="mb-2 font-semibold">New product {gtin}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Name">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="Category">
          <select
            className={inputClass}
            value={category}
            onChange={(e) => setCategory(e.target.value as CategoryId)}
          >
            {CATEGORY_IDS.map((c) => (
              <option key={c} value={c}>
                {CATEGORIES[c].label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`Price (${state.store.currency})`}>
          <TextInput value={price} inputMode="decimal" onChange={(e) => setPrice(e.target.value)} />
        </Field>
      </div>
      <div className="mt-3 flex gap-2">
        <GlassButton type="submit" variant="primary">
          Create product
        </GlassButton>
        <GlassButton onClick={onCancel}>Cancel</GlassButton>
      </div>
    </form>
  );
}
