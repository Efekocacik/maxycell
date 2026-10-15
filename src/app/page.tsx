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
      from: Math.min(...inFamily.map((p) => p.price)),
      models: inFamily.map((p) => ({ slug: p.slug, model: p.model })),
    };
  });

  const featured = products.filter((p) => p.featured).slice(0, 8);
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
      <Membership />
    </>
  );
}
