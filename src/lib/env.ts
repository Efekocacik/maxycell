import "server-only";
import { checkEnv, type EnvIssue } from "./envRules";
import path from "node:path";
import { CONFIGURED_SITE_URL, SITE_URL } from "./site";

/**
 * Typed, trimmed server environment. Every secret is read here once; the rest of the code imports `env`
 * instead of touching process.env. Nothing in this file may be imported from a client component
 * ("server-only" makes the build fail if that ever happens).
 *
 * Public, browser-safe settings (NEXT_PUBLIC_*) live in site.ts / shipping.ts / company.ts.
 */
const read = (key: string) => process.env[key]?.trim() || undefined;

const production = process.env.NODE_ENV === "production";
const localSite = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(new URL(SITE_URL).hostname);
/**
 * The real live site: a production build that is configured for a public address (any host), or the Vercel
 * production deployment. Local `next start` and CI run against localhost and are not "live".
 * Live sites can never switch on fake card payments.
 */
const liveDeployment = process.env.VERCEL_ENV === "production" || (production && !localSite);

export const env = {
  production,
  liveDeployment,

  wooUrl: read("WOO_URL")?.replace(/\/$/, ""),
  wooKey: read("WOO_CONSUMER_KEY"),
  wooSecret: read("WOO_CONSUMER_SECRET"),
  /** Optional: pin the store's card gateway id. Left empty, the storefront uses whichever online gateway the store lists. */
  storeCardGateway: read("WOO_STORE_CARD_GATEWAY"),
  /** Slug of the store checkout page (…/<slug>/order-pay/…). Only used when the store hands back no payment link. */
  storeCheckoutPath: (read("WOO_CHECKOUT_PATH") ?? "checkout").replace(/^\/+|\/+$/g, ""),
  /** "1" once docs/magaza-kart.md snippet runs on the store: its pay page then rebuilds the cart itself, so several products can be paid by card. */
  storeCartRestore: read("STORE_CART_RESTORE") === "1",

  iyzicoKey: read("IYZICO_API_KEY"),
  iyzicoSecret: read("IYZICO_SECRET_KEY"),
  iyzicoBaseUrl: read("IYZICO_BASE_URL") ?? "https://sandbox-api.iyzipay.com",
  /** Fake card payments exist for local development and CI only; the live Vercel deployment can never enable them. */
  simulateCards: read("IYZICO_SIMULATE") === "1" && !liveDeployment,
  /** "onsite" = card form on this site (card data passes through our server). Default: iyzico's hosted payment page. */
  iyzicoOnsite: read("IYZICO_CHECKOUT") === "onsite",
  simulateDecline: read("IYZICO_SIMULATE_DECLINE") === "1" && !liveDeployment,

  /** Proxies in front of the app that append to X-Forwarded-For (Caddy / Apache / Nginx = 1; Cloudflare + one more = 2). */
  trustedProxyHops: Math.min(5, Math.max(1, Math.floor(Number(read("TRUSTED_PROXY_HOPS")) || 1))),
  /** Fuse for the whole shop: orders accepted per hour across all visitors. */
  orderHourlyCap: Math.max(10, Math.floor(Number(read("ORDER_HOURLY_CAP")) || 200)),

  orderCookieSecret: read("ORDER_COOKIE_SECRET"),
  healthToken: read("HEALTH_TOKEN"),
  membershipWebhook: read("MEMBERSHIP_WEBHOOK_URL"),
  /** Dealer applications go here; falls back to the membership webhook so one Google Sheet can serve both. */
  dealerWebhook: read("DEALER_WEBHOOK_URL") ?? read("MEMBERSHIP_WEBHOOK_URL"),

  /**
   * Where local files (Privé requests, local-mode orders) are kept. Point DATA_DIR at a folder OUTSIDE the app
   * folder on shared hosting, otherwise redeploying (which replaces the app folder) deletes them.
   */
  dataDir: read("DATA_DIR") ?? path.join(process.cwd(), ".data"),
  dataDirIsCustom: Boolean(read("DATA_DIR")),
} as const;

/** Problems with the running configuration (names and messages only, never values). */
export function envIssues(): EnvIssue[] {
  // NEXT_PUBLIC_* values are baked in at build time and are not necessarily present in the runtime environment.
  return checkEnv({ ...process.env, NEXT_PUBLIC_SITE_URL: CONFIGURED_SITE_URL }, { production: liveDeployment });
}
