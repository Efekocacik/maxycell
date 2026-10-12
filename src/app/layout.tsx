import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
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

// Fonts are self-hosted (geist package + woff2 files in src/fonts) so builds never call Google Fonts.
const cormorant = localFont({
  variable: "--font-cormorant",
  display: "swap",
  src: [
    { path: "../fonts/cormorant-normal-latin.woff2", weight: "400 600", style: "normal" },
    { path: "../fonts/cormorant-normal-latin-ext.woff2", weight: "400 600", style: "normal" },
    { path: "../fonts/cormorant-italic-latin.woff2", weight: "400 600", style: "italic" },
    { path: "../fonts/cormorant-italic-latin-ext.woff2", weight: "400 600", style: "italic" },
  ],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.maxycell.com.tr";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Maxycell · New York'tan Zarif Güç · Lityum ve Alkalin Piller",
    template: "%s · Maxycell",
  },
  description:
    "Maxycell New York; CR lityum düğme piller, AG alkalin düğme piller ve 23A, 27A, 4LR44, LR1 özel boy alkalin piller. Kapıda ödeme, hızlı kargo.",
  keywords: ["düğme pil", "CR2032", "AG13", "LR44", "23A pil", "lityum pil", "alkalin pil", "maxycell"],
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: "Maxycell",
    title: "Maxycell · Uzun Ömürlü Düğme Piller",
    description: "Lityum ve alkalin düğme pillerde New York tasarımı, Türkiye'de kapıda ödeme.",
  },
};

export const viewport: Viewport = {
  themeColor: "#1567e6",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" data-scroll-behavior="smooth" className={`${GeistSans.variable} ${GeistMono.variable} ${cormorant.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <MotionProvider>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-black">
            İçeriğe geç
          </a>
          <CartHydrator />
          <Header />
          <main id="main" className="flex-1">{children}</main>
          <Footer />
          <CartDrawer />
          <FlyToCart />
          <Toaster />
        </MotionProvider>
      </body>
    </html>
  );
}
