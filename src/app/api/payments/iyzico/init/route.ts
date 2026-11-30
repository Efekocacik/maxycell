import { NextResponse } from "next/server";
import { resolveLines } from "@/lib/resolveLines";
import { markOrderCancelled, markOrderFailed, orderMode, placeOrder, priceOrder, recordCheckoutToken } from "@/lib/orders";
import { initializeCheckoutForm, iyzicoConfigured, PAYMENT_START_ERROR, validBuyerIp } from "@/lib/iyzico";
import { validateCheckout } from "@/lib/validate";
import { attachOrderCookie } from "@/lib/orderCookie";
import { bodyErrorResponse, guardRequest, isBot, readJson, resolveClient } from "@/lib/security";
import { basketKey, orderAbuse, rememberPendingOrder, reusablePendingOrder } from "@/lib/orderGuard";
import { returnOrigin } from "@/lib/site";
import { orderRecordFrom, scheduleOrderLog } from "@/lib/orderLog";
import type { OrderSummary } from "@/lib/types";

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
    body = await readJson(req, 24_000);
  } catch (err) {
    return bodyErrorResponse(err);
  }
  if (isBot(body)) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  const v = validateCheckout(body);
  if (!v.ok) return NextResponse.json({ error: v.errors.lines ?? "Form hatalı", errors: v.errors }, { status: 422 });
  if (v.payload.payment !== "card") return NextResponse.json({ error: "Ödeme yöntemi kart olmalı" }, { status: 422 });

  // Every line must be buyable as asked (409 otherwise): iyzico must never charge for a basket other than the one shown.
  const resolved = await resolveLines(v.payload.lines);
  if ("conflict" in resolved) return resolved.conflict;
  const { lines } = resolved;

  const priced = priceOrder(lines, v.payload.payment);
  const origin = returnOrigin(req);

  // Same basket again within minutes (double click, back button from iyzico's page): reuse the open order and payment page.
  const key = basketKey(v.payload, lines.map((l) => ({ sku: l.product.sku, quantity: l.quantity })), priced.total);
  const again = await reusablePendingOrder(key);
  if (again) {
    const out = NextResponse.json({ order: again.order, orderId: again.order.id, paymentPageUrl: again.paymentPageUrl });
    attachOrderCookie(out, again.order);
    return out;
  }

  const abuse = orderAbuse(v.payload.customer, "card");
  if (abuse) return abuse;

  // iyzico needs a buyer address; a made-up one would defeat its fraud checks, so without a real one the field is left out.
  const client = resolveClient(req);
  const ip = validBuyerIp(client.ip);
  if (!ip) console.warn("[iyzico] no usable buyer ip (source:", client.source, ") — check TRUSTED_PROXY_HOPS / proxy headers");

  let orderId: string | undefined;
  let placed: OrderSummary | undefined;
  let logStatus = "pending";
  try {
    const order = await placeOrder(v.payload, lines, { status: "pending", ip });
    orderId = order.id;
    placed = order;
    // Prices can change inside the catalog cache window, and the store may round or tax differently: never open a
    // payment page for an amount other than what the customer was shown.
    if (Math.abs(order.total - priced.total) > 0.01) {
      console.error("[iyzico] store total differs from quoted total", order.id, order.total, priced.total);
      await markOrderFailed(order.id, `Fiyat uyuşmazlığı: mağaza ${order.total}, gösterilen ${priced.total}`);
      logStatus = "failed";
      return NextResponse.json({ error: "Fiyatlar güncellendi, lütfen sepeti yenileyip tekrar deneyin." }, { status: 409 });
    }
    const res = await initializeCheckoutForm({ order, payload: v.payload, lines, shipping: priced.shipping, callbackUrl: `${origin}/api/payments/iyzico/callback`, ip });
    if (res.status !== "success" || !res.paymentPageUrl || !res.token) {
      console.error("[iyzico] init refused:", res.errorMessage);
      await markOrderCancelled(order.id, "iyzico ödeme sayfasını açmadı").then(
        () => void (logStatus = "cancelled"),
        (e) => console.error("[iyzico] could not cancel order", order.id, e?.message),
      );
      return NextResponse.json({ error: PAYMENT_START_ERROR }, { status: 502 });
    }
    // Lets the reconcile run finish this order if the customer pays and never returns. Without it the payment still works.
    await recordCheckoutToken(order.id, res.token).catch((e) => console.error("[iyzico] could not store token on order", order.id, e?.message));
    rememberPendingOrder(key, order, res.paymentPageUrl);
    const out = NextResponse.json({ order, orderId: order.id, paymentPageUrl: res.paymentPageUrl });
    attachOrderCookie(out, order);
    return out;
  } catch (err) {
    console.error("[iyzico] init failed", err);
    // An order was opened but no payment page exists for it: release it instead of leaving it pending forever.
    if (orderId)
      await markOrderCancelled(orderId, "Ödeme başlatılamadı").then(
        () => void (logStatus = "cancelled"),
        (e) => console.error("[iyzico] could not cancel order", orderId, e?.message),
      );
    return NextResponse.json({ error: "Ödeme başlatılamadı, lütfen tekrar deneyin." }, { status: 502 });
  } finally {
    // The owner screen's copy (/yonetim), written after the response: never slows down or fails the payment start.
    // Scheduled here so it carries the status this request left the order in (failed / cancelled above), not the
    // "pending" it was created with: without a store key the screen has nothing else to go by.
    if (placed) {
      const order = placed;
      const status = logStatus;
      scheduleOrderLog(() => ({ ...orderRecordFrom(order, lines, v.payload, priced), status }));
    }
  }
}
