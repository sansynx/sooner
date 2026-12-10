"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

/**
 * Large title that collapses into a 44px floating glass bar once it scrolls away.
 * The sentinel under the title tells us when that happens.
 */
export function LargeTitle({
  title,
  subtitle,
  actions,
  id = "page-title",
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  id?: string;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setCollapsed(!e?.isIntersecting), {
      rootMargin: "-48px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <div
        aria-hidden={!collapsed}
        className="glass pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+0.5rem)] z-40 mx-auto flex h-11 max-w-[40rem] items-center justify-center rounded-chip px-4 font-semibold opacity-0 transition-opacity duration-300 data-[on=true]:opacity-100"
        data-on={collapsed}
      >
        {title}
      </div>
      <header className="pt-[calc(env(safe-area-inset-top)+3.25rem)]">
        <div className="flex items-end justify-between gap-3">
          <h1 id={id} className="text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.02em]">
            {title}
          </h1>
          {actions}
        </div>
        {subtitle && <p className="mt-1 text-[0.8125rem] font-medium text-ink-2">{subtitle}</p>}
        <div ref={sentinel} className="h-px" />
      </header>
    </>
  );
}
