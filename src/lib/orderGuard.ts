import "server-only";
import { NextResponse } from "next/server";
import type { CheckoutPayload } from "./types";
import { env } from "./env";
import { globalLimited, rateLimited } from "./security";

/**
 * Order spam. Behind the per-address limit every order endpoint also applies: one phone or e-mail can only place a few
 * orders an hour, and the whole shop has a fuse. Cash on delivery needs no payment, so without this a script could
 * flood the store (and the warehouse) with fake orders. Returns the response to send, or null to go on.
 */
export function orderAbuse(customer: CheckoutPayload["customer"]): NextResponse | null {
  const phone = customer.phone.replace(/\D/g, "").slice(-10);
  const tooMany = { error: "Çok fazla sipariş denemesi yapıldı. Lütfen biraz sonra tekrar deneyin ya da bizi arayın." };
  if (rateLimited(`order-phone:${phone}`, 4, 3_600_000) || rateLimited(`order-mail:${customer.email.toLowerCase()}`, 6, 3_600_000)) {
    return NextResponse.json(tooMany, { status: 429, headers: { "Retry-After": "600" } });
  }
  if (globalLimited("orders", env.orderHourlyCap, 3_600_000)) {
    console.error("[security] order fuse tripped: more than", env.orderHourlyCap, "order attempts in an hour");
    return NextResponse.json(tooMany, { status: 429, headers: { "Retry-After": "600" } });
  }
  return null;
}
