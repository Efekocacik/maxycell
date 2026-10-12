import { NextResponse } from "next/server";
import { getCatalogBySkus } from "@/lib/catalog";
import { quoteOrder, orderMode } from "@/lib/orders";
import type { CheckoutPayload } from "@/lib/types";
import { guardRequest } from "@/lib/security";

/** Authoritative checkout totals. Body: { lines, payment, city?, district?, postcode? } */
export async function POST(req: Request) {
  const blocked = guardRequest(req, { scope: "quote", limit: 90, maxBytes: 16_000 });
  if (blocked) return blocked;
  let body: { lines?: { sku?: string; quantity?: number }[]; payment?: string; city?: string; district?: string; postcode?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  const wanted = (body.lines ?? []).filter((l) => typeof l.sku === "string");
  const catalog = await getCatalogBySkus(wanted.map((l) => l.sku!));
  const lines = wanted
    .map((l) => {
      const product = catalog.find((p) => p.sku === l.sku)!;
      const wanted = Math.min(99, Math.max(1, Math.floor(Number(l.quantity) || 1)));
      return { product, quantity: product?.maxQuantity ? Math.min(product.maxQuantity, wanted) : wanted };
    })
    .filter((l) => l.product && l.product.inStock);
  if (!lines.length) return NextResponse.json({ error: "Sepet boş" }, { status: 422 });
  const payment = typeof body.payment === "string" ? body.payment : "cod";
  const payload: CheckoutPayload | undefined = body.city
    ? {
        customer: { firstName: "Teklif", lastName: "Hesabı", email: "quote@maxycell.com.tr", phone: "05000000000" },
        address: { line1: "Adres", district: body.district || "Merkez", city: body.city, postcode: body.postcode || "" },
        payment: payment as CheckoutPayload["payment"],
        lines: lines.map((l) => ({ sku: l.product.sku, quantity: l.quantity })),
      }
    : undefined;
  const quote = await quoteOrder(lines, payload, payment);
  return NextResponse.json({ quote, mode: orderMode() });
}
