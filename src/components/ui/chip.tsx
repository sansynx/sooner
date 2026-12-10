import { AlertTriangle, Ban, Check, Clock, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Icon } from "@/components/ui/icon";

export type Urgency = "fine" | "soon" | "today" | "past";

export const URGENCY_STYLE: Record<Urgency, { icon: LucideIcon; chip: string }> = {
  fine: { icon: Check, chip: "bg-silver-tint text-silver" },
  soon: { icon: Clock, chip: "bg-soon-tint text-soon" },
  today: { icon: AlertTriangle, chip: "bg-rose-tint text-rose" },
  past: { icon: Ban, chip: "bg-s2 text-ink-3" },
};

/** Status is never colour alone: capsule, icon and words. */
export function StatusChip({ urgency, children }: { urgency: Urgency; children: string }) {
  const { icon, chip } = URGENCY_STYLE[urgency];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-[0.8125rem] font-semibold whitespace-nowrap",
        chip,
      )}
    >
      <Icon icon={icon} />
      {children}
    </span>
  );
}

export function urgencyOf(daysLeft: number): Urgency {
  if (daysLeft < 0) return "past";
  if (daysLeft <= 1) return "today";
  if (daysLeft <= 3) return "soon";
  return "fine";
}

export function chipLabel(daysLeft: number): string {
  if (daysLeft < 0) return "Past date";
  if (daysLeft <= 1) return "Use today";
  if (daysLeft <= 3) return `In ${daysLeft} days`;
  return "Fine";
}

export function countdownLabel(daysLeft: number): string {
  if (daysLeft < 0) return "Past date";
  if (daysLeft === 0) return "Today";
  if (daysLeft === 1) return "Tomorrow";
  return `${daysLeft} days`;
}

export function daysText(daysLeft: number): string {
  if (daysLeft < 0) return "Past date";
  if (daysLeft === 0) return "Today";
  return `${daysLeft} ${daysLeft === 1 ? "day" : "days"}`;
}
