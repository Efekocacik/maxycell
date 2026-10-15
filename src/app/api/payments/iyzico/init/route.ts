import { NextResponse } from "next/server";
import { getCatalogBySkus } from "@/lib/catalog";
import { orderMode, placeOrder, priceOrder } from "@/lib/orders";
import { initializeCheckoutForm, iyzicoConfigured } from "@/lib/iyzico";
import { validateCheckout } from "@/lib/validate";
import { attachOrderCookie } from "@/lib/orderCookie";
import { clientIp, guardRequest, isBot } from "@/lib/security";
import { orderAbuse } from "@/lib/orderGuard";
import { returnOrigin } from "@/lib/site";

/** Creates a pending order and returns the iyzico hosted payment page URL. */
export async function POST(req: Request) {
  if (!iyzicoConfigured) return NextResponse.json({ error: "Kart ile ödeme şu an kapalı." }, { status: 503 });
  // A paid card order must be marked paid in the store, which needs the REST keys (Store API orders can't be updated).
  if (orderMode() !== "woocommerce") {
    console.error("[iyzico] keys are set but WOO_CONSUMER_KEY/SECRET are missing: card payments disabled");
    return NextResponse.json({ error: "Kart ile ödeme şu an kapalı. Kapıda ödemeyi seçebilirsiniz." }, { status: 503 });
  }
  const blocked = guardRequest(req, { scope: "iyzico", limit: 12, maxBytes: 24_000 });
  if (blocked) return blocked;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  if (isBot(body)) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  const v = validateCheckout(body);
  if (!v.ok) return NextResponse.json({ error: "Form hatalı", errors: v.errors }, { status: 422 });
  if (v.payload.payment !== "card") return NextResponse.json({ error: "Ödeme yöntemi kart olmalı" }, { status: 422 });
  const abuse = orderAbuse(v.payload.customer);
  if (abuse) return abuse;

  const catalog = await getCatalogBySkus(v.payload.lines.map((l) => l.sku));
  const lines = v.payload.lines
    .map((l) => {
      const product = catalog.find((p) => p.sku === l.sku)!;
      return { product, quantity: product?.maxQuantity ? Math.min(product.maxQuantity, l.quantity) : l.quantity };
    })
    .filter((l) => l.product && l.product.inStock);
  if (!lines.length) return NextResponse.json({ error: "Sepetteki ürünler bulunamadı" }, { status: 422 });

  try {
    const order = await placeOrder(v.payload, lines, { status: "pending" });
    const { shipping } = priceOrder(lines, v.payload.payment);
    const origin = returnOrigin(req);
    const seen = clientIp(req);
    const ip = /^\d{1,3}(\.\d{1,3}){3}$|:/.test(seen) ? seen : "85.34.78.112";
    const res = await initializeCheckoutForm({ order, payload: v.payload, lines, shipping, callbackUrl: `${origin}/api/payments/iyzico/callback`, ip });
    if (res.status !== "success" || !res.paymentPageUrl) {
      return NextResponse.json({ error: res.errorMessage ?? "iyzico başlatılamadı" }, { status: 502 });
    }
    const out = NextResponse.json({ order, orderId: order.id, paymentPageUrl: res.paymentPageUrl, token: res.token });
    attachOrderCookie(out, order);
    return out;
  } catch (err) {
    console.error("[iyzico] init failed", err);
    return NextResponse.json({ error: "Ödeme başlatılamadı, lütfen tekrar deneyin." }, { status: 502 });
  }
}
