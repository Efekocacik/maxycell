import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { env } from "./env";
import { parseAdminUsers, type AdminUser } from "./adminPassword";
import { csrfToken, csrfValid, DEVICE_PATH, DEVICE_TTL_SECONDS, readSession, SESSION_COOKIE, SESSION_PATH, SESSION_TTL_SECONDS, type AdminSession } from "./adminSession";
import { SITE_URL } from "./site";

/**
 * Gatekeeping for /yonetim. The area exists only when ADMIN_USERS holds at least one valid user AND
 * ADMIN_SESSION_SECRET is a usable secret (32+ characters, not reused from another setting); otherwise every page
 * and API under /yonetim answers 404, exactly like a path that was never built.
 */
let logged = false;

function config(): { users: AdminUser[]; secret: string } | undefined {
  const { users, invalid } = parseAdminUsers(env.adminUsers);
  const secret = env.adminSessionSecret ?? "";
  const reused = [env.orderCookieSecret, env.healthToken, env.reconcileToken, env.wooSecret, env.wooAdminSecret, env.iyzicoSecret].some((s) => s && s === secret);
  const usable = users.length > 0 && secret.length >= 32 && !reused;
  if (env.adminUsers && !logged) {
    logged = true;
    if (invalid.length) console.error(`[yonetim] ${invalid.length} ADMIN_USERS entries are invalid and ignored`);
    if (!usable) console.error("[yonetim] owner screen is OFF: ADMIN_SESSION_SECRET missing, shorter than 32 characters or reused from another secret");
  }
  return usable ? { users, secret } : undefined;
}

export const adminEnabled = () => Boolean(config());
export const adminUsers = () => config()?.users ?? [];
export const adminSecret = () => config()?.secret;

export const noStoreHeaders = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow" } as const;

export const notFoundResponse = () => NextResponse.json({ error: "Bulunamadı" }, { status: 404, headers: noStoreHeaders });

/**
 * The other HTTP methods of the POST-only admin APIs. Without them Next answers 405 (and OPTIONS 204 with an Allow
 * header) before any of our code runs, which tells a scanner the area is built in even while it is switched off.
 */
const notPost = async () =>
  config() ? NextResponse.json({ error: "Yalnızca POST" }, { status: 405, headers: { ...noStoreHeaders, Allow: "POST" } }) : notFoundResponse();
export const notPostHandlers = { GET: notPost, HEAD: notPost, PUT: notPost, PATCH: notPost, DELETE: notPost, OPTIONS: notPost } as const;

export async function currentSession(): Promise<AdminSession | undefined> {
  const cfg = config();
  if (!cfg) return undefined;
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  return readSession(raw, cfg.secret, cfg.users);
}

/** For pages: 404 when the area is off, the login page when there is no valid session. */
export async function requirePageSession(): Promise<{ session: AdminSession; csrf: string }> {
  const cfg = config();
  if (!cfg) notFound();
  const session = await currentSession();
  if (!session) redirect("/yonetim/giris");
  return { session, csrf: csrfToken(session, cfg.secret) };
}

/**
 * Origin AND Host must name this site. Unlike the public API (which lets header-less server clients through), a
 * state-changing owner request must come from a browser page of this very site.
 */
export function strictSameOrigin(req: Request): boolean {
  let origin = req.headers.get("origin");
  if (!origin) {
    const ref = req.headers.get("referer");
    if (!ref) return false;
    try {
      origin = new URL(ref).origin;
    } catch {
      return false;
    }
  }
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return false;
  try {
    const o = new URL(origin).host;
    return o === host || o === new URL(SITE_URL).host;
  } catch {
    return false;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "strict" as const,
  path: SESSION_PATH,
  maxAge: SESSION_TTL_SECONDS,
};

/** The known-device cookie (see adminSession.ts): same flags as the session, but long-lived and sent to the login endpoint only. */
export const deviceCookieOptions = {
  httpOnly: true,
  secure: sessionCookieOptions.secure,
  sameSite: "strict" as const,
  path: DEVICE_PATH,
  maxAge: DEVICE_TTL_SECONDS,
};

/** One cookie straight from the request header (route handlers get a plain Request; no request-scope store needed). */
export function requestCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i < 0 || part.slice(0, i).trim() !== name) continue;
    const raw = part.slice(i + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}

/**
 * For state-changing API routes: POST only (other methods: notPostHandlers), the area must exist, Origin/Host
 * must match, the session cookie must verify and the CSRF header must belong to that session.
 */
export async function guardAdminPost(req: Request, { needSession = true } = {}): Promise<{ session?: AdminSession; secret: string } | NextResponse> {
  const cfg = config();
  if (!cfg) return notFoundResponse();
  if (req.method !== "POST") return NextResponse.json({ error: "Yalnızca POST" }, { status: 405, headers: noStoreHeaders });
  if (!strictSameOrigin(req)) return NextResponse.json({ error: "İstek kaynağı doğrulanamadı." }, { status: 403, headers: noStoreHeaders });
  if (!needSession) return { secret: cfg.secret };
  const session = await currentSession();
  if (!session) return NextResponse.json({ error: "Oturum süresi doldu, yeniden giriş yapın." }, { status: 401, headers: noStoreHeaders });
  if (!csrfValid(session, cfg.secret, req.headers.get("x-csrf-token"))) return NextResponse.json({ error: "Güvenlik doğrulaması başarısız; sayfayı yenileyin." }, { status: 403, headers: noStoreHeaders });
  return { session, secret: cfg.secret };
}
