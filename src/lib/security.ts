import "server-only";
import { NextResponse } from "next/server";

/**
 * Baseline request hardening for the JSON API routes:
 *  - same-origin check on state-changing requests (CSRF: a foreign page can't post orders)
 *  - per-IP sliding-window rate limit (in-memory; per serverless instance, still blunts floods)
 *  - payload size cap
 * Returns a NextResponse to send back, or null when the request may proceed.
 */

const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 5000;

export function clientIp(req: Request) {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd ? fwd.split(",")[0] : req.headers.get("x-real-ip") ?? "unknown").trim();
}

export function rateLimited(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > MAX_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest) buckets.delete(oldest);
  }
  return hits.length > limit;
}

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin") ?? (req.headers.get("referer") ? new URL(req.headers.get("referer")!).origin : null);
  if (!origin) return true; // non-browser clients (curl, server-to-server) carry no Origin; cookies aren't involved there
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return false;
  const allowed = new Set([host, process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL).host : ""]);
  try {
    return allowed.has(new URL(origin).host);
  } catch {
    return false;
  }
}

export interface GuardOptions {
  /** Requests allowed per window per IP. */
  limit: number;
  windowMs?: number;
  /** Max request body size in bytes. */
  maxBytes?: number;
  /** Logical bucket name so routes don't share quotas. */
  scope: string;
}

export function guardRequest(req: Request, opts: GuardOptions): NextResponse | null {
  if (req.method !== "GET" && !sameOrigin(req)) {
    return NextResponse.json({ error: "İstek kaynağı doğrulanamadı." }, { status: 403 });
  }
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > (opts.maxBytes ?? 32_000)) {
    return NextResponse.json({ error: "İstek çok büyük." }, { status: 413 });
  }
  if (rateLimited(`${opts.scope}:${clientIp(req)}`, opts.limit, opts.windowMs ?? 60_000)) {
    return NextResponse.json({ error: "Çok fazla istek. Lütfen biraz sonra tekrar deneyin." }, { status: 429, headers: { "Retry-After": "60" } });
  }
  return null;
}

/** Honeypot: real users never fill the hidden "website" field. */
export const isBot = (body: unknown) =>
  typeof body === "object" && body !== null && typeof (body as { website?: unknown }).website === "string" && (body as { website: string }).website.trim() !== "";
