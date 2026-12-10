"use client";

import {
  BarChart3,
  Boxes,
  Ellipsis,
  LayoutDashboard,
  LogOut,
  PackagePlus,
  Receipt,
  Rows3,
  Search,
  Settings,
  SlidersHorizontal,
  Tag,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { Mark } from "@/components/brand";
import { ComfortSettings } from "@/components/comfort";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { type Command as Cmd, CommandPalette } from "@/components/ui/command-palette";
import { Icon } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { type Tab, TabBar } from "@/components/ui/tab-bar";
import { ToastProvider } from "@/components/ui/toast";
import { usePrefs } from "@/hooks/use-prefs";
import { authClient } from "@/lib/auth-client";
import { formatLong, todayIn } from "@/lib/dates";
import type { StoreState } from "@/lib/engine/state";
import { type ConsoleUser, StoreProvider, useStore } from "./provider";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "S";

const NAV = [
  { href: "/store", label: "Today", icon: LayoutDashboard },
  { href: "/store/receiving", label: "Receiving", icon: PackagePlus },
  { href: "/store/stock", label: "Stock", icon: Boxes },
  { href: "/store/rescue", label: "Rescue shelf", icon: Tag },
  { href: "/store/till", label: "Till", icon: Receipt },
  { href: "/store/reports", label: "Reports", icon: BarChart3 },
  { href: "/store/settings", label: "Settings", icon: Settings },
];

export function ConsoleShell({
  children,
  initial,
  user,
}: {
  children: ReactNode;
  initial: StoreState;
  user: ConsoleUser;
}) {
  return (
    <ToastProvider>
      <StoreProvider initial={initial} user={user}>
        <Frame>{children}</Frame>
      </StoreProvider>
    </ToastProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { state, user } = useStore();
  const [prefs, update] = usePrefs();
  const [palette, setPalette] = useState(false);
  const [comfort, setComfort] = useState(false);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(true);
      }
      const n = Number(e.key);
      if (e.altKey && n >= 1 && n <= NAV.length) {
        e.preventDefault();
        router.push(NAV[n - 1]?.href ?? "/store");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const commands: Cmd[] = [
    ...NAV.map((n, i) => ({
      id: n.href,
      label: n.label,
      group: "Go to",
      icon: n.icon,
      hint: `Alt ${i + 1}`,
      run: () => router.push(n.href),
    })),
    {
      id: "comfort",
      label: "Comfort settings",
      group: "Actions",
      icon: SlidersHorizontal,
      run: () => setComfort(true),
    },
  ];
  const primary = NAV.slice(0, 4);
  const tabs: Tab[] = [
    ...primary.map((n) => ({
      id: n.href,
      label: n.label.replace(" shelf", ""),
      icon: n.icon,
      href: n.href,
    })),
    { id: "more", label: "More", icon: Ellipsis, onSelect: () => setMore(true) },
  ];
  const compact = prefs.density === "compact";
  const here = NAV.find((n) => n.href === path) ?? NAV[0];
  const date = formatLong(todayIn(state.store.timezone, new Date()));

  return (
    <div vaul-drawer-wrapper="" className="min-h-dvh print:bg-white">
      <aside
        aria-label="Store"
        className={cn(
          "glass fixed top-3 bottom-3 left-3 z-40 hidden w-[4.5rem] flex-col items-stretch rounded-rail p-2 md:flex print:hidden",
        )}
      >
        <Link
          href="/store"
          aria-label="Sooner store console"
          className="mb-2 flex min-h-12 items-center gap-3 px-2"
        >
          <Mark className="size-8 shrink-0" />
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((n, i) => {
            const on = path === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                aria-label={n.label}
                className={cn(
                  "press group relative flex min-h-11 items-center gap-3 rounded-chip px-3.5 text-ink-2 hover:text-ink",
                  on && "bg-s3 text-ink",
                )}
              >
                <Icon icon={n.icon} className="size-5" />
                {on && (
                  <span
                    aria-hidden
                    className="absolute top-1/2 right-2.5 size-1.5 -translate-y-1/2 rounded-full bg-gold"
                  />
                )}
                {
                  <span className="glass pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-y-1/2 rounded-chip px-3 py-1.5 text-[0.8125rem] font-medium whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    {n.label} <kbd className="ml-2 font-mono text-ink-2">Alt {i + 1}</kbd>
                  </span>
                }
              </Link>
            );
          })}
        </nav>
        <div className="mt-2 flex flex-col gap-1">
          <div className="flex min-h-11 items-center gap-3 rounded-chip px-2">
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-full bg-s3 text-[0.8125rem] font-semibold text-gold"
            >
              {initials(state.store.name)}
            </span>
          </div>
        </div>
      </aside>

      <div className="px-4 pt-4 pb-40 md:pr-6 md:pb-10 md:pl-[6rem] print:p-0">
        <header className="mx-auto flex min-h-14 max-w-[110rem] flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-4 print:hidden">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em]">
                {here?.label}
              </h1>
            </div>
            <p className="text-[0.8125rem] font-medium text-ink-2">
              {state.store.name} · {date} ·{" "}
              <span data-testid="whoami">
                {user.name}, {user.role}
              </span>
            </p>
          </div>
          <div className="glass flex max-w-full flex-wrap items-center gap-1 rounded-chip p-1">
            <button
              type="button"
              onClick={() => setPalette(true)}
              aria-label="Search and commands"
              className="press flex min-h-11 items-center gap-2 rounded-chip bg-s2 px-3.5 text-ink-2 hover:bg-s3 lg:w-72"
            >
              <Icon icon={Search} />
              <span className="hidden flex-1 text-left text-[0.9375rem] lg:inline">Search</span>
              <kbd className="hidden font-mono text-[0.8125rem] lg:inline">Ctrl K</kbd>
            </button>
            <IconButton
              icon={Rows3}
              label={compact ? "Comfortable rows" : "Compact rows"}
              aria-pressed={compact}
              onClick={() => update({ density: compact ? "comfortable" : "compact" })}
            />
            <IconButton
              icon={SlidersHorizontal}
              label="Comfort settings"
              onClick={() => setComfort(true)}
            />
            <IconButton
              icon={LogOut}
              label="Sign out"
              onClick={async () => {
                await authClient.signOut();
                router.push("/store/sign-in");
                router.refresh();
              }}
            />
          </div>
        </header>
        <main className="mx-auto max-w-[110rem]">{children}</main>
      </div>

      <div className="md:hidden">
        <TabBar
          tabs={tabs}
          active={primary.find((n) => n.href === path)?.href ?? "more"}
          label="Store"
        />
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={commands} />
      <Sheet open={comfort} onClose={() => setComfort(false)} title="Comfort" side="right">
        <ComfortSettings showDensity />
      </Sheet>
      <Sheet open={more} onClose={() => setMore(false)} title="More">
        <nav aria-label="More" className="flex flex-col gap-2">
          {NAV.slice(4).map((n) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setMore(false)}
              className="press flex min-h-14 items-center gap-3 border-b border-line px-1 font-semibold"
            >
              <Icon icon={n.icon} />
              {n.label}
            </Link>
          ))}
        </nav>
      </Sheet>
    </div>
  );
}
