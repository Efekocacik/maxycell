import { NextResponse } from "next/server";
import { resolveLines } from "@/lib/resolveLines";
import { placeOrder, markOrderPaid, markOrderCancelled, priceOrder, orderMode } from "@/lib/orders";
import { attachOrderCookie } from "@/lib/orderCookie";
import { bodyErrorResponse, guardRequest, isBot, readJson, resolveClient } from "@/lib/security";
import { orderAbuse } from "@/lib/orderGuard";
import { validateCheckout } from "@/lib/validate";
import { cardMode, initializeThreeDS, PAYMENT_START_ERROR, validBuyerIp } from "@/lib/iyzico";
import { maskPan, validateCard, type CardInput } from "@/lib/card";
import { env } from "@/lib/env";
import { returnOrigin } from "@/lib/site";

/**
 * On-site card payment (DEVELOPMENT ONLY). Card data is received over TLS, sent straight to iyzico's
 * 3D Secure initialise call and never stored or logged (only a masked PAN appears
 * in error logs). In test mode (no keys, IYZICO_SIMULATE=1 or non-production) the
 * card is validated locally and the order is marked paid.
 *
 * Hard-guarded off on the live deployment: card data on our server would put the shop in PCI SAQ D, and the
 * site's CSP form-action blocks the bank's 3D Secure page anyway. env.iyzicoOnsite / env.simulateCards are both
 * false there; the explicit check below keeps it that way even if those rules change.
 */
export async function POST(req: Request) {
  const mode = cardMode();
  if (env.liveDeployment || (mode !== "onsite" && mode !== "simulate")) return NextResponse.json({ error: "Kart ile ödeme bu kanalda kapalı." }, { status: 503 });
  const blocked = guardRequest(req, { scope: "card", limit: 10, maxBytes: 24_000 });
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await readJson(req, 24_000);
  } catch (err) {
    return bodyErrorResponse(err);
  }
  if (isBot(body)) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  const v = validateCheckout(body);
  if (!v.ok) return NextResponse.json({ error: v.errors.lines ?? "Form hatalı", errors: v.errors }, { status: 422 });
  if (v.payload.payment !== "card") return NextResponse.json({ error: "Ödeme yöntemi kart olmalı" }, { status: 422 });
  const abuse = orderAbuse(v.payload.customer, "card");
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

  const resolved = await resolveLines(v.payload.lines);
  if ("conflict" in resolved) return resolved.conflict;
  const { lines } = resolved;

  const client = resolveClient(req);
  const ip = validBuyerIp(client.ip);
  let orderId: string | undefined;
  try {
    const order = await placeOrder(v.payload, lines, { status: "pending", ip });
    orderId = order.id;
    if (mode === "simulate") {
      // Test cards ending in an even digit succeed; others are declined, so the failure path is testable.
      const declined = Number(card.number.slice(-1)) % 2 === 1 && orderMode() === "local" && env.simulateDecline;
      if (declined) {
        await markOrderCancelled(order.id, "Simülasyon: banka reddetti").catch(() => undefined);
        return NextResponse.json({ error: "Banka işlemi onaylamadı (simülasyon)." }, { status: 402 });
      }
      const ref = `TEST-SIM-${Date.now()}`;
      await markOrderPaid(order.id, ref);
      const res = NextResponse.json({ order: { ...order, status: "processing", redirectUrl: undefined }, simulated: true });
      attachOrderCookie(res, { ...order, status: "processing", paymentRef: ref });
      return res;
    }
    const { shipping } = priceOrder(lines, v.payload.payment);
    const origin = returnOrigin(req);
    const result = await initializeThreeDS({ order, payload: v.payload, lines, shipping, card, callbackUrl: `${origin}/api/payments/iyzico/3ds-callback`, ip });
    if (result.status !== "success" || !result.threeDSHtmlContent) {
      console.error("[iyzico] 3ds init failed", result.errorMessage, maskPan(card.number));
      await markOrderCancelled(order.id, "3D Secure başlatılamadı").catch(() => undefined);
      return NextResponse.json({ error: PAYMENT_START_ERROR }, { status: 402 });
    }
    const res = NextResponse.json({ orderId: order.id, threeDSHtml: Buffer.from(result.threeDSHtmlContent, "base64").toString("utf8") });
    attachOrderCookie(res, order);
    return res;
  } catch (err) {
    console.error("[iyzico] card payment failed", (err as Error).message);
    if (orderId) await markOrderCancelled(orderId, "Ödeme başlatılamadı").catch(() => undefined);
    return NextResponse.json({ error: "Ödeme başlatılamadı, lütfen tekrar deneyin." }, { status: 502 });
  }
}
