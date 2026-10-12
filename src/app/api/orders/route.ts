import { NextResponse } from "next/server";
import { getCatalogBySkus } from "@/lib/catalog";
import { placeOrder } from "@/lib/orders";
import { validateCheckout } from "@/lib/validate";
import { attachOrderCookie } from "@/lib/orderCookie";
import { orderMode } from "@/lib/orders";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  const v = validateCheckout(body);
  if (!v.ok) return NextResponse.json({ error: "Form hatalı", errors: v.errors }, { status: 422 });
  // Card payments go through our own iyzico account when configured; otherwise the remote store's gateway (store-api mode).
  if (v.payload.payment === "card" && orderMode() !== "store-api") {
    return NextResponse.json({ error: "Kart ödemesi /api/payments/iyzico/init üzerinden başlatılır" }, { status: 422 });
  }

  const catalog = await getCatalogBySkus(v.payload.lines.map((l) => l.sku));
  const lines = v.payload.lines
    .map((l) => ({ product: catalog.find((p) => p.sku === l.sku)!, quantity: l.quantity }))
    .filter((l) => l.product && l.product.inStock);
  if (!lines.length) return NextResponse.json({ error: "Sepetteki ürünler bulunamadı" }, { status: 422 });

  try {
    const order = await placeOrder(v.payload, lines);
    const res = NextResponse.json({ order: { ...order, redirectUrl: undefined }, paymentPageUrl: order.redirectUrl ?? null }, { status: 201 });
    attachOrderCookie(res, order);
    return res;
  } catch (err) {
    console.error("[orders] placeOrder failed", err);
    const msg = (err as Error).message;
    const storeDetail = msg.match(/Store API \d+ \/checkout: (.+)$/)?.[1];
    const friendly = msg.startsWith("Mağaza") || msg.startsWith("Ürün")
      ? msg
      : storeDetail
        ? `Mağaza siparişi kabul etmedi: ${storeDetail}`
        : "Sipariş oluşturulamadı, lütfen tekrar deneyin.";
    return NextResponse.json({ error: friendly }, { status: 502 });
  }
}
