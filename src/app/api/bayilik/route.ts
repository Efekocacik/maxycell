import { NextResponse } from "next/server";
import { bodyErrorResponse, guardRequest, isBot, readJson } from "@/lib/security";
import { validateDealer } from "@/lib/dealer";
import { saveLead } from "@/lib/leads";
import { env } from "@/lib/env";

/** Dealer (bayilik) applications. Same guards as the other forms: same-origin, rate limit, size cap, honeypot. */
export async function POST(req: Request) {
  const blocked = guardRequest(req, { scope: "dealer", limit: 5, maxBytes: 8_000 });
  if (blocked) return blocked;
  let body: unknown;
  try {
    body = await readJson(req, 8_000);
  } catch (err) {
    return bodyErrorResponse(err);
  }
  if (isBot(body)) return NextResponse.json({ ok: true }); // quietly swallow
  const v = validateDealer(body);
  if (!v.ok) return NextResponse.json({ error: "Form hatalı", errors: v.errors }, { status: 422 });
  await saveLead("bayilik", v.record, env.dealerWebhook);
  return NextResponse.json({ ok: true }, { status: 201 });
}
