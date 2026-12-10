"use client";

import { CalendarPlus, Mail } from "lucide-react";
import { GlassButton } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { usePrefs } from "@/hooks/use-prefs";
import { buildEvents, buildIcs, googleCalendarUrl } from "@/lib/ics";
import { effectiveDate, isOpen, type PantryItem } from "@/lib/pantry";

const EMAIL_ENABLED = process.env.NEXT_PUBLIC_EMAIL_ENABLED === "true";

function eventsFor(items: PantryItem[]) {
  const byTxn = new Map<string, PantryItem[]>();
  for (const it of items.filter(isOpen)) byTxn.set(it.txn, [...(byTxn.get(it.txn) ?? []), it]);
  return [...byTxn.entries()]
    .flatMap(([txn, list]) =>
      buildEvents(
        txn,
        list[0]?.region ?? "in",
        list.map((i) => ({ ...i, expiry: effectiveDate(i) })),
      ),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Calendar download, kept inside the summary card. Reminders come from the shopper's own calendar. */
export function CalendarActions({ items, onEmail }: { items: PantryItem[]; onEmail?: () => void }) {
  const [prefs, update] = usePrefs();
  const events = eventsFor(items);
  if (!events.length) return null;
  const download = () => {
    const now = new Date();
    const ics = buildIcs(events, now, Math.floor(now.getTime() / 60000), prefs.remindDays);
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = Object.assign(document.createElement("a"), {
      href: url,
      download: "sooner-reminders.ics",
    });
    a.click();
    URL.revokeObjectURL(url);
  };
  const first = events[0];
  return (
    <div className="mt-4">
      <div className="mb-3 text-left">
        <p className="mb-1 text-[0.8125rem] text-ink-2">Remind me</p>
        <Segmented
          label="Remind me"
          value={String(prefs.remindDays) as "1" | "2" | "3" | "7"}
          onChange={(v) => update({ remindDays: Number(v) as 1 | 2 | 3 | 7 })}
          options={[
            { value: "1", label: "1 day" },
            { value: "2", label: "2 days" },
            { value: "3", label: "3 days" },
            { value: "7", label: "A week" },
          ]}
        />
      </div>
      <GlassButton variant="primary" icon={CalendarPlus} onClick={download} className="w-full">
        Add to my calendar
      </GlassButton>
      {EMAIL_ENABLED && onEmail && (
        <GlassButton icon={Mail} onClick={onEmail} className="mt-2 w-full">
          Email me this
        </GlassButton>
      )}
      <p className="mt-3 text-[0.875rem] text-ink-2">
        Reminders come from your calendar, not from us.
        {first && (
          <>
            {" "}
            <a
              href={googleCalendarUrl(first)}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4"
            >
              Open the first date in Google Calendar
            </a>
          </>
        )}
      </p>
    </div>
  );
}
