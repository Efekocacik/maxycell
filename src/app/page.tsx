import { getCatalog } from "@/lib/catalog";
import { LiquidBackdrop } from "@/components/luxe/LiquidBackdrop";
import { LuxeHero } from "@/components/luxe/LuxeHero";
import { Showcase } from "@/components/luxe/Showcase";
import { Story } from "@/components/luxe/Story";
import { Values } from "@/components/luxe/Values";
import { Collection } from "@/components/luxe/Collection";
import { Membership } from "@/components/luxe/Membership";

/** Models shown on the showcase wheel, three per family. */
const WHEEL = ["cr2032", "cr2450", "cr2025", "ag13", "ag10", "ag6", "23a", "4lr44", "lr1"];

export default async function HomePage() {
  const products = await getCatalog();
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const wheel = WHEEL.map((slug) => bySlug.get(slug)!)
    .filter(Boolean)
    .map((p) => ({ title: `${p.model} · ${p.voltage}`, image: `/showcase/${p.slug}.webp`, href: `/urunler/${p.slug}` }));
  const featured = products.filter((p) => p.featured).slice(0, 8);

  return (
    <div className="relative bg-night text-white">
      <LiquidBackdrop />
      <div className="relative">
        <LuxeHero />
        <Showcase items={wheel} />
        <Story />
        <Values />
        <Collection products={featured} />
        <Membership />
      </div>
    </div>
  );
}
