import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { SITE_URL } from "@/lib/site";
import { DISPATCH_SHORT } from "@/lib/shipping";

const siteUrl = SITE_URL;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Maxycell · New York'tan Zarif Güç · Lityum ve Alkalin Piller",
    template: "%s · Maxycell",
  },
  description:
    `Maxycell New York; CR lityum düğme piller, AG alkalin düğme piller ve 23A, 27A, 4LR44, LR1 özel boy alkalin piller. Kapıda ödeme. ${DISPATCH_SHORT}.`,
  keywords: ["düğme pil", "CR2032", "AG13", "LR44", "23A pil", "lityum pil", "alkalin pil", "maxycell"],
  applicationName: "Maxycell",
  // Every page names itself as its canonical address (resolved against metadataBase), so www and any tracking
  // parameters collapse into one result in search.
  alternates: { canonical: "./" },
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: "Maxycell",
    title: "Maxycell · Uzun Ömürlü Düğme Piller",
    description: `Lityum ve alkalin düğme pillerde New York tasarımı, Türkiye'de kapıda ödeme. ${DISPATCH_SHORT}.`,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Maxycell lityum ve alkalin düğme piller" }],
  },
  twitter: { card: "summary_large_image", title: "Maxycell · Uzun Ömürlü Düğme Piller", images: ["/og-image.png"] },
  // Google Search Console: paste the token from "HTML tag" verification into NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION.
  verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
};

export const viewport: Viewport = {
  themeColor: "#f7f7f3",
  width: "device-width",
  initialScale: 1,
};

/**
 * The document shell every page shares: <html>, fonts, global styles, site-wide metadata. What a page wears around its
 * content lives one level down: the storefront's header, footer, cart and intro in app/(site)/layout.tsx (SiteChrome),
 * the owner panel's own shell in app/yonetim/. Keep store chrome out of here, or it shows up in the owner panel.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the storefront's boot script (SiteChrome) may add data-intro / data-tone to <html> before React hydrates.
    <html lang="tr" data-scroll-behavior="smooth" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
