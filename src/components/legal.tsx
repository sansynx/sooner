import type { ReactNode } from "react";
import { ShopperShell } from "@/components/shopper/shell";
import { LargeTitle } from "@/components/ui/bars";
import { EFFECTIVE } from "@/server/site";

export function LegalPage({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <ShopperShell>
      <LargeTitle title={title} subtitle={`Effective ${EFFECTIVE}`} />
      <aside aria-label="Summary" className="mt-4 border-y border-line py-5">
        <h2 className="mb-1 text-[1.0625rem] font-semibold">In plain words</h2>
        <p>{summary}</p>
      </aside>
      <div className="mt-6 space-y-4 [&_h2]:mt-8 [&_h2]:text-[1.5rem] [&_h2]:font-bold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6">
        {children}
      </div>
    </ShopperShell>
  );
}
