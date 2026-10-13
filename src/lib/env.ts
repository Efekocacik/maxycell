import "server-only";
import { checkEnv, type EnvIssue } from "./envRules";

/**
 * Typed, trimmed server environment. Every secret is read here once; the rest of the code imports `env`
 * instead of touching process.env. Nothing in this file may be imported from a client component
 * ("server-only" makes the build fail if that ever happens).
 *
 * Public, browser-safe settings (NEXT_PUBLIC_*) live in site.ts / shipping.ts / company.ts.
 */
const read = (key: string) => process.env[key]?.trim() || undefined;

const production = process.env.NODE_ENV === "production";
/** The real live deployment on Vercel (not previews, not local `next start`). */
const liveDeployment = process.env.VERCEL_ENV === "production";

export const env = {
  production,
  liveDeployment,

  wooUrl: read("WOO_URL")?.replace(/\/$/, ""),
  wooKey: read("WOO_CONSUMER_KEY"),
  wooSecret: read("WOO_CONSUMER_SECRET"),
  storeCardGateway: read("WOO_STORE_CARD_GATEWAY") ?? "iyzico",

  iyzicoKey: read("IYZICO_API_KEY"),
  iyzicoSecret: read("IYZICO_SECRET_KEY"),
  iyzicoBaseUrl: read("IYZICO_BASE_URL") ?? "https://sandbox-api.iyzipay.com",
  /** Fake card payments exist for local development and CI only; the live Vercel deployment can never enable them. */
  simulateCards: read("IYZICO_SIMULATE") === "1" && !liveDeployment,
  simulateDecline: read("IYZICO_SIMULATE_DECLINE") === "1" && !liveDeployment,

  orderCookieSecret: read("ORDER_COOKIE_SECRET"),
  healthToken: read("HEALTH_TOKEN"),
  membershipWebhook: read("MEMBERSHIP_WEBHOOK_URL"),
} as const;

/** Problems with the running configuration (names and messages only, never values). */
export function envIssues(): EnvIssue[] {
  return checkEnv(process.env, { production: liveDeployment });
}
