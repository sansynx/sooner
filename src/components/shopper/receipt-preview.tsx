"use client";

import { AlertTriangle, BadgeCheck, Save } from "lucide-react";
import { LargeTitle } from "@/components/ui/bars";
import { GlassButton } from "@/components/ui/button";
import { chipLabel, countdownLabel, URGENCY_STYLE, urgencyOf } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icon";
import { InsetList, ListRow } from "@/components/ui/list";
import { diffDays, formatLong, formatShort } from "@/lib/dates";
import type { Preview } from "@/lib/receipt-import";

const WARNING: Record<Exclude<Preview["trust"], "verified" | "sample">, string> = {
  unknown_key:
    "We could not check who made this receipt. It may be from a store we do not know, or your phone is offline. You can still save it, and we will check again later.",
  revoked:
    "This store has withdrawn the key that signed this receipt. Treat the dates with care. You can still save it.",
  invalid_signature:
    "This receipt does not match its signature, so it may have been changed. Check the dates against your products before relying on them.",
};

/** Styled like a Wallet pass: a solid card, then the items, then one prominent button. */
export function ReceiptPreview({
  preview,
  today,
  onSave,
  saving,
}: {
  preview: Preview;
  today: string;
  onSave: () => void;
  saving: boolean;
}) {
  const { basket } = preview.decoded;
  const warning = preview.trust in WARNING ? WARNING[preview.trust as keyof typeof WARNING] : null;
  const good = preview.trust === "verified" || preview.trust === "sample";
  return (
    <section aria-labelledby="page-title">
      <LargeTitle title="Your receipt" />
      <div className="mt-4 rounded-widget bg-s1 p-5">
        <p className="text-[1.0625rem] font-semibold">{preview.storeName}</p>
        <p className="mt-2 flex items-center gap-2 font-semibold text-gold">
          <Icon icon={good ? BadgeCheck : AlertTriangle} />
          {preview.trust === "sample"
            ? "Example receipt, made on this phone"
            : good
              ? "Verified"
              : "Not verified"}
        </p>
        <p className="mt-2 text-ink-2">
          {basket.items.length} {basket.items.length === 1 ? "item" : "items"} to track · bought{" "}
          {formatLong(basket.date)}
          {basket.part[1] > 1 && ` · code ${basket.part[0]} of ${basket.part[1]}`}
        </p>
      </div>
      {warning && (
        <p role="alert" className="mt-4 rounded-card bg-gold-tint p-4 text-gold">
          {warning}
        </p>
      )}
      <InsetList title="Items on this receipt">
        {basket.items.map((it) => {
          const days = diffDays(today, it.expiry);
          const u = urgencyOf(days);
          return (
            <ListRow
              key={`${it.name}-${it.expiry}-${it.batch ?? ""}`}
              icon={URGENCY_STYLE[u].icon}
              tone={URGENCY_STYLE[u].chip}
              title={
                <>
                  {it.name}
                  {it.qty > 1 && <span className="text-ink-2"> ×{it.qty}</span>}
                </>
              }
              subtitle={`${formatShort(it.expiry)} · ${chipLabel(days)}`}
              trailing={<span className="num text-[1.0625rem]">{countdownLabel(days)}</span>}
              strike={u === "past"}
            />
          );
        })}
      </InsetList>
      <GlassButton
        variant="primary"
        icon={Save}
        onClick={onSave}
        disabled={saving}
        className="mt-6 w-full"
      >
        Save to my pantry
      </GlassButton>
      <p className="mt-3 text-ink-2">Saved on this phone only. Nothing is sent to us.</p>
    </section>
  );
}
