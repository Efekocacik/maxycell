import { NextResponse } from "next/server";
import { getCatalogBySkus } from "@/lib/catalog";
import { placeOrder } from "@/lib/orders";
import { validateCheckout } from "@/lib/validate";
import { attachOrderCookie } from "@/lib/orderCookie";
import { orderMode } from "@/lib/orders";
import { guardRequest, isBot } from "@/lib/security";
import { orderAbuse } from "@/lib/orderGuard";
import { env } from "@/lib/env";

export async function POST(req: Request) {
  const blocked = guardRequest(req, { scope: "orders", limit: 12, maxBytes: 24_000 });
  if (blocked) return blocked;
  // A live site without its store settings would keep orders in a file nobody looks at. Refuse instead, loudly.
  if (orderMode() === "local" && env.liveDeployment) {
    console.error("[orders] live site has no store connection (WOO_URL missing): order refused");
    return NextResponse.json({ error: "Siparişler şu an alınamıyor. Lütfen bizi telefon ya da WhatsApp ile arayın." }, { status: 503 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  if (isBot(body)) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  const v = validateCheckout(body);
  if (!v.ok) return NextResponse.json({ error: "Form hatalı", errors: v.errors }, { status: 422 });
  const abuse = orderAbuse(v.payload.customer);
  if (abuse) return abuse;
  // Card payments go through our own iyzico account when configured; otherwise the remote store's gateway (store-api mode).
  if (v.payload.payment === "card" && orderMode() !== "store-api") {
    return NextResponse.json({ error: "Kart ödemesi /api/payments/iyzico/init üzerinden başlatılır" }, { status: 422 });
  }

  const catalog = await getCatalogBySkus(v.payload.lines.map((l) => l.sku));
  const lines = v.payload.lines
    .map((l) => {
      const product = catalog.find((p) => p.sku === l.sku)!;
      return { product, quantity: product?.maxQuantity ? Math.min(product.maxQuantity, l.quantity) : l.quantity };
    })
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
    const storeDetail = msg.match(/Store API \d+ \/[\w/-]+: (.+)$/)?.[1]?.replace(/&quot;/g, '"');
    const friendly = msg.startsWith("Mağaza") || msg.startsWith("Ürün")
      ? msg
      : storeDetail
        ? `Mağaza siparişi kabul etmedi: ${storeDetail}`
        : "Sipariş oluşturulamadı, lütfen tekrar deneyin.";
    return NextResponse.json({ error: friendly }, { status: 502 });
  }
}
