import type { Metadata } from "next";
import { ReceiptFromLink } from "@/components/shopper/receipt-from-link";
import { ShopperShell } from "@/components/shopper/shell";

export const metadata: Metadata = {
  title: "Your receipt",
  description:
    "Open a Sooner receipt link. The receipt is read on your phone and never sent to a server.",
  robots: { index: false },
};

export default function ReceiptPage() {
  return (
    <ShopperShell>
      <ReceiptFromLink />
    </ShopperShell>
  );
}
