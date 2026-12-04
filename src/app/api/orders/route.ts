import { NextResponse } from "next/server";
import { isIP } from "node:net";
import { resolveLines } from "@/lib/resolveLines";
import { placeOrder, priceOrder } from "@/lib/orders";
import { orderRecordFrom, scheduleOrderLog } from "@/lib/orderLog";
import { validateCheckout } from "@/lib/validate";
import { attachOrderCookie } from "@/lib/orderCookie";
import { orderMode } from "@/lib/orders";
import { bodyErrorResponse, guardRequest, isBot, readJson, resolveClient } from "@/lib/security";
import { orderAbuse } from "@/lib/orderGuard";
import { env } from "@/lib/env";
import { sentosAfterOrder } from "@/lib/sentos";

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
    body = await readJson(req, 24_000);
  } catch (err) {
    return bodyErrorResponse(err);
  }
  if (isBot(body)) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  const v = validateCheckout(body);
  if (!v.ok) return NextResponse.json({ error: v.errors.lines ?? "Form hatalı", errors: v.errors }, { status: 422 });
  const abuse = orderAbuse(v.payload.customer);
  if (abuse) return abuse;
  // Card payments go through our own iyzico account when configured; otherwise the remote store's gateway (store-api mode).
  if (v.payload.payment === "card" && orderMode() !== "store-api") {
    return NextResponse.json({ error: "Kart ödemesi /api/payments/iyzico/init üzerinden başlatılır" }, { status: 422 });
  }

  // Every line must be buyable as asked (409 otherwise): the customer pays the total they were shown, not a trimmed basket.
  const resolved = await resolveLines(v.payload.lines);
  if ("conflict" in resolved) return resolved.conflict;
  const { lines } = resolved;

  // Kept with the consent record; a made-up address would be worse than none.
  const clientIp = resolveClient(req).ip;

  try {
    const order = await placeOrder(v.payload, lines, { ip: isIP(clientIp) ? clientIp : undefined });
    // The owner screen's copy (/yonetim), written after the response: never slows down or fails the checkout.
    // Then Sentos (only with SENTOS_ORDER_PUSH=1): an accepted cash-on-delivery order is filed there at once.
    scheduleOrderLog(() => orderRecordFrom(order, lines, v.payload, priceOrder(lines, v.payload.payment)), sentosAfterOrder);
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
