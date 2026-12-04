import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/signed";
import { guardRequest } from "@/lib/security";
import { noteSentosPaused, sentosConfigured, syncSentos } from "@/lib/sentos";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const noStore = { "Cache-Control": "no-store" };

/** Token from `Authorization: Bearer …` or `X-Reconcile-Token`. Never from the query string (URLs end up in logs). */
function presentedToken(req: Request) {
  const auth = req.headers.get("authorization");
  return auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : req.headers.get("x-reconcile-token");
}

/**
 * Files paid / accepted site orders in Sentos and cancels there what was cancelled on the store. For a cPanel cron job
 * every 10 minutes (same token as the payment reconciliation):
 *
 *   curl -fsS -X POST -H "Authorization: Bearer $RECONCILE_TOKEN" https://www.maxycell.com.tr/api/sentos/sync
 *
 * Answers with counts only. Without a token, or with Sentos not set up, the endpoint does not exist (404).
 */
async function run(req: Request) {
  if (!env.reconcileToken || !sentosConfigured()) return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  const blocked = guardRequest(req, { scope: "sentos-sync", limit: 20, crossSite: true });
  if (blocked) return blocked;
  if (!safeEqual(presentedToken(req), env.reconcileToken)) return NextResponse.json({ error: "Yetkisiz" }, { status: 401, headers: noStore });
  if (!env.sentosPush) {
    // Remembered, so switching it on again does not send the orders of the off period.
    await noteSentosPaused();
    return NextResponse.json({ ok: true, active: false, reason: "SENTOS_ORDER_PUSH kapalı" }, { headers: noStore });
  }
  const out = await syncSentos("(zamanlanmış görev)");
  return NextResponse.json(
    { ok: out.ok, active: true, sent: out.sent ?? 0, undone: out.undone ?? 0, failed: out.failed ?? 0, message: out.message },
    { status: out.ok ? 200 : out.status, headers: noStore },
  );
}

export const POST = run;
// cron one-liners often default to GET; the token requirement is what protects it.
export const GET = run;
