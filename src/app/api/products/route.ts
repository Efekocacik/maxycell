import { NextResponse } from "next/server";
import { getSellableCatalog } from "@/lib/catalog";
import { guardRequest } from "@/lib/security";
import { STORE_REVALIDATE_SECONDS } from "@/lib/woocommerce";

/**
 * Public price and stock feed. Only what the shop window already shows: no internal ids, no backend details,
 * no source of the data. Cached at the edge so it can't be used to hammer the store behind it.
 */
export async function GET(req: Request) {
  const blocked = guardRequest(req, { scope: "products", limit: 60 });
  if (blocked) return blocked;
  // Every SKU a cart can hold (the cart re-reads its lines from here), packs included; `models` = distinct product pages.
  const products = await getSellableCatalog();
  return NextResponse.json(
    {
      count: products.length,
      models: new Set(products.map((p) => p.slug)).size,
      products: products.map((p) => ({ sku: p.sku, slug: p.slug, name: p.name, cards: p.cards ?? 1, price: p.price, inStock: p.inStock, maxQuantity: p.maxQuantity ?? null, comingSoon: p.comingSoon ?? false })),
    },
    // Fresh for as long as a store read is reused (STORE_REVALIDATE_SECONDS in lib/woocommerce.ts): a price change shows within a minute.
    { headers: { "Cache-Control": `public, s-maxage=${STORE_REVALIDATE_SECONDS}, stale-while-revalidate=300` } },
  );
}
