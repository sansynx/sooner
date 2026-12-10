import type { Metadata } from "next";
import { ShopperHome } from "@/components/shopper/home";
import { ShopperShell } from "@/components/shopper/shell";

export const metadata: Metadata = { title: "My pantry", alternates: { canonical: "/shop" } };

export default function Shop() {
  return (
    <ShopperShell>
      <ShopperHome />
    </ShopperShell>
  );
}
