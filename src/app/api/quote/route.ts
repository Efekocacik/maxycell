import { NextResponse } from "next/server";
import { getCatalogBySkus } from "@/lib/catalog";
import { quoteOrder } from "@/lib/orders";
import type { CheckoutPayload, Quote } from "@/lib/types";
import { globalLimited, guardRequest } from "@/lib/security";
import { PAYMENT_IDS, mergeLines } from "@/lib/validate";
import { plain } from "@/lib/text";
import { provinceCode } from "@/data/provinces";

const QUOTE_TTL_MS = 90_000;
const quoteCache = new Map<string, { quote: Quote; until: number }>();

/** Authoritative checkout totals. Body: { lines, payment, city?, district?, postcode? } */
export async function POST(req: Request) {
  const blocked = guardRequest(req, { scope: "quote", limit: 40, maxBytes: 8_000 });
  if (blocked) return blocked;
  let body: { lines?: { sku?: string; quantity?: number }[]; payment?: string; city?: string; district?: string; postcode?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  const wanted = mergeLines(body.lines);
  const catalog = await getCatalogBySkus(wanted.map((l) => l.sku));
  const lines = wanted
    .map((l) => {
      const product = catalog.find((p) => p.sku === l.sku)!;
      return { product, quantity: product?.maxQuantity ? Math.min(product.maxQuantity, l.quantity) : l.quantity };
    })
    .filter((l) => l.product && l.product.inStock);
  if (!lines.length) return NextResponse.json({ error: "Sepet boş" }, { status: 422 });
  // Only known values reach the cache key and the shop backend: free text here would let one visitor
  // make endless "different" quotes and keep the store busy.
  const payment = PAYMENT_IDS.includes(body.payment as CheckoutPayload["payment"]) ? (body.payment as CheckoutPayload["payment"]) : "cod";
  const city = provinceCode(plain(body.city, 80));
  const district = plain(body.district, 80);
  const postcode = /^\d{5}$/.test(String(body.postcode ?? "")) ? String(body.postcode) : "";
  const payload: CheckoutPayload | undefined = city
    ? {
        customer: { firstName: "Teklif", lastName: "Hesabı", email: "quote@maxycell.com.tr", phone: "05000000000" },
        address: { line1: "Adres", district: district || "Merkez", city, postcode },
        payment,
        lines: lines.map((l) => ({ sku: l.product.sku, quantity: l.quantity })),
      }
    : undefined;
  // A quote in store-api mode builds a cart on the remote store. Identical requests share one answer for a short
  // while so the checkout page (which re-quotes on every keystroke in the address) can't fan out to the store.
  const key = JSON.stringify([payment, city, district, postcode, lines.map((l) => [l.product.sku, l.quantity]).sort()]);
  const hit = quoteCache.get(key);
  if (hit && hit.until > Date.now()) return NextResponse.json({ quote: hit.quote });
  // Fuse: whatever the visitors do, the shop backend is asked for at most this many fresh quotes a minute.
  if (globalLimited("quote", 240, 60_000)) return NextResponse.json({ error: "Şu an çok yoğunuz, birkaç saniye sonra tekrar deneyin." }, { status: 429, headers: { "Retry-After": "10" } });
  const quote = await quoteOrder(lines, payload, payment);
  if (quoteCache.size >= 200) quoteCache.delete(quoteCache.keys().next().value!);
  quoteCache.set(key, { quote, until: Date.now() + QUOTE_TTL_MS });
  return NextResponse.json({ quote });
}
