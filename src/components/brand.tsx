import { cn } from "@/components/ui/cn";

/**
 * A countdown ring: a champagne arc closing on a bright dot, on obsidian. The same drawing
 * as the favicon (app/icon.svg) so the product and the tab agree.
 */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8", className)}>
      <rect width="32" height="32" rx="9" fill="var(--s1)" />
      <rect
        x="0.5"
        y="0.5"
        width="31"
        height="31"
        rx="8.5"
        fill="none"
        stroke="var(--line-strong)"
      />
      <circle
        cx="16"
        cy="16"
        r="8.5"
        fill="none"
        stroke="var(--gold)"
        strokeOpacity="0.22"
        strokeWidth="3"
      />
      <circle
        cx="16"
        cy="16"
        r="8.5"
        fill="none"
        stroke="var(--gold)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="40.06 53.41"
        transform="rotate(-90 16 16)"
      />
      <circle cx="7.5" cy="16" r="2.6" fill="var(--gold)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 text-[1.125rem] font-semibold tracking-[-0.02em]">
      <Mark className="size-7" />
      Sooner
    </span>
  );
}
