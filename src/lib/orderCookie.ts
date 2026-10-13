import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { env } from "./env";
import { signToken, verifyToken } from "./signed";
import type { OrderSummary } from "./types";

/**
 * Proof of ownership for the order confirmation page.
 *
 * Order ids are guessable (MXC1001, 1002 … or WooCommerce numbers), so /siparis/[id] must not render
 * just because the id exists. When an order is placed we hand the buyer's browser an httpOnly cookie that
 * carries a minimal receipt, signed with ORDER_COOKIE_SECRET and bound to that order id. The page shows an
 * order only when that cookie verifies; the backend is consulted afterwards just to refresh the status.
 */
const TTL_SECONDS = 60 * 60 * 24 * 7;

const name = (id: string) => `mxc_order_${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;

let ephemeral: string | undefined;
function secret(): string {
  if (env.orderCookieSecret) return env.orderCookieSecret;
  if (!env.production) return "maxycell-local-development-cookie-secret";
  // Misconfigured production: fail closed. A random per-process key can't be guessed (customers may need to
  // reopen their confirmation if another instance serves them), and `npm run env:check` / /api/health flag it.
  if (!ephemeral) {
    ephemeral = randomBytes(32).toString("hex");
    console.error("[security] ORDER_COOKIE_SECRET is not set; order confirmation cookies are only valid on this instance.");
  }
  return ephemeral;
}

/** The only fields the confirmation page needs. Phone, postcode and notes are not stored in the cookie. */
type Receipt = Pick<OrderSummary, "id" | "number" | "status" | "total" | "payment" | "createdAt" | "source" | "paymentRef" | "lines"> & {
  firstName: string;
  email: string;
  line1: string;
  district: string;
  city: string;
};

const toReceipt = (o: OrderSummary): Receipt => ({
  id: o.id,
  number: o.number,
  status: o.status,
  total: o.total,
  payment: o.payment,
  createdAt: o.createdAt,
  source: o.source,
  paymentRef: o.paymentRef,
  lines: o.lines,
  firstName: o.customer.firstName,
  email: o.customer.email,
  line1: o.address.line1,
  district: o.address.district,
  city: o.address.city,
});

const fromReceipt = (r: Receipt): OrderSummary => ({
  id: r.id,
  number: r.number,
  status: r.status,
  total: r.total,
  payment: r.payment,
  createdAt: r.createdAt,
  source: r.source,
  paymentRef: r.paymentRef,
  lines: r.lines,
  customer: { firstName: r.firstName, lastName: "", email: r.email, phone: "" },
  address: { line1: r.line1, district: r.district, city: r.city, postcode: "" },
});

export function attachOrderCookie(res: NextResponse, order: OrderSummary) {
  res.cookies.set(name(order.id), signToken(toReceipt(order), secret(), order.id, TTL_SECONDS), {
    httpOnly: true,
    sameSite: "lax",
    secure: env.production,
    path: "/siparis",
    maxAge: TTL_SECONDS,
  });
}

/** The order this browser placed, or undefined when the cookie is missing, expired, tampered with or for another order. */
export async function readOrderCookie(id: string): Promise<OrderSummary | undefined> {
  try {
    const raw = (await cookies()).get(name(id))?.value;
    const receipt = verifyToken<Receipt>(raw, secret(), id);
    return receipt && receipt.id === id ? fromReceipt(receipt) : undefined;
  } catch {
    return undefined;
  }
}
