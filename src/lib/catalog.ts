import "server-only";
import { products as localProducts } from "@/data/products";
import type { Product } from "./types";
import { fetchStoreProducts, fetchWooProducts, mergeWooIntoCatalog, wooConfigured, wooReadable } from "./woocommerce";

/**
 * Catalog with live WooCommerce price/stock overlay:
 *  - REST keys present → authenticated wc/v3 read (also returns ids for order line items)
 *  - only WOO_URL present → public Store API read (prices + stock, no keys needed)
 *  - nothing configured → bundled catalog
 */
export async function getCatalog(): Promise<Product[]> {
  if (!wooReadable) return localProducts;
  try {
    const remote = wooConfigured ? await fetchWooProducts() : await fetchStoreProducts();
    const merged = mergeWooIntoCatalog(localProducts, remote);
    // Only products that exist on the store can be ordered (an order line must point at a real store product).
    return merged.map((p) => (p.wooId ? p : { ...p, inStock: false }));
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
