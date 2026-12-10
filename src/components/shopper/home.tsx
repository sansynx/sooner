"use client";

import { ClipboardPaste, FlaskConical, ScanLine } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { Mark } from "@/components/brand";
import { GlassButton } from "@/components/ui/button";
import { RowsSkeleton, Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useReceiptFlow } from "@/hooks/use-receipt-flow";
import { isOpen, type PantryItem } from "@/lib/pantry";
import { reverify } from "@/lib/receipt-import";
import { listBaskets, listItems, setBasketTrust } from "@/lib/shopper-db";
import { Pantry } from "./pantry";
import { ReceiptPreview } from "./receipt-preview";

// The dialogs pull in the sheet library and the scanner, so they load on first use.
const ScanDialog = dynamic(() => import("./scan-dialog").then((m) => m.ScanDialog));
const PasteDialog = dynamic(() => import("./paste-dialog").then((m) => m.PasteDialog));

export function ShopperHome() {
  const notify = useToast();
  const [items, setItems] = useState<PantryItem[] | null>(null);
  const [scan, setScan] = useState(false);
  const [paste, setPaste] = useState(false);
  const [scanSeen, setScanSeen] = useState(false);
  const [pasteSeen, setPasteSeen] = useState(false);
  useEffect(() => {
    if (scan) setScanSeen(true);
  }, [scan]);
  useEffect(() => {
    if (paste) setPasteSeen(true);
  }, [paste]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("scan")) {
      setScan(true);
      window.history.replaceState(null, "", "/shop");
    }
  }, []);
  const refresh = useCallback(async () => setItems(await listItems()), []);
  const flow = useReceiptFlow(
    useCallback(
      (m: string) => {
        notify(m);
        void refresh();
      },
      [notify, refresh],
    ),
  );

  useEffect(() => {
    void (async () => {
      await refresh();
      // Receipts saved while offline are checked again once the key list is reachable.
      for (const b of await listBaskets()) {
        if (b.trust !== "unknown_key") continue;
        const part = Object.values(b.parts)[0];
        if (!part) continue;
        const trust = await reverify(part).catch(() => "unknown_key" as const);
        if (trust !== "unknown_key") await setBasketTrust(b.txn, trust);
      }
    })();
  }, [refresh]);

  const found = useCallback(
    async (text: string) => {
      setScan(false);
      if (await flow.load(text)) setPaste(false);
      else setPaste(true);
    },
    [flow.load],
  );

  const today = flow.today;
  const open = (items ?? []).filter(isOpen);
  const hasPantry = open.length > 0;
  const loaded = today && items !== null ? { today, items } : null;
  const ready = loaded !== null;
  useEffect(() => {
    // A device-only hint so the next visit paints the right first screen from server HTML.
    if (items === null) return;
    try {
      localStorage.setItem("sooner:pantry", hasPantry ? "1" : "0");
      document.documentElement.toggleAttribute("data-pantry", hasPantry);
    } catch {}
  }, [items, hasPantry]);

  return (
    <>
      {loaded && flow.preview ? (
        <>
          <ReceiptPreview
            preview={flow.preview}
            today={loaded.today}
            onSave={flow.save}
            saving={flow.saving}
          />
          <GlassButton variant="text" className="mt-2" onClick={flow.clear}>
            Cancel
          </GlassButton>
        </>
      ) : loaded && hasPantry ? (
        <Pantry
          items={loaded.items}
          today={loaded.today}
          onChanged={refresh}
          onScan={() => setScan(true)}
          onPaste={() => setPaste(true)}
        />
      ) : (
        <>
          {!ready && (
            <div className="pantry-first pt-24" role="status" aria-live="polite">
              <span className="sr-only">Opening your pantry…</span>
              <Skeleton className="h-10 w-40" />
              <Skeleton className="mt-6 h-36 rounded-card" />
              <div className="mt-6">
                <RowsSkeleton rows={4} />
              </div>
            </div>
          )}
          {/* One element from server HTML to the loaded screen, so the first paint is also the largest paint. */}
          <div className={ready ? undefined : "welcome-first"}>
            <Empty
              onScan={() => setScan(true)}
              onPaste={() => setPaste(true)}
              onSample={flow.loadSample}
            />
          </div>
        </>
      )}
      {flow.error && !paste && (
        <p role="alert" className="mt-4 rounded-card bg-gold-tint p-4 text-gold">
          {flow.error}
        </p>
      )}
      {(scan || scanSeen) && (
        <ScanDialog
          open={scan}
          onClose={() => setScan(false)}
          onFound={found}
          onPaste={() => {
            setScan(false);
            setPaste(true);
          }}
        />
      )}
      {(paste || pasteSeen) && (
        <PasteDialog
          open={paste}
          onClose={() => {
            setPaste(false);
            flow.clearError();
          }}
          onSubmit={found}
          error={flow.error}
        />
      )}
    </>
  );
}

function Empty({
  onScan,
  onPaste,
  onSample,
}: {
  onScan: () => void;
  onPaste: () => void;
  onSample: () => void;
}) {
  return (
    <section
      aria-labelledby="page-title"
      className="flex min-h-[70dvh] flex-col items-center justify-center text-center"
    >
      <Mark className="size-16" />
      <h1
        id="page-title"
        className="mt-6 text-[2.25rem] leading-tight font-semibold tracking-[-0.03em]"
      >
        Use it sooner
      </h1>
      <p className="mt-2 max-w-[28ch] text-ink-2">
        Scan the QR code on your receipt and we will remind you before food runs out of date.
      </p>
      <GlassButton
        variant="primary"
        size="lg"
        icon={ScanLine}
        className="mt-8 w-full max-w-xs"
        onClick={onScan}
      >
        Scan receipt
      </GlassButton>
      <div className="mt-2 flex flex-col items-center">
        <GlassButton variant="text" icon={ClipboardPaste} onClick={onPaste}>
          Paste a receipt link
        </GlassButton>
        <GlassButton variant="text" icon={FlaskConical} onClick={onSample}>
          Try an example receipt
        </GlassButton>
      </div>
      <p className="mt-6 max-w-[32ch] text-[0.875rem] text-ink-3">
        Nothing is sent to us. Your receipt stays on this phone.
      </p>
    </section>
  );
}
