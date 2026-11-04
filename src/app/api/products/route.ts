import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/catalog";
import { guardRequest } from "@/lib/security";

/**
 * Public price and stock feed. Only what the shop window already shows: no internal ids, no backend details,
 * no source of the data. Cached at the edge so it can't be used to hammer the store behind it.
 */
export async function GET(req: Request) {
  const blocked = guardRequest(req, { scope: "products", limit: 60 });
  if (blocked) return blocked;
  const products = await getCatalog();
  return NextResponse.json(
    {
      count: products.length,
      products: products.map((p) => ({ sku: p.sku, slug: p.slug, name: p.name, price: p.price, inStock: p.inStock, maxQuantity: p.maxQuantity ?? null, comingSoon: p.comingSoon ?? false })),
    },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" } },
  );
}
