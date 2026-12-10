"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/components/ui/cn";
import { Icon } from "@/components/ui/icon";

export type Tab = {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  onSelect?: () => void;
};

/** Floating glass tab bar. Icons only while scrolling down; labels return when scrolling up. */
export function TabBar({
  tabs,
  active,
  label = "Main",
}: {
  tabs: Tab[];
  active: string;
  label?: string;
}) {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) > 8) setCompact(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <nav
      aria-label={label}
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-40 flex justify-center px-3 print:hidden"
    >
      <div
        role="tablist"
        className="glass pointer-events-auto flex min-h-16 w-[min(92vw,28rem)] flex-wrap items-stretch gap-1 rounded-[2rem] p-1.5"
      >
        {tabs.map((t) => {
          const on = t.id === active;
          const cls = cn(
            "press flex min-h-[3.25rem] min-w-[3.5rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-chip px-1 text-[0.75rem] font-semibold whitespace-nowrap",
            on ? "bg-s3 text-gold" : "text-ink",
          );
          const inner = (
            <>
              <Icon icon={t.icon} className="size-6" />
              <span className={cn(compact && "sr-only")}>{t.label}</span>
            </>
          );
          return t.href ? (
            <Link
              key={t.id}
              href={t.href}
              role="tab"
              aria-selected={on}
              aria-current={on ? "page" : undefined}
              className={cls}
            >
              {inner}
            </Link>
          ) : (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={t.onSelect}
              className={cls}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
