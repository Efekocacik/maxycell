import type { Metadata } from "next";
import { ProductExplorer } from "@/components/ProductExplorer";
import { Reveal } from "@/components/Reveal";
import { getCatalog } from "@/lib/catalog";
import { countModels, countSets } from "@/lib/packs";

export const metadata: Metadata = {
  title: "Tüm Ürünler",
  description: "Maxycell lityum CR, alkalin AG ve özel boy pillerin tamamı. Pil koduna göre arayın, kapıda ödeyin.",
};

// Stock and prices come from the store: rebuild at most every minute (also when the build had no store connection).
export const revalidate = 60; // = STORE_REVALIDATE_SECONDS (must be a literal)

export default async function ProductsPage() {
  const products = await getCatalog();
  const sets = countSets(products);
  return (
    <div className="container-x pb-24 pt-10 sm:pt-16">
      <Reveal>
        <p className="label-mono">Mağaza</p>
        <h1 className="display mt-4 text-[clamp(2.8rem,8vw,7rem)]">Tüm ürünler.</h1>
        <p className="mt-5 max-w-xl text-lg text-ink-2">{countModels(products)} model{sets > 0 && ` ve ${sets} karışık set`}, üç kimya ailesi. Eşdeğer kodlarla da arayabilirsiniz: LR44, A23, DL2032.</p>
      </Reveal>
      <div className="mt-12">
        <ProductExplorer products={products} />
      </div>
    </div>
  );
}
