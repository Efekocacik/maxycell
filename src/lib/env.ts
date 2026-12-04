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

const iyzicoKey = read("IYZICO_API_KEY");
const iyzicoSecret = read("IYZICO_SECRET_KEY");
const iyzicoBaseUrl = read("IYZICO_BASE_URL") ?? "https://sandbox-api.iyzipay.com";
/** Payments would go through iyzico's test environment (test host or test keys). */
const iyzicoSandbox = Boolean(iyzicoKey && iyzicoSecret) && (iyzicoKey!.startsWith("sandbox-") || iyzicoSecret!.startsWith("sandbox-") || !iyzicoBaseUrl.includes("://api.iyzipay.com"));
/**
 * Test keys on the live site would write "paid" orders into the real store for fake money. They are ignored (card payment
 * stays off, /api/health reports an error) unless IYZICO_ALLOW_SANDBOX_ON_LIVE=1, e.g. for iyzico's own review. Even then
 * every such order is held (on-hold, marked TEST) instead of being released for shipping.
 */
const iyzicoAllowSandboxOnLive = read("IYZICO_ALLOW_SANDBOX_ON_LIVE") === "1";
const iyzicoSandboxBlocked = liveDeployment && iyzicoSandbox && !iyzicoAllowSandboxOnLive;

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

  iyzicoKey: iyzicoSandboxBlocked ? undefined : iyzicoKey,
  iyzicoSecret: iyzicoSandboxBlocked ? undefined : iyzicoSecret,
  iyzicoBaseUrl,
  iyzicoSandbox,
  /** Sandbox keys were supplied on the live site and are being ignored. */
  iyzicoSandboxBlocked,
  /** Live site running on test keys by explicit opt-in: orders stay on hold, nothing ships. */
  iyzicoSandboxOnLive: liveDeployment && iyzicoSandbox && iyzicoAllowSandboxOnLive,
  /** Fake card payments exist for local development and CI only; the live Vercel deployment can never enable them. */
  simulateCards: read("IYZICO_SIMULATE") === "1" && !liveDeployment,
  /**
   * "onsite" = card form on this site (card data passes through our server: PCI scope, and the site's CSP form-action
   * blocks the bank page). Development only; the live site always uses iyzico's hosted payment page.
   */
  iyzicoOnsite: read("IYZICO_CHECKOUT") === "onsite" && !liveDeployment,
  simulateDecline: read("IYZICO_SIMULATE_DECLINE") === "1" && !liveDeployment,

  /** Proxies in front of the app that append to X-Forwarded-For (Caddy / Apache / Nginx = 1; Cloudflare + one more = 2). */
  trustedProxyHops: Math.min(5, Math.max(1, Math.floor(Number(read("TRUSTED_PROXY_HOPS")) || 1))),
  /** Read the visitor address from X-Real-IP (only when the host's own proxy sets it; see docs/guvenlik.md). */
  trustXRealIp: read("TRUST_X_REAL_IP") === "1",
  /** Fuse for the whole shop: orders accepted per hour across all visitors. */
  orderHourlyCap: Math.max(10, Math.floor(Number(read("ORDER_HOURLY_CAP")) || 200)),

  orderCookieSecret: read("ORDER_COOKIE_SECRET"),
  healthToken: read("HEALTH_TOKEN"),
  /** Bearer token for the payment reconciliation endpoint (cron). Falls back to HEALTH_TOKEN so one secret is enough. */
  reconcileToken: read("RECONCILE_TOKEN") ?? read("HEALTH_TOKEN"),
  membershipWebhook: read("MEMBERSHIP_WEBHOOK_URL"),
  /** Dealer applications go here; falls back to the membership webhook so one Google Sheet can serve both. */
  dealerWebhook: read("DEALER_WEBHOOK_URL") ?? read("MEMBERSHIP_WEBHOOK_URL"),

  /**
   * Where local files (Privé requests, local-mode orders) are kept. Point DATA_DIR at a folder OUTSIDE the app
   * folder on shared hosting, otherwise redeploying (which replaces the app folder) deletes them.
   */
  dataDir: read("DATA_DIR") ?? path.join(process.cwd(), ".data"),
  dataDirIsCustom: Boolean(read("DATA_DIR")),

  /**
   * Owner screen (/yonetim). ADMIN_USERS = "email:scrypt…" entries (npm run admin:sifre); empty = the area does not exist (404).
   * ADMIN_SESSION_SECRET signs its session cookie and must differ from every other secret.
   */
  adminUsers: read("ADMIN_USERS"),
  adminSessionSecret: read("ADMIN_SESSION_SECRET"),
  /**
   * WooCommerce REST key for the owner screen ONLY (live status, notes, buttons). Deliberately separate from
   * WOO_CONSUMER_KEY/SECRET: these never change orderMode, wooConfigured or checkout.
   */
  wooAdminKey: read("WOO_ADMIN_KEY"),
  wooAdminSecret: read("WOO_ADMIN_SECRET"),
  /** "1" = show the action buttons (the key must have Read/Write permission). */
  wooAdminWrite: read("WOO_ADMIN_WRITE") === "1",

  /**
   * Sentos (stock/order system). SENTOS_URL = the panel address (https://<firma>.sentos.com.tr), key and secret from
   * Sentos → Hesabım. With all three set the owner screen shows the connection; SENTOS_ORDER_PUSH=1 also files every
   * paid / accepted site order in Sentos under the "Maxycell" sales channel (see docs/sentos.md: test before switching on,
   * the store connection may already import the same orders).
   */
  sentosUrl: read("SENTOS_URL")?.replace(/\/$/, ""),
  sentosKey: read("SENTOS_API_KEY"),
  sentosSecret: read("SENTOS_API_SECRET"),
  sentosPush: read("SENTOS_ORDER_PUSH") === "1",
  /** Optional: the Sentos sales channel / warehouse ids. Left empty, the panel finds or creates "Maxycell" and uses the first warehouse. */
  sentosChannelId: Number(read("SENTOS_CHANNEL_ID")) > 0 ? Math.floor(Number(read("SENTOS_CHANNEL_ID"))) : undefined,
  sentosWarehouseId: Number(read("SENTOS_WAREHOUSE_ID")) > 0 ? Math.floor(Number(read("SENTOS_WAREHOUSE_ID"))) : undefined,
} as const;

/** Problems with the running configuration (names and messages only, never values). */
export function envIssues(): EnvIssue[] {
  // NEXT_PUBLIC_* values are baked in at build time and are not necessarily present in the runtime environment.
  return checkEnv({ ...process.env, NEXT_PUBLIC_SITE_URL: CONFIGURED_SITE_URL }, { production: liveDeployment });
}
