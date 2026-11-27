import "server-only";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { env } from "./env";
import { SITE_URL } from "./site";

/**
 * Baseline request hardening for the JSON API routes:
 *  - same-origin check on state-changing requests (CSRF: a foreign page can't post orders)
 *  - per-IP sliding-window rate limit (in-memory; per serverless instance, still blunts floods)
 *  - payload size cap
 * Returns a NextResponse to send back, or null when the request may proceed.
 */

const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 5000;
/** Shop-wide fuses live apart from the per-visitor buckets: a flood of new visitors must never be able to evict them. */
const fuses = new Map<string, number[]>();

/** Addresses that only ever mean "the proxy itself": they say nothing about the visitor. */
const isLocalAddress = (ip: string) => /^(127\.|::1$|::ffff:127\.|0\.0\.0\.0$|fe80:)/i.test(ip);

/**
 * The visitor's address as seen by OUR proxy. A client can send any X-Forwarded-For it likes; proxies append the address
 * they actually saw, so the entry to trust is the one counted from the right (one hop = last entry), never the first.
 * Hosts that pass nothing usable (Passenger behind Apache: Next itself then writes the local socket address) would put
 * every visitor into one shared bucket; those get a browser fingerprint instead: coarse, but it doesn't throttle the whole shop.
 */
export function resolveClient(req: Request): { ip: string; source: "x-forwarded-for" | "x-real-ip" | "fingerprint" } {
  const chain = (req.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const real = req.headers.get("x-real-ip")?.trim();
  const fromChain = chain.length ? chain[Math.max(0, chain.length - env.trustedProxyHops)].slice(0, 64) : "";
  if (fromChain && !isLocalAddress(fromChain)) return { ip: fromChain, source: "x-forwarded-for" };
  // X-Real-IP is only meaningful when our own proxy sets it; on a host that passes client headers through it would be
  // whatever the client wrote (and would reach iyzico as the buyer address), so it is opt-in.
  if (env.trustXRealIp && real && !isLocalAddress(real)) return { ip: real.slice(0, 64), source: "x-real-ip" };
  const fp = createHash("sha1").update(`${req.headers.get("user-agent") ?? ""}|${req.headers.get("accept-language") ?? ""}`).digest("hex").slice(0, 12);
  return { ip: `ua:${fp}`, source: "fingerprint" };
}

export const clientIp = (req: Request) => resolveClient(req).ip;

/** Which header the visitor address came from, for the health report (so a new host can be checked in one call). */
export const clientIpSource = (req: Request) => {
  const { source } = resolveClient(req);
  return source === "fingerprint" ? "none (browser fingerprint)" : source;
};

function hit(map: Map<string, number[]>, key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const hits = (map.get(key) ?? []).filter((t) => now - t < windowMs);
  // A flood must not grow memory: once over the limit the bucket stops recording.
  if (hits.length <= limit) hits.push(now);
  // Re-inserted, so the Map stays in least-recently-used order and eviction drops idle visitors, not active counters.
  map.delete(key);
  map.set(key, hits);
  return hits.length > limit;
}

export function rateLimited(key: string, limit: number, windowMs: number) {
  const limited = hit(buckets, key, limit, windowMs);
  if (buckets.size > MAX_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest) buckets.delete(oldest);
  }
  return limited;
}

/** One quota shared by every visitor: a fuse for endpoints that make the shop backend do work. */
export const globalLimited = (scope: string, limit: number, windowMs: number) => hit(fuses, scope, limit, windowMs);

function sameOrigin(req: Request) {
  let origin: string | null;
  try {
    origin = req.headers.get("origin") ?? (req.headers.get("referer") ? new URL(req.headers.get("referer")!).origin : null);
  } catch {
    return false; // malformed Referer
  }
  if (!origin) return true; // non-browser clients (curl, server-to-server) carry no Origin; cookies aren't involved there
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return false;
  const allowed = new Set([host, new URL(SITE_URL).host]);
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
  /** Server-to-server callbacks (payment providers) legitimately come from another origin. */
  crossSite?: boolean;
}

export function guardRequest(req: Request, opts: GuardOptions): NextResponse | null {
  if (req.method !== "GET" && !opts.crossSite && !sameOrigin(req)) {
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

/** Thrown by readBody: the status to answer with (413 too large, 400 unreadable). */
export class BodyError extends Error {
  constructor(readonly status: 400 | 413) {
    super(status === 413 ? "İstek çok büyük." : "Geçersiz istek");
  }
}

/**
 * The request body as text, read with a byte cap. guardRequest only sees Content-Length; a chunked body has none, and
 * req.json()/req.formData() would buffer it whole, so one request could exhaust the memory of the shared host process.
 */
async function readBytes(req: Request, maxBytes: number): Promise<Buffer> {
  if (!req.body) return Buffer.alloc(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new BodyError(413);
      }
      chunks.push(value);
    }
  } catch (err) {
    throw err instanceof BodyError ? err : new BodyError(400);
  }
  return Buffer.concat(chunks);
}

export const readBody = async (req: Request, maxBytes: number) => (await readBytes(req, maxBytes)).toString("utf8");

/** JSON object body with the same cap; BodyError(400) when it isn't a JSON object (`null`, a number…). */
export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  const text = await readBody(req, maxBytes);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new BodyError(400);
  }
  if (typeof body !== "object" || body === null) throw new BodyError(400);
  return body;
}

/** Form body (urlencoded or multipart, as payment providers post it) with the same cap. */
export async function readForm(req: Request, maxBytes: number): Promise<FormData> {
  const bytes = await readBytes(req, maxBytes);
  try {
    return await new Response(new Uint8Array(bytes), { headers: { "content-type": req.headers.get("content-type") ?? "application/x-www-form-urlencoded" } }).formData();
  } catch {
    throw new BodyError(400);
  }
}

export const bodyErrorResponse = (err: unknown) =>
  NextResponse.json({ error: err instanceof BodyError ? err.message : "Geçersiz istek" }, { status: err instanceof BodyError ? err.status : 400 });

/** Honeypot: real users never fill the hidden "website" field. */
export const isBot = (body: unknown) =>
  typeof body === "object" && body !== null && typeof (body as { website?: unknown }).website === "string" && (body as { website: string }).website.trim() !== "";
