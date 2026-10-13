import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Tiny HMAC-SHA256 signed token: `base64url(json).base64url(mac)`.
 * The MAC covers a caller-chosen `bind` string (e.g. the order id) as well as the payload, so a token minted
 * for one purpose can't be replayed for another. Tokens carry their own expiry.
 */
const b64 = (buf: Buffer | string) => Buffer.from(buf).toString("base64url");
const mac = (secret: string, bind: string, body: string) => createHmac("sha256", secret).update(`${bind}\n${body}`).digest();

export function signToken(payload: unknown, secret: string, bind: string, ttlSeconds: number, now = Date.now()): string {
  const body = b64(JSON.stringify({ p: payload, exp: Math.floor(now / 1000) + ttlSeconds }));
  return `${body}.${b64(mac(secret, bind, body))}`;
}

export function verifyToken<T>(token: string | undefined, secret: string, bind: string, now = Date.now()): T | undefined {
  if (!token || token.length > 6000) return undefined;
  const [body, tag, extra] = token.split(".");
  if (!body || !tag || extra !== undefined) return undefined;
  const expected = mac(secret, bind, body);
  let given: Buffer;
  try {
    given = Buffer.from(tag, "base64url");
  } catch {
    return undefined;
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
  try {
    const { p, exp } = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { p: T; exp: number };
    if (typeof exp !== "number" || exp * 1000 < now) return undefined;
    return p;
  } catch {
    return undefined;
  }
}

/** Constant-time string comparison for bearer tokens. */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ha = createHmac("sha256", "cmp").update(a).digest();
  const hb = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(ha, hb);
}
