"use client";

import { CalendarClock, ScanLine, SlidersHorizontal, Tag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { cn } from "@/components/ui/cn";
import { Icon } from "@/components/ui/icon";
import { type Tab, TabBar } from "@/components/ui/tab-bar";
import { ToastProvider } from "@/components/ui/toast";

const TABS: Tab[] = [
  { id: "pantry", label: "Pantry", icon: CalendarClock, href: "/shop" },
  { id: "scan", label: "Scan", icon: ScanLine, href: "/shop?scan=1" },
  { id: "deals", label: "Deals", icon: Tag, href: "/deals/store" },
  { id: "comfort", label: "Comfort", icon: SlidersHorizontal, href: "/comfort" },
];

function activeTab(path: string): string {
  if (path === "/shop" || path === "/b") return "pantry";
  if (path.startsWith("/deals")) return "deals";
  if (path === "/comfort") return "comfort";
  return "";
}

/** Page frame for every shopper screen: flat content, floating tab bar. */
export function ShopperShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <ToastProvider>
      <div vaul-drawer-wrapper="" data-shopper="" className="min-h-dvh bg-bg">
        <header className="sticky top-3 z-30 mx-auto mt-3 hidden max-w-[64rem] px-6 md:block print:hidden">
          <div className="glass flex min-h-16 items-center justify-between gap-6 rounded-[2rem] py-2 pr-2 pl-5">
            <Link href="/" aria-label="Sooner home">
              <Wordmark />
            </Link>
            <nav aria-label="Shopper" className="flex items-center gap-1">
              {TABS.map((t) => {
                const on = t.id === activeTab(path);
                return (
                  <Link
                    key={t.id}
                    href={t.href ?? "/shop"}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "press inline-flex min-h-12 items-center gap-2 rounded-chip px-4 text-[0.9375rem] font-semibold",
                      on ? "bg-s3 text-gold" : "text-ink",
                    )}
                  >
                    <Icon icon={t.icon} className="size-5" />
                    {t.label}
                  </Link>
                );
              })}
              <Link
                href="/store/sign-in"
                className="press ml-2 inline-flex min-h-12 items-center rounded-chip bg-s2 px-4 text-[0.9375rem] font-semibold"
              >
                For stores
              </Link>
            </nav>
          </div>
        </header>
        <div className="mx-auto min-h-dvh max-w-[40rem] px-4 pb-40 min-[430px]:px-5 md:max-w-[64rem] md:px-6 md:pb-16 lg:px-8">
          <main>{children}</main>
          <footer className="mt-10 flex flex-wrap justify-center gap-x-6 border-t border-line pt-2 text-[0.9375rem] text-ink-2">
            <Link
              href="/privacy"
              className="inline-flex min-h-12 items-center underline underline-offset-4"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-12 items-center underline underline-offset-4"
            >
              Terms
            </Link>
            <Link
              href="/store/sign-in"
              className="inline-flex min-h-12 items-center underline underline-offset-4"
            >
              For stores
            </Link>
          </footer>
        </div>
        <div className="md:hidden">
          <TabBar tabs={TABS} active={activeTab(path)} />
        </div>
      </div>
    </ToastProvider>
  );
}
