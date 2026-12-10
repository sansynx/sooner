import type { Metadata } from "next";
import { ComfortSettings } from "@/components/comfort";
import { ShopperShell } from "@/components/shopper/shell";
import { LargeTitle } from "@/components/ui/bars";

export const metadata: Metadata = {
  title: "Comfort",
  description: "Text size, weight, spacing, theme and contrast. Saved only on this device.",
};

export default function ComfortPage() {
  return (
    <ShopperShell>
      <LargeTitle title="Comfort" subtitle="Saved only on this device." />
      <ComfortSettings />
    </ShopperShell>
  );
}
