import "server-only";
import { NextResponse } from "next/server";
import { getCatalogBySkus } from "./catalog";
import { findUnavailable, unavailableMessage } from "./availability";
import type { Product } from "./types";

/**
 * The cart lines of a request against the live catalog. Either every line is buyable exactly as requested, or the
 * answer is HTTP 409 { error, unavailable: [{ sku, name, reason, available? }] }: a line is never dropped or reduced
 * silently, so the customer is never charged a total other than the one shown. The cart UI turns the list into
 * its "Sepeti güncelle" action (applyAvailability in src/store/cart.ts).
 */
export async function resolveLines(
  wanted: { sku: string; quantity: number }[],
): Promise<{ lines: { product: Product; quantity: number }[] } | { conflict: NextResponse }> {
  const catalog = await getCatalogBySkus(wanted.map((l) => l.sku));
  const unavailable = findUnavailable(wanted, catalog);
  if (unavailable.length) {
    return { conflict: NextResponse.json({ error: unavailableMessage(unavailable), unavailable }, { status: 409 }) };
  }
  return { lines: wanted.map((l) => ({ product: catalog.find((p) => p.sku === l.sku)!, quantity: l.quantity })) };
}
