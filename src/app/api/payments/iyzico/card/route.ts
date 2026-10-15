import { NextResponse } from "next/server";
import { getCatalogBySkus } from "@/lib/catalog";
import { placeOrder, markOrderPaid, priceOrder, orderMode } from "@/lib/orders";
import { attachOrderCookie } from "@/lib/orderCookie";
import { clientIp, guardRequest, isBot } from "@/lib/security";
import { orderAbuse } from "@/lib/orderGuard";
import { validateCheckout } from "@/lib/validate";
import { cardMode, initializeThreeDS } from "@/lib/iyzico";
import { maskPan, validateCard, type CardInput } from "@/lib/card";
import { env } from "@/lib/env";
import { returnOrigin } from "@/lib/site";

/**
 * On-site card payment. Card data is received over TLS, sent straight to iyzico's
 * 3D Secure initialise call and never stored or logged (only a masked PAN appears
 * in error logs). In test mode (no keys, IYZICO_SIMULATE=1 or non-production) the
 * card is validated locally and the order is marked paid.
 */
export async function POST(req: Request) {
  const mode = cardMode();
  if (mode !== "onsite" && mode !== "simulate") return NextResponse.json({ error: "Kart ile ödeme bu kanalda kapalı." }, { status: 503 });
  const blocked = guardRequest(req, { scope: "card", limit: 10, maxBytes: 24_000 });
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

  const raw = (body as { card?: Partial<CardInput> }).card ?? {};
  const card: CardInput = {
    number: String(raw.number ?? "").replace(/\D/g, ""),
    holder: String(raw.holder ?? "").trim().slice(0, 40),
    month: String(raw.month ?? "").padStart(2, "0").slice(-2),
    year: String(raw.year ?? ""),
    cvv: String(raw.cvv ?? "").replace(/\D/g, ""),
  };
  const cardErrors = validateCard(card);
  if (Object.keys(cardErrors).length) return NextResponse.json({ error: "Kart bilgileri hatalı", cardErrors }, { status: 422 });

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
    if (mode === "simulate") {
      // Test cards ending in an even digit succeed; others are declined, so the failure path is testable.
      const declined = Number(card.number.slice(-1)) % 2 === 1 && orderMode() === "local" && env.simulateDecline;
      if (declined) return NextResponse.json({ error: "Banka işlemi onaylamadı (simülasyon)." }, { status: 402 });
      const ref = `TEST-SIM-${Date.now()}`;
      await markOrderPaid(order.id, ref);
      const res = NextResponse.json({ order: { ...order, status: "processing", redirectUrl: undefined }, simulated: true });
      attachOrderCookie(res, { ...order, status: "processing", paymentRef: ref });
      return res;
    }
    const { shipping } = priceOrder(lines, v.payload.payment);
    const origin = returnOrigin(req);
    const seen = clientIp(req);
    const ip = /^\d{1,3}(\.\d{1,3}){3}$|:/.test(seen) ? seen : "85.34.78.112";
    const result = await initializeThreeDS({ order, payload: v.payload, lines, shipping, card, callbackUrl: `${origin}/api/payments/iyzico/3ds-callback`, ip });
    if (result.status !== "success" || !result.threeDSHtmlContent) {
      console.error("[iyzico] 3ds init failed", result.errorMessage, maskPan(card.number));
      return NextResponse.json({ error: result.errorMessage ?? "Banka doğrulaması başlatılamadı" }, { status: 402 });
    }
    const res = NextResponse.json({ orderId: order.id, threeDSHtml: Buffer.from(result.threeDSHtmlContent, "base64").toString("utf8") });
    attachOrderCookie(res, order);
    return res;
  } catch (err) {
    console.error("[iyzico] card payment failed", (err as Error).message);
    return NextResponse.json({ error: "Ödeme başlatılamadı, lütfen tekrar deneyin." }, { status: 502 });
  }
}
