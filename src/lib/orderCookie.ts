import "server-only";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { OrderSummary } from "./types";

const name = (id: string) => `mxc_order_${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;

/** Lets the confirmation page render an order even when the backend can't be re-read (store-api, serverless). */
export function attachOrderCookie(res: NextResponse, order: OrderSummary) {
  const slim: OrderSummary = { ...order, redirectUrl: undefined };
  res.cookies.set(name(order.id), Buffer.from(JSON.stringify(slim)).toString("base64url"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/siparis",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function readOrderCookie(id: string): Promise<OrderSummary | undefined> {
  try {
    const raw = (await cookies()).get(name(id))?.value;
    if (!raw) return undefined;
    return JSON.parse(Buffer.from(raw, "base64url").toString()) as OrderSummary;
  } catch {
    return undefined;
  }
}
