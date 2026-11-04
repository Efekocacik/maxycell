import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CartDrawer } from "@/components/CartDrawer";
import { Toaster } from "@/components/Toaster";
import { CartHydrator } from "@/components/CartHydrator";
import { MotionProvider } from "@/components/MotionProvider";
import { FlyToCart } from "@/components/FlyToCart";
import { ViewTransitions } from "@/components/ViewTransitions";
import { MainShell } from "@/components/MainShell";
import { SITE_URL } from "@/lib/site";
import { INTRO_BOOT } from "@/lib/intro";
import { company, isRealValue } from "@/data/company";
import { jsonLd } from "@/lib/jsonld";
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

/** Who the site is, for search engines: the organisation and the website. Real company details only: placeholders are skipped. */
const orgJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "Maxycell",
      url: siteUrl,
      logo: `${siteUrl}/og-image.png`,
      description: `Lityum CR, alkalin AG ve özel boy düğme piller. Kapıda ödeme. ${DISPATCH_SHORT}.`,
      areaServed: "TR",
      ...(isRealValue(company.legalName) ? { legalName: company.legalName } : {}),
      ...(isRealValue(company.email) ? { email: company.email } : {}),
      ...(isRealValue(company.phone) ? { telephone: company.phone } : {}),
      ...(isRealValue(company.address) ? { address: { "@type": "PostalAddress", streetAddress: company.address, addressCountry: "TR" } } : {}),
      ...(isRealValue(company.taxNo) ? { taxID: company.taxNo } : {}),
    },
    { "@type": "WebSite", "@id": `${siteUrl}/#website`, url: siteUrl, name: "Maxycell", inLanguage: "tr-TR", publisher: { "@id": `${siteUrl}/#organization` } },
  ],
};

export const viewport: Viewport = {
  themeColor: "#f7f7f3",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the boot script below may add data-intro to <html> before React hydrates.
    <html lang="tr" data-scroll-behavior="smooth" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_BOOT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <MotionProvider>
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(orgJsonLd) }} />
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-black">
            İçeriğe geç
          </a>
          <CartHydrator />
          <ViewTransitions />
          <Header />
          <MainShell>{children}</MainShell>
          <Footer />
          <CartDrawer />
          <FlyToCart />
          <Toaster />
        </MotionProvider>
      </body>
    </html>
  );
}
