import { getCatalog } from "@/lib/catalog";
import { LuxeHero } from "@/components/luxe/LuxeHero";
import { Collection } from "@/components/luxe/Collection";
import { Story } from "@/components/luxe/Story";
import { Values } from "@/components/luxe/Values";
import { Membership } from "@/components/luxe/Membership";

export default async function HomePage() {
  const products = await getCatalog();
  return (
    <>
      <LuxeHero />
      <Collection products={products} />
      <Story />
      <Values />
      <Membership />
    </>
  );
}
