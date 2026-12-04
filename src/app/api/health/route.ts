import { NextResponse } from "next/server";
import { cardMode, iyzicoConfigured } from "@/lib/iyzico";
import { orderMode } from "@/lib/orders";
import { getCatalogReport } from "@/lib/catalog";
import { companyIsPlaceholder } from "@/data/company";
import { env, envIssues } from "@/lib/env";
import { safeEqual } from "@/lib/signed";
import { SITE_URL } from "@/lib/site";
import { clientIpSource, guardRequest } from "@/lib/security";
import { adminEnabled } from "@/lib/adminAuth";
import { probeStoreRead, storeCapability } from "@/lib/wooAdmin";
import { sentosConfigured } from "@/lib/sentos";
import { orderLogWritable } from "@/lib/orderLog";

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

  // A live site without its store settings serves pages but can't take a single order: that is an outage, and an
  // uptime monitor has to see it. Only a yes/no leaves the server, never what is missing.
  const storeMissing = env.liveDeployment && orderMode() === "local";
  const authorized = env.healthToken ? safeEqual(presentedToken(req), env.healthToken) : !env.production;
  if (!authorized) return NextResponse.json(storeMissing ? { ok: false, orders: "unavailable" } : { ok: true }, { status: storeMissing ? 503 : 200, headers: noStore });

  type Report = Awaited<ReturnType<typeof getCatalogReport>>;
  let catalog: { count: number; live: number; inStock: number; source: string; unboundSkus: string[]; unmatchedStoreCount: number; unmatchedStoreProducts: Report["unmatchedStoreProducts"]; storeSkuIssues: Report["storeSkuIssues"]; packs: Report["packs"] } | { error: string };
  try {
    // `live` = models bound to a store product (sold out or not), `inStock` = what a customer can buy right now,
    // `unboundSkus` = single cards without a store product, `unmatchedStoreProducts` = store Maxycell products bound to
    // no site SKU (id, store SKU, title; first 50, `unmatchedStoreCount` = all of them): a newly added product shows here,
    // `storeSkuIssues` = store products whose KD-MAXY SKU was not bound (title contradicts it, hand-set id won, duplicate),
    // `packs` = the 2–5 card packs (total, bound, boundByStoreSku, inStock, `missing`: hand-set id not returned, `conflicts`: id used twice).
    const r = await getCatalogReport();
    catalog = { count: r.total, live: r.bound, inStock: r.inStock, source: r.source, unboundSkus: r.unboundSkus, unmatchedStoreCount: r.unmatchedStoreProducts.length, unmatchedStoreProducts: r.unmatchedStoreProducts.slice(0, 50), storeSkuIssues: r.storeSkuIssues.slice(0, 50), packs: r.packs };
  } catch (err) {
    catalog = { error: (err as Error).message.slice(0, 120) };
  }
  const prodHost = env.iyzicoBaseUrl.includes("://api.iyzipay.com");
  // Owner screen (/yonetim): yes/no and capabilities only, never a key, a user or an order.
  const storeRead = adminEnabled() ? await probeStoreRead() : "unknown";
  const cap = storeCapability();
  const issues = envIssues();
  return NextResponse.json(
    {
      ok: !storeMissing,
      time: new Date().toISOString(),
      // Where the settings came from (app.js on cPanel): home = ~/maxycell-ayarlar.env (survives updates), app, runtime,
      // environment (cPanel screen), none. Absent outside the cPanel package.
      settings: process.env.MAXYCELL_SETTINGS_SOURCE ?? null,
      siteUrl: SITE_URL,
      orders: orderMode(),
      card: cardMode(),
      iyzico: {
        configured: iyzicoConfigured,
        environment: iyzicoConfigured ? (prodHost ? "production" : "sandbox") : null,
        // Test keys were supplied on the live site and are being ignored (card stays off); the reason is also in `warnings`.
        sandboxBlocked: env.iyzicoSandboxBlocked,
        // Test keys are active on the live site by explicit opt-in: every card order is held, nothing may ship.
        sandboxOnLive: env.iyzicoSandboxOnLive,
      },
      // Whether the cron endpoint exists (404 without a token); a yes/no only, never the token.
      reconcile: { tokenConfigured: Boolean(env.reconcileToken) },
      simulation: env.simulateCards,
      legalInfoComplete: !companyIsPlaceholder,
      orderCookieSecret: Boolean(env.orderCookieSecret),
      membershipStorage: env.membershipWebhook ? "webhook" : env.dataDirIsCustom ? "file" : "ephemeral",
      admin: {
        enabled: adminEnabled(),
        storeKey: { configured: cap.configured, read: cap.configured ? storeRead : null, write: cap.write, writeDenied: cap.writeDenied },
        orderLogWritable: await orderLogWritable(),
        // true = DATA_DIR is set; false = the default <cwd>/.data, which a cPanel update deletes (runtime/ is replaced).
        // A yes/no only, never the path (it names the hosting account).
        dataDirCustom: env.dataDirIsCustom,
      },
      sentos: { configured: sentosConfigured(), orderPush: env.sentosPush },
      dealerStorage: env.dealerWebhook ? "webhook" : env.dataDirIsCustom ? "file" : "ephemeral",
      catalog,
      // Which header carries the visitor address on this host (rate limits depend on it). "none" = see TRUSTED_PROXY_HOPS in docs/guvenlik.md.
      network: { clientIpSource: clientIpSource(req), trustedProxyHops: env.trustedProxyHops },
      // Names and messages only, never values.
      warnings: issues.map((i) => `${i.level === "error" ? "HATA" : "Uyarı"} · ${i.key}: ${i.message}`),
    },
    { status: storeMissing ? 503 : 200, headers: noStore },
  );
}
