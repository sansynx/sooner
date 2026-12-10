"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { LargeTitle } from "@/components/ui/bars";
import { GlassButton } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useReceiptFlow } from "@/hooks/use-receipt-flow";
import { ReceiptPreview } from "./receipt-preview";

/** /b#payload: the part after # never leaves the phone. */
export function ReceiptFromLink() {
  const router = useRouter();
  const notify = useToast();
  const flow = useReceiptFlow(
    useCallback(
      (m: string) => {
        notify(m);
        router.push("/shop");
      },
      [notify, router],
    ),
  );
  const [started, setStarted] = useState(false);
  const { load } = flow;

  useEffect(() => {
    if (started) return;
    setStarted(true);
    const hash = window.location.hash.slice(1);
    if (hash) void load(hash);
  }, [started, load]);

  if (flow.error) {
    return (
      <section>
        <LargeTitle title="We could not read this receipt" />
        <p role="alert" className="mt-3">
          {flow.error}
        </p>
        <GlassButton variant="primary" className="mt-5 w-full" onClick={() => router.push("/shop")}>
          Go to my pantry
        </GlassButton>
      </section>
    );
  }
  if (!flow.preview || !flow.today) {
    return (
      <section>
        <LargeTitle title="Opening your receipt…" />
        <p className="mt-3 text-ink-2">
          If nothing appears, the link may be incomplete. Go to your pantry and paste it there.
        </p>
        <GlassButton className="mt-5 w-full" onClick={() => router.push("/shop")}>
          Go to my pantry
        </GlassButton>
      </section>
    );
  }
  return (
    <ReceiptPreview
      preview={flow.preview}
      today={flow.today}
      onSave={flow.save}
      saving={flow.saving}
    />
  );
}
