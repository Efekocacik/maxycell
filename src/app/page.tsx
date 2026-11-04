import { getCatalog } from "@/lib/catalog";
import { categories } from "@/data/categories";
import { familyTint } from "@/lib/family";
import { IntroLoader } from "@/components/home/IntroLoader";
import { ScrollHero } from "@/components/home/ScrollHero";
import { FamilyChapters, type FamilyChapter } from "@/components/home/FamilyChapters";
import { FeaturedRail } from "@/components/home/FeaturedRail";
import { Manifesto } from "@/components/home/Manifesto";
import { Stats } from "@/components/home/Stats";
import { TrustPromise } from "@/components/home/TrustPromise";
import { formatPrice } from "@/lib/format";
import { ShopCta } from "@/components/home/ShopCta";
import { Membership } from "@/components/home/Membership";
import { DealerBand } from "@/components/home/DealerBand";
import { company, isRealValue } from "@/data/company";

// Prices, stock and the model count come from the store. Without this the page was a one-year static copy: it kept
// selling models that had sold out. Rebuilt at most every 5 minutes (also when the build had no store connection).
export const revalidate = 300;

/** Hero image of each family chapter. */
const FAMILY_IMAGE = { "lityum-dugme": "cr2450", "alkalin-dugme": "ag10", "ozel-alkalin": "4lr44" } as const;

export default async function HomePage() {
  const products = await getCatalog();

  const families: FamilyChapter[] = categories.map((c) => {
    const inFamily = products.filter((p) => p.category === c.slug);
    return {
      slug: c.slug,
      name: c.name,
      voltage: c.voltage,
      tagline: c.tagline,
      description: c.description,
      image: `/products/${FAMILY_IMAGE[c.slug]}/front-cut-lg.webp`,
      tint: familyTint[c.slug].hex,
      count: inFamily.length,
      // Models without a store product carry placeholder prices: they must not set the "from" price.
      from: Math.min(...(inFamily.some((p) => !p.comingSoon) ? inFamily.filter((p) => !p.comingSoon) : inFamily).map((p) => p.price)),
      models: inFamily.map((p) => ({ slug: p.slug, model: p.model })),
    };
  });

  // The rail shows models that exist in the store; FeaturedRail puts the ones in stock first.
  const featured = products.filter((p) => p.featured && !p.comingSoon).slice(0, 8);
  const sample = products.find((p) => p.slug === "cr2032");

  return (
    <>
      <IntroLoader />
      <ScrollHero />
      <FamilyChapters families={families} />
      <FeaturedRail products={featured} total={products.length} />
      <Manifesto />
      <Stats />
      <TrustPromise sampleAmount={sample ? formatPrice(sample.price) : undefined} sampleCaption={sample ? `${sample.model} · ${sample.packSize}'LI` : undefined} />
      <ShopCta />
      <DealerBand />
      <Membership optOutEmail={isRealValue(company.email) ? company.email : undefined} />
    </>
  );
}
