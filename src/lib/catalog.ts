import "server-only";
import { products as localProducts } from "@/data/products";
import type { Product } from "./types";
import { fetchWooProducts, mergeWooIntoCatalog, wooConfigured } from "./woocommerce";

/** Catalog with live WooCommerce overlay when configured; otherwise the bundled catalog. */
export async function getCatalog(): Promise<Product[]> {
  if (!wooConfigured) return localProducts;
  try {
    const remote = await fetchWooProducts();
    return mergeWooIntoCatalog(localProducts, remote);
  } catch (err) {
    console.error("[catalog] WooCommerce unavailable, using local data:", (err as Error).message);
    return localProducts;
  }
}

export async function getCatalogProduct(slug: string) {
  const all = await getCatalog();
  return all.find((p) => p.slug === slug);
}

export async function getCatalogBySkus(skus: string[]) {
  const all = await getCatalog();
  const set = new Set(skus);
  return all.filter((p) => set.has(p.sku));
}
