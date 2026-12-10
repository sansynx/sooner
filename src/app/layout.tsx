import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { PREFS_SCRIPT } from "@/lib/prefs-script";
import { SITE_URL } from "@/server/site";
import "@/styles/globals.css";

const JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Sooner",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  description:
    "Batch-level expiry tracking and a rescue shelf for grocers, with a zero-retention receipt QR that puts use-by reminders in the shopper's own calendar.",
  url: SITE_URL,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  license: "https://opensource.org/licenses/MIT",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Sooner",
    title: "Sooner: sell it sooner, use it sooner",
    description:
      "Expiry tracking for grocers. Receipt reminders that never leave the shopper's phone.",
    url: "/",
  },
  appleWebApp: { capable: true, title: "Sooner", statusBarStyle: "black-translucent" },
  twitter: { card: "summary_large_image", title: "Sooner: sell it sooner, use it sooner" },
  title: { default: "Sooner: sell it sooner, use it sooner", template: "%s | Sooner" },
  description:
    "Sooner helps grocers sell near-expiry stock before it is worthless, and puts use-by reminders in the shopper's own calendar from a signed receipt QR. Nothing about the shopper is stored.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#0A0A0B",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static, hashed pre-paint script */}
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static JSON-LD built from constants */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON_LD }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
