/**
 * Owner-screen sessions: a signed, HttpOnly cookie (no server-side store), plus a CSRF token derived from it.
 * Pure functions with the secret and the user list passed in, so the unit tests need no environment.
 *
 * The session is bound to a fingerprint of the user's password hash: changing the password (or removing the user from
 * ADMIN_USERS) ends every open session of that user at once. Changing ADMIN_SESSION_SECRET ends all sessions.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";
import { safeEqual, signToken, verifyToken } from "./signed";
import type { AdminUser } from "./adminPassword";

export const SESSION_COOKIE = "mxc_admin";
/** The cookie is only sent to the owner area (pages and its API both live under /yonetim). */
export const SESSION_PATH = "/yonetim";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
const BIND = "maxycell-admin-session";

export interface AdminSession {
  email: string;
  /** Session id: CSRF tokens and logout are tied to it. */
  jti: string;
  /** Issued at (epoch seconds). */
  iat: number;
}

interface Payload {
  e: string;
  f: string;
  j: string;
  iat: number;
}

const fingerprint = (hash: string) => createHash("sha256").update(hash).digest("base64url").slice(0, 16);

/** Sessions ended with "Çıkış" before they expired (per process; the cookie itself is deleted too). */
const revoked = new Map<string, number>();

export function createSession(user: AdminUser, secret: string, now = Date.now()): { token: string; session: AdminSession } {
  const jti = randomBytes(16).toString("base64url");
  const iat = Math.floor(now / 1000);
  const token = signToken({ e: user.email, f: fingerprint(user.hash), j: jti, iat } satisfies Payload, secret, BIND, SESSION_TTL_SECONDS, now);
  return { token, session: { email: user.email, jti, iat } };
}

export function readSession(token: string | undefined, secret: string, users: AdminUser[], now = Date.now()): AdminSession | undefined {
  const p = verifyToken<Payload>(token, secret, BIND, now);
  if (!p || typeof p.e !== "string" || typeof p.j !== "string" || typeof p.f !== "string" || typeof p.iat !== "number") return undefined;
  const user = users.find((u) => u.email === p.e);
  if (!user || fingerprint(user.hash) !== p.f) return undefined;
  const until = revoked.get(p.j);
  if (until && until > now) return undefined;
  return { email: p.e, jti: p.j, iat: p.iat };
}

export function revokeSession(session: AdminSession, now = Date.now()) {
  for (const [k, until] of revoked) if (until <= now) revoked.delete(k);
  if (revoked.size < 10_000) revoked.set(session.jti, (session.iat + SESSION_TTL_SECONDS) * 1000);
}

/** CSRF token for state-changing requests: only someone who can read the page of this session can know it. */
export const csrfToken = (session: AdminSession, secret: string) => createHmac("sha256", secret).update(`csrf\n${session.jti}`).digest("base64url");

export const csrfValid = (session: AdminSession, secret: string, presented: string | null | undefined) => safeEqual(presented, csrfToken(session, secret));
