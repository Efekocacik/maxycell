import { getCatalog } from "@/lib/catalog";
import { LiquidBackdrop } from "@/components/luxe/LiquidBackdrop";
import { LuxeHero } from "@/components/luxe/LuxeHero";
import { CollectionExplorer } from "@/components/luxe/CollectionExplorer";
import { Story } from "@/components/luxe/Story";
import { Values } from "@/components/luxe/Values";
import { Membership } from "@/components/luxe/Membership";

export default async function HomePage() {
  const products = await getCatalog();

  return (
    <div className="relative bg-night text-white">
      <LiquidBackdrop />
      <div className="relative">
        <LuxeHero />
        <CollectionExplorer products={products} />
        <Story />
        <Values />
        <Membership />
      </div>
    </div>
  );
}
