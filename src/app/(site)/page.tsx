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
import { countListedModels, countModels, modelFromPrice, modelListed, withSuffix } from "@/lib/packs";

// Prices, stock and the model count come from the store. Without this the page was a one-year static copy: it kept
// selling models that had sold out. Rebuilt at most every minute (also when the build had no store connection).
export const revalidate = 60; // = STORE_REVALIDATE_SECONDS (must be a literal)

/** Hero image of each family chapter. */
const FAMILY_IMAGE = { "lityum-dugme": "cr2450", "alkalin-dugme": "ag10", "ozel-alkalin": "4lr44" } as const;

export default async function HomePage() {
  // One entry per model (its single card), packs summarised in `packInfo`.
  const products = await getCatalog();
  // Marketing figures count the models the store sells (a "Yakında" model is not one you can order): one figure for
  // the whole page, hero to shop panel.
  const models = countListedModels(products);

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
      count: countModels(inFamily),
      // Models without a store product carry placeholder prices: they must not set the "from" price.
      from: Math.min(...(inFamily.some(modelListed) ? inFamily.filter(modelListed) : inFamily).map(modelFromPrice)),
      models: inFamily.map((p) => ({ slug: p.slug, model: p.model })),
    };
  });

  // The rail shows models that exist in the store; FeaturedRail puts the ones in stock first.
  const featured = products.filter((p) => p.featured && modelListed(p)).slice(0, 8);
  const sample = products.find((p) => p.slug === "cr2032");

  return (
    <>
      <IntroLoader />
      <ScrollHero models={models} />
      <FamilyChapters families={families} />
      <FeaturedRail products={featured} total={models} />
      <Manifesto />
      <Stats models={models} />
      <TrustPromise sampleAmount={sample ? formatPrice(sample.price) : undefined} sampleCaption={sample ? `${sample.model} · ${withSuffix(sample.packSize).toLocaleUpperCase("tr")}` : undefined} />
      <ShopCta models={models} families={categories.length} />
      <DealerBand />
      <Membership optOutEmail={isRealValue(company.email) ? company.email : undefined} />
    </>
  );
}
