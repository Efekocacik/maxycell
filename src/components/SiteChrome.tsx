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

/**
 * Everything a storefront page wears around its content: the intro boot script, the organisation JSON-LD, the header,
 * footer, cart drawer and toasts. Used by the (site) route group layout and by the root not-found page (an unknown
 * address is a storefront 404). The owner area (/yonetim) has its own shell and never renders this.
 */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* First thing in <body>: runs before anything paints, so the home page never flashes before the loader covers it. */}
      <script dangerouslySetInnerHTML={{ __html: INTRO_BOOT }} />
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
    </>
  );
}
