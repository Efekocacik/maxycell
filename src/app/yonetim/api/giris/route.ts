import { NextResponse } from "next/server";
import { adminUsers, deviceCookieOptions, guardAdminPost, noStoreHeaders, notPostHandlers, requestCookie, sessionCookieOptions } from "@/lib/adminAuth";
import { dummyHash, MAX_PASSWORD_LENGTH, normalizeEmail, validEmail, verifyPassword } from "@/lib/adminPassword";
import { createDeviceToken, createSession, DEVICE_COOKIE, readDeviceToken, SESSION_COOKIE } from "@/lib/adminSession";
import { KNOWN_DEVICE_FUSE, LOGIN_FUSE, LoginGuard, loginKeys } from "@/lib/adminLoginGuard";
import { audit, UNKNOWN_WHO } from "@/lib/adminAudit";
import { bodyErrorResponse, globalLimited, guardRequest, readJson, resolveClient } from "@/lib/security";

export const dynamic = "force-dynamic";

const isAdminEmail = (email: string) => validEmail(email) && adminUsers().some((u) => u.email === email);
// The owner accounts' counters are never evicted by a flood of logins with made-up e-mails; nor are known devices'
// (only a validly signed device cookie creates one, so there are few).
const guard = new LoginGuard(undefined, undefined, undefined, {
  keep: (key) => key.startsWith("device:") || (key.startsWith("email:") && isAdminEmail(key.slice(6))),
});
const GENERIC = "E-posta ya da şifre hatalı.";

/** With the screen off every other method is a 404 too, like the pages (otherwise Next answers 405 and shows the area exists). */
export const GET = notPostHandlers.GET;
export const HEAD = notPostHandlers.HEAD;
export const PUT = notPostHandlers.PUT;
export const PATCH = notPostHandlers.PATCH;
export const DELETE = notPostHandlers.DELETE;
export const OPTIONS = notPostHandlers.OPTIONS;

export async function POST(req: Request) {
  const gate = await guardAdminPost(req, { needSession: false });
  if (gate instanceof NextResponse) return gate;
  const blocked = guardRequest(req, { scope: "admin-login", limit: 20, maxBytes: 2_000 });
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await readJson(req, 2_000);
  } catch (err) {
    return bodyErrorResponse(err);
  }
  const b = body as { email?: unknown; password?: unknown };
  const email = typeof b.email === "string" ? normalizeEmail(b.email).slice(0, 120) : "";
  const password = typeof b.password === "string" ? b.password : "";
  const ip = resolveClient(req).ip;
  if (!email || !password || password.length > MAX_PASSWORD_LENGTH) return NextResponse.json({ error: GENERIC }, { status: 401, headers: noStoreHeaders });

  // A browser this account logged in from before skips the e-mail lock (strangers who know the e-mail can't lock the
  // owner out); the address lock, the device's own counter and a shop-wide cap still apply.
  const device = readDeviceToken(requestCookie(req, DEVICE_COOKIE), gate.secret, adminUsers(), email);
  const detail = device ? "known device" : undefined;
  const keys = loginKeys(ip, email, device);
  // [address, e-mail] for a new browser, [device] alone for a known one (see loginKeys).
  const accountKey = keys[keys.length - 1];
  const addressKey = device ? undefined : keys[0];
  // Whatever was typed into the e-mail field is logged only when it is an owner account: it may be a mistyped password.
  const who = isAdminEmail(email) ? email : UNKNOWN_WHO;
  // Counted as a failure now, before the password check awaits: requests that overlap while scrypt runs see each
  // other's attempts, so no key gets more than 5 checks per window however many arrive at once.
  const chargedAt = Date.now();
  const wait = guard.charge(keys, chargedAt);
  if (wait > 0) {
    await audit({ who, action: "login", result: "locked", detail, ip });
    const minutes = Math.ceil(wait / 60_000);
    return NextResponse.json({ error: `Çok fazla hatalı deneme. ${minutes} dakika sonra tekrar deneyin.` }, { status: 429, headers: { ...noStoreHeaders, "Retry-After": String(Math.ceil(wait / 1000)) } });
  }

  // Shop-wide fuse, right before the password check and after everything that can turn a request away without one,
  // so it counts exactly the scrypt runs: rotating addresses can't make the shop hash passwords without end.
  const fuse = device ? KNOWN_DEVICE_FUSE : LOGIN_FUSE;
  if (globalLimited(fuse.scope, fuse.limit, fuse.windowMs)) {
    guard.refund(keys, chargedAt); // no password was checked
    await audit({ who, action: "login", result: "limited", detail, ip });
    return NextResponse.json(
      { error: "Çok fazla giriş denemesi; birkaç dakika sonra tekrar deneyin." },
      { status: 429, headers: { ...noStoreHeaders, "Retry-After": String(Math.ceil(fuse.windowMs / 1000)) } },
    );
  }

  const user = adminUsers().find((u) => u.email === email);
  // Unknown e-mails are checked against a dummy hash: the answer takes the same time either way.
  const ok = (await verifyPassword(password, user?.hash ?? dummyHash())) && Boolean(user);
  if (!ok || !user) {
    // The failure was counted up front.
    await audit({ who, action: "login", result: "fail", detail, ip });
    return NextResponse.json({ error: GENERIC }, { status: 401, headers: noStoreHeaders });
  }

  // The account's counter starts over: the e-mail's, or only the device's after a known-device login (the e-mail is
  // left alone then, so the owner logging in mid-attack hands strangers no fresh guesses). The address only gets this
  // attempt's charge back and keeps its history: it may be guessing several accounts.
  guard.succeed(accountKey);
  if (addressKey) guard.refund([addressKey], chargedAt);
  const { token } = createSession(user, gate.secret);
  await audit({ who: email, action: "login", result: "ok", detail, ip });
  const res = NextResponse.json({ ok: true }, { headers: noStoreHeaders });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  // Renewed on every login: 180 days from the last one.
  res.cookies.set(DEVICE_COOKIE, createDeviceToken(user, gate.secret), deviceCookieOptions);
  return res;
}
