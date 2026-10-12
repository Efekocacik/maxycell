import type { Metadata } from "next";
import { ProductExplorer } from "@/components/ProductExplorer";
import { getCatalog } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Tüm Ürünler",
  description: "Maxycell lityum CR, alkalin AG ve özel boy pillerin tamamı. Pil koduna göre arayın, kapıda ödeyin.",
};

export default async function ProductsPage() {
  const products = await getCatalog();
  return (
    <div className="container-x py-10 sm:py-14">
      <p className="label-mono">Katalog</p>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">Tüm Ürünler</h1>
      <p className="mt-3 max-w-2xl text-muted">{products.length} model, üç kimya ailesi. Eşdeğer kodlarla da arayabilirsiniz (LR44, A23, DL2032…).</p>
      <div className="mt-8">
        <ProductExplorer products={products} />
      </div>
    </div>
  );
}
