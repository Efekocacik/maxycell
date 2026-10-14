import { NextResponse } from "next/server";
import { cardMode, iyzicoConfigured } from "@/lib/iyzico";
import { orderMode } from "@/lib/orders";
import { getCatalog } from "@/lib/catalog";
import { companyIsPlaceholder } from "@/data/company";
import { env, envIssues } from "@/lib/env";
import { safeEqual } from "@/lib/signed";
import { SITE_URL } from "@/lib/site";
import { clientIpSource, guardRequest } from "@/lib/security";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/** Token from `Authorization: Bearer …` or `X-Health-Token`. Never from the query string (URLs end up in logs). */
function presentedToken(req: Request) {
  const auth = req.headers.get("authorization");
  return auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : req.headers.get("x-health-token");
}

/**
 * Deployment self-check.
 *  - Everyone gets `{ ok: true }` (uptime monitors need nothing more).
 *  - The integration report (which backends are live, what is misconfigured) needs HEALTH_TOKEN,
 *    because it tells an attacker exactly which systems sit behind the shop.
 *  - Without a token configured the report is only available outside production.
 *
 *    curl -H "Authorization: Bearer $HEALTH_TOKEN" https://www.maxycell.com.tr/api/health
 */
export async function GET(req: Request) {
  const blocked = guardRequest(req, { scope: "health", limit: 30 });
  if (blocked) return blocked;

  const authorized = env.healthToken ? safeEqual(presentedToken(req), env.healthToken) : !env.production;
  if (!authorized) return NextResponse.json({ ok: true }, { headers: noStore });

  let catalog: { count: number; live: number } | { error: string };
  try {
    const products = await getCatalog();
    catalog = { count: products.length, live: products.filter((p) => p.wooId).length };
  } catch (err) {
    catalog = { error: (err as Error).message.slice(0, 120) };
  }
  const prodHost = env.iyzicoBaseUrl.includes("://api.iyzipay.com");
  const issues = envIssues();
  return NextResponse.json(
    {
      ok: true,
      time: new Date().toISOString(),
      siteUrl: SITE_URL,
      orders: orderMode(),
      card: cardMode(),
      iyzico: { configured: iyzicoConfigured, environment: iyzicoConfigured ? (prodHost ? "production" : "sandbox") : null },
      simulation: env.simulateCards,
      legalInfoComplete: !companyIsPlaceholder,
      orderCookieSecret: Boolean(env.orderCookieSecret),
      membershipStorage: env.membershipWebhook ? "webhook" : env.dataDirIsCustom ? "file" : "ephemeral",
      dealerStorage: env.dealerWebhook ? "webhook" : env.dataDirIsCustom ? "file" : "ephemeral",
      catalog,
      // Which header carries the visitor address on this host (rate limits depend on it). "none" = see TRUSTED_PROXY_HOPS in docs/guvenlik.md.
      network: { clientIpSource: clientIpSource(req), trustedProxyHops: env.trustedProxyHops },
      // Names and messages only, never values.
      warnings: issues.map((i) => `${i.level === "error" ? "HATA" : "Uyarı"} · ${i.key}: ${i.message}`),
    },
    { headers: noStore },
  );
}
