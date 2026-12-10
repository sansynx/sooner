"use client";

import { Printer, ScanLine, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Qr } from "@/components/qr";
import { useStore } from "@/components/store/provider";
import { Card, Empty, Field, TextInput } from "@/components/store/ui";
import { GlassButton } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { todayIn } from "@/lib/dates";
import type { Sale, SaleLine } from "@/lib/engine/state";
import type { Scan } from "@/lib/engine/till";
import { parseGs1 } from "@/lib/gs1";
import { formatMoney } from "@/lib/money";
import { payAction, receiptAction, scanAction } from "@/server/actions";

function toScan(text: string, today: string): Scan | null {
  const t = text.trim();
  if (/^RS/i.test(t)) return { kind: "sticker", code: t };
  if (/^\d{8,14}$/.test(t)) return { kind: "gtin", gtin: t };
  const r = parseGs1(t, today);
  if (!r.ok || !r.value.gtin) return null;
  return r.value.lot
    ? { kind: "label", gtin: r.value.gtin, lot: r.value.lot }
    : { kind: "gtin", gtin: r.value.gtin };
}

type Receipt = { sale: Sale; links: string[]; note: string | null };

export default function Till() {
  const { state, commit, user } = useStore();
  const notify = useToast();
  const money = (n: number) => formatMoney(n, state.store.currency);
  const today = todayIn(state.store.timezone, new Date());
  const field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [qty, setQty] = useState(1);
  const [cart, setCart] = useState<SaleLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [override, setOverride] = useState<{ scan: Scan; message: string } | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [paying, setPaying] = useState(false);

  const add = async (scan: Scan, managerOverride: boolean) => {
    const r = await scanAction(cart, scan, qty, managerOverride);
    if (!r.ok) {
      if (r.reason === "needs_override" && user.role !== "staff")
        return setOverride({ scan, message: r.message });
      return setError(
        r.reason === "needs_override" ? `${r.message} Ask a manager to approve it.` : r.message,
      );
    }
    setCart((c) => [...c, ...r.lines]);
    for (const n of r.notes) notify(n);
    setText("");
    setQty(1);
    field.current?.focus();
  };

  const onScan = () => {
    setError(null);
    const scan = toScan(text, today);
    if (!scan) return setError("We could not read that code. Scan it again.");
    add(scan, false);
  };

  // Nothing is reserved on the server while the basket is open: stock is taken atomically at payment.
  const remove = (i: number) => setCart((c) => c.filter((_, j) => j !== i));

  const total = cart.reduce((n, l) => n + l.unitPrice * l.qty, 0);

  const doPay = async () => {
    setPaying(true);
    setError(null);
    const id = crypto.randomUUID();
    try {
      const r = await payAction(id, cart);
      commit(r.state);
      if (!r.ok || !r.sale) {
        setCart([]);
        setError(r.message ?? "The payment did not go through. Scan the items again.");
        return;
      }
      const rc = await receiptAction(id).catch(() => ({
        links: [] as string[],
        note: "The receipt code could not be made. Check the connection and reprint.",
      }));
      setReceipt({ sale: r.sale, links: rc.links, note: rc.note });
      setCart([]);
    } finally {
      setPaying(false);
    }
  };

  const print = () => {
    document.body.dataset.print = "receipt";
    window.addEventListener("afterprint", () => delete document.body.dataset.print, { once: true });
    window.print();
  };

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div>
          <Card title="Scan items">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onScan();
              }}
              className="grid gap-3 sm:grid-cols-[1fr_6rem_auto] sm:items-end"
            >
              <Field label="Scan a barcode, label or rescue sticker">
                <TextInput
                  ref={field}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  autoComplete="off"
                  autoFocus
                />
              </Field>
              <Field label="Units">
                <TextInput
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                />
              </Field>
              <GlassButton type="submit" variant="tint" icon={ScanLine}>
                Add
              </GlassButton>
            </form>
            <div aria-live="polite" className="mt-3">
              {error && (
                <p role="alert" className="rounded-card bg-gold-tint p-4 text-gold">
                  {error}
                </p>
              )}
            </div>
          </Card>
          <Card title="Basket" className="mt-4">
            {cart.length === 0 ? (
              <Empty message="Scan the first item." />
            ) : (
              <ul className="divide-y divide-line">
                {cart.map((l, i) => (
                  <li key={`${l.gtin}-${l.batchId}-${i}`} className="flex items-center gap-2 py-2">
                    <span className="min-w-0 flex-1">
                      {l.name} ×{l.qty}
                      {l.markdownId && " (rescue price)"}
                      {!l.batchId && " (not in stock records)"}
                    </span>
                    <span className="num text-[1.0625rem]">{money(l.unitPrice * l.qty)}</span>
                    <GlassButton
                      variant="text"
                      icon={Trash2}
                      aria-label={`Void ${l.name}`}
                      onClick={() => remove(i)}
                      className="min-w-10 px-2"
                    />
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex items-end justify-between rounded-tile bg-s2 p-4">
              <span className="text-[0.9375rem] font-medium text-ink-2">
                Total · {cart.reduce((n, l) => n + l.qty, 0)} items
              </span>
              <span className="hero-num">{money(total)}</span>
            </div>
            <GlassButton
              variant="primary"
              size="lg"
              className="mt-3 w-full"
              disabled={cart.length === 0 || paying}
              onClick={doPay}
            >
              Pay
            </GlassButton>
          </Card>
        </div>
        <Card title="Receipt">
          {!receipt ? (
            <p className="text-ink-2">Appears here after payment.</p>
          ) : (
            <>
              <div className="receipt-print mx-auto w-[80mm] max-w-full bg-s1 p-2 font-mono text-[0.875rem] text-ink">
                <p className="text-center font-bold">{state.store.name}</p>
                <p className="text-center">{receipt.sale.at.slice(0, 10)}</p>
                <hr className="my-2 border-t border-dashed border-ink" />
                {receipt.sale.lines.map((l, i) => (
                  <p key={`${l.gtin}-${i}`} className="flex justify-between gap-2">
                    <span>
                      {l.name} x{l.qty}
                    </span>
                    <span>{money(l.unitPrice * l.qty)}</span>
                  </p>
                ))}
                <hr className="my-2 border-t border-dashed border-ink" />
                <p className="flex justify-between font-bold">
                  <span>TOTAL</span>
                  <span>{money(receipt.sale.total)}</span>
                </p>
                <hr className="my-2 border-t border-dashed border-ink" />
                {receipt.links.length ? (
                  <>
                    <p className="text-center">
                      Scan to get use-by reminders on your phone. Nothing about you is stored.
                    </p>
                    {receipt.links.map((l, i) => (
                      <figure key={l.slice(-12)} className="my-2 text-center">
                        <div className="mx-auto w-40">
                          <Qr text={l} label="Receipt QR code" />
                        </div>
                        {receipt.links.length > 1 && (
                          <figcaption>
                            Code {i + 1} of {receipt.links.length}
                          </figcaption>
                        )}
                      </figure>
                    ))}
                  </>
                ) : (
                  <p className="text-center">
                    {receipt.note ?? "Nothing on this receipt needs tracking."}
                  </p>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 print:hidden">
                <GlassButton icon={Printer} onClick={print}>
                  Print receipt
                </GlassButton>
                <GlassButton onClick={() => setReceipt(null)}>New sale</GlassButton>
              </div>
              {receipt.links[0] && (
                <p className="mt-2 break-all text-[0.875rem] text-ink-2 print:hidden">
                  Test link:{" "}
                  <a className="underline" href={receipt.links[0]} target="_blank" rel="noreferrer">
                    open in the shopper app
                  </a>
                </p>
              )}
            </>
          )}
        </Card>
      </div>
      <Sheet open={!!override} onClose={() => setOverride(null)} title="Manager approval">
        <p className="mb-4">{override?.message}</p>
        <div className="flex gap-2">
          <GlassButton
            variant="primary"
            onClick={() => {
              if (override) add(override.scan, true);
              setOverride(null);
            }}
          >
            Manager approves
          </GlassButton>
          <GlassButton onClick={() => setOverride(null)}>Cancel</GlassButton>
        </div>
      </Sheet>
    </>
  );
}
