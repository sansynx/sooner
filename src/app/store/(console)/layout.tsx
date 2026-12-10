import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ConsoleShell } from "@/components/store/shell";
import { requireStore } from "@/server/session";
import { loadState } from "@/server/store-data";

export const metadata: Metadata = { title: "Store console", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  // Route protection: no session or no store membership redirects to sign-in before anything renders.
  const ctx = await requireStore();
  const state = await loadState(ctx, { refresh: true });
  return (
    <ConsoleShell initial={state} user={{ name: ctx.name, email: ctx.email, role: ctx.role }}>
      {children}
    </ConsoleShell>
  );
}
