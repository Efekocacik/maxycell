import { NextResponse } from "next/server";
import { iyzicoConfigured } from "@/lib/iyzico";
import { env } from "@/lib/env";
import { orderMode } from "@/lib/orders";
import { safeEqual } from "@/lib/signed";
import { guardRequest } from "@/lib/security";
import { reconcilePayments } from "@/lib/settle";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const noStore = { "Cache-Control": "no-store" };
let running = false;

/** Token from `Authorization: Bearer …` or `X-Reconcile-Token`. Never from the query string (URLs end up in logs). */
function presentedToken(req: Request) {
  const auth = req.headers.get("authorization");
  return auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : req.headers.get("x-reconcile-token");
}

/**
 * Settles card orders whose customer paid on iyzico's page but never came back, and cancels abandoned ones.
 * Meant for a cPanel cron job every 10 minutes:
 *
 *   curl -fsS -X POST -H "Authorization: Bearer $RECONCILE_TOKEN" https://www.maxycell.com.tr/api/payments/iyzico/reconcile
 *
 * Answers with counts only (no customer data). Without a configured token the endpoint does not exist (404).
 */
async function run(req: Request) {
  if (!env.reconcileToken) return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  // Cron jobs call from the server itself, so the origin check does not apply; the rate limit still does.
  const blocked = guardRequest(req, { scope: "iyzico-reconcile", limit: 20, crossSite: true });
  if (blocked) return blocked;
  if (!safeEqual(presentedToken(req), env.reconcileToken)) return NextResponse.json({ error: "Yetkisiz" }, { status: 401, headers: noStore });
  if (!iyzicoConfigured || orderMode() !== "woocommerce") return NextResponse.json({ ok: true, active: false, reason: "Kart ödemesi bu sitede kapalı" }, { headers: noStore });
  if (running) return NextResponse.json({ ok: true, busy: true }, { status: 202, headers: noStore });
  running = true;
  try {
    return NextResponse.json({ ok: true, active: true, ...(await reconcilePayments()) }, { headers: noStore });
  } catch (err) {
    console.error("[reconcile] failed", (err as Error).message);
    return NextResponse.json({ ok: false, error: "Uzlaştırma çalışmadı, günlüğe bakın" }, { status: 502, headers: noStore });
  } finally {
    running = false;
  }
}

export const POST = run;
// cron one-liners often default to GET; the token requirement is what protects it.
export const GET = run;
