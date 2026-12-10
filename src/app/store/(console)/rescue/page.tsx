"use client";

import JsBarcode from "jsbarcode";
import { Printer, ScanLine, Tag } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/components/store/provider";
import { Card, Empty, Field, PageActions, TextInput } from "@/components/store/ui";
import { GlassButton } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { formatLong } from "@/lib/dates";
import { markdownForSticker } from "@/lib/engine/markdowns";
import { qtyAt } from "@/lib/engine/state";
import { formatMoney } from "@/lib/money";
import { moveAction } from "@/server/actions";

function Code128({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (ref.current)
      JsBarcode(ref.current, value, {
        format: "CODE128",
        height: 40,
        displayValue: true,
        fontSize: 12,
        margin: 0,
        background: "transparent",
        lineColor: "#000",
      });
  }, [value]);
  return <svg ref={ref} role="img" aria-label={`Barcode ${value}`} />;
}

export default function Rescue() {
  const { state, commit } = useStore();
  const notify = useToast();
  const [code, setCode] = useState("");
  const [qty, setQty] = useState(1);
  const list = state.markdowns.filter((m) => m.status === "approved" || m.status === "active");
  const money = (n: number) => formatMoney(n, state.store.currency);

  const confirm = async () => {
    const md = markdownForSticker(state, code);
    if (!md) return notify("We do not recognise that sticker.");
    // The shelf first, then the backroom, whichever holds enough units.
    const source = qtyAt(state, md.batchId, "shelf") >= qty ? "shelf" : "backroom";
    const r = await moveAction(md.batchId, source, "rescue", qty);
    commit(r.state);
    if (!r.ok) return notify(r.message ?? "That did not go through.");
    notify(`Moved ${qty} to the rescue shelf. The sticker price now applies.`);
    setCode("");
  };

  return (
    <>
      <PageActions>
        <GlassButton
          icon={Printer}
          onClick={() => window.print()}
          disabled={!list.length}
          className="print:hidden"
        >
          Print stickers
        </GlassButton>
      </PageActions>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[1fr_22rem] [&>*]:min-w-0 print:block">
        <div>
          {list.length === 0 ? (
            <Empty
              icon={Tag}
              message="No approved markdowns yet. Approve a suggestion on the Today screen."
            >
              <Link href="/store" className="font-semibold text-gold">
                Go to Today
              </Link>
            </Empty>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 print:grid-cols-3" aria-label="Stickers">
              {list.map((m) => {
                const b = state.batches[m.batchId];
                const p = b && state.products[b.gtin];
                return (
                  <li
                    key={m.id}
                    className="rounded-card border border-line-strong bg-s1 p-3 print:break-inside-avoid print:border-black"
                  >
                    <p className="font-semibold">{p?.name}</p>
                    <p className="text-[2rem] font-semibold leading-tight">
                      {money(m.price)}{" "}
                      <span className="text-[1rem] text-ink-2 line-through">
                        {p && money(p.basePrice)}
                      </span>
                    </p>
                    <p>
                      {m.pct}% off · {b?.dateType === "use_by" ? "Use by" : "Best before"}{" "}
                      {b && formatLong(b.expiryDate)}
                    </p>
                    <div className="my-2">
                      <Code128 value={m.stickerCode} />
                    </div>
                    <p className="text-ink-2 print:hidden">
                      {m.status === "active"
                        ? "On the rescue shelf"
                        : "Approved. Move the stock, then scan the sticker below."}{" "}
                      · {b && qtyAt(state, b.id, "rescue")} on rescue
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <Card title="Moved to rescue shelf" className="lg:self-start print:hidden">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              confirm();
            }}
            className="grid gap-4"
          >
            <Field label="Scan the sticker">
              <TextInput
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Sticker code"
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
            <GlassButton type="submit" variant="primary" icon={ScanLine}>
              Confirm
            </GlassButton>
          </form>
        </Card>
      </div>
    </>
  );
}
