import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { CheckoutPayload, OrderSummary } from "./types";
import { env } from "./env";
import { globalLimited, rateLimited } from "./security";
import { loadOrderStrict } from "./orders";

/**
 * Order spam. Behind the per-address limit every order endpoint also applies: one phone or e-mail can only place a few
 * orders an hour, and the whole shop has a fuse. Cash on delivery needs no payment, so without this a script could
 * flood the store (and the warehouse) with fake orders. Returns the response to send, or null to go on.
 *
 * Card attempts get their own, looser counters: a buyer whose bank declines or who retries a few times (and iyzico's
 * reviewer, who runs a whole test series from one address) must not hit the cash-on-delivery limit. They still count
 * towards the per-address limit of the route and the shop-wide fuse.
 */
export function orderAbuse(customer: CheckoutPayload["customer"], kind: "default" | "card" = "default"): NextResponse | null {
  const phone = customer.phone.replace(/\D/g, "").slice(-10);
  const tooMany = { error: "Çok fazla sipariş denemesi yapıldı. Lütfen biraz sonra tekrar deneyin ya da bizi arayın." };
  const [perPhone, perMail] = kind === "card" ? [12, 20] : [4, 6];
  const scope = kind === "card" ? "card-" : "";
  if (rateLimited(`${scope}order-phone:${phone}`, perPhone, 3_600_000) || rateLimited(`${scope}order-mail:${customer.email.toLowerCase()}`, perMail, 3_600_000)) {
    return NextResponse.json(tooMany, { status: 429, headers: { "Retry-After": "600" } });
  }
  if (globalLimited("orders", env.orderHourlyCap, 3_600_000)) {
    console.error("[security] order fuse tripped: more than", env.orderHourlyCap, "order attempts in an hour");
    return NextResponse.json(tooMany, { status: 429, headers: { "Retry-After": "600" } });
  }
  return null;
}

/**
 * Pressing "pay" twice, going back from iyzico's page and pressing it again: the same basket for the same buyer within a
 * few minutes must lead to the same open order and payment page, not to a second pending order that would hold stock.
 * In memory (per process): a restart only costs a duplicate pending order, which the reconcile run cancels.
 */
const REUSE_MS = 10 * 60_000;
const MAX_REMEMBERED = 500;
const remembered = new Map<string, { at: number; order: OrderSummary; paymentPageUrl: string }>();

export function basketKey(payload: CheckoutPayload, lines: { sku: string; quantity: number }[], total: number): string {
  const { customer: c, address: a } = payload;
  const parts = [
    c.email.toLowerCase(),
    c.phone.replace(/\D/g, "").slice(-10),
    c.firstName,
    c.lastName,
    a.line1,
    a.district,
    a.city,
    a.postcode ?? "",
    total.toFixed(2),
    ...[...lines].sort((x, y) => x.sku.localeCompare(y.sku)).map((l) => `${l.sku}x${l.quantity}`),
  ];
  return createHash("sha256").update(parts.join("\u0001")).digest("hex");
}

/** The still-open order and payment page for this basket, if one was started in the last few minutes. */
export async function reusablePendingOrder(key: string): Promise<{ order: OrderSummary; paymentPageUrl: string } | undefined> {
  const hit = remembered.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > REUSE_MS) {
    remembered.delete(key);
    return undefined;
  }
  try {
    const current = await loadOrderStrict(hit.order.id);
    if (current && current.status === "pending") return { order: hit.order, paymentPageUrl: hit.paymentPageUrl };
  } catch {
    /* can't check: open a fresh order rather than risk sending the customer to a dead one */
  }
  remembered.delete(key);
  return undefined;
}

export function rememberPendingOrder(key: string, order: OrderSummary, paymentPageUrl: string) {
  remembered.set(key, { at: Date.now(), order, paymentPageUrl });
  if (remembered.size > MAX_REMEMBERED) {
    const oldest = remembered.keys().next().value;
    if (oldest) remembered.delete(oldest);
  }
}
