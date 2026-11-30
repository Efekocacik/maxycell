import { NextResponse } from "next/server";
import { adminUsers, guardAdminPost, noStoreHeaders, notPostHandlers, sessionCookieOptions } from "@/lib/adminAuth";
import { dummyHash, MAX_PASSWORD_LENGTH, normalizeEmail, validEmail, verifyPassword } from "@/lib/adminPassword";
import { createSession, SESSION_COOKIE } from "@/lib/adminSession";
import { LoginGuard, loginKeys } from "@/lib/adminLoginGuard";
import { audit, UNKNOWN_WHO } from "@/lib/adminAudit";
import { bodyErrorResponse, guardRequest, readJson, resolveClient } from "@/lib/security";

export const dynamic = "force-dynamic";

const isAdminEmail = (email: string) => validEmail(email) && adminUsers().some((u) => u.email === email);
// The owner accounts' counters are never evicted by a flood of logins with made-up e-mails.
const guard = new LoginGuard(undefined, undefined, undefined, { keep: (key) => key.startsWith("email:") && isAdminEmail(key.slice(6)) });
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

  const keys = loginKeys(ip, email);
  // Whatever was typed into the e-mail field is logged only when it is an owner account: it may be a mistyped password.
  const who = isAdminEmail(email) ? email : UNKNOWN_WHO;
  const wait = guard.check(keys);
  if (wait > 0) {
    await audit({ who, action: "login", result: "locked", ip });
    const minutes = Math.ceil(wait / 60_000);
    return NextResponse.json({ error: `Çok fazla hatalı deneme. ${minutes} dakika sonra tekrar deneyin.` }, { status: 429, headers: { ...noStoreHeaders, "Retry-After": String(Math.ceil(wait / 1000)) } });
  }

  const user = adminUsers().find((u) => u.email === email);
  // Unknown e-mails are checked against a dummy hash: the answer takes the same time either way.
  const ok = verifyPassword(password, user?.hash ?? dummyHash()) && Boolean(user);
  if (!ok || !user) {
    guard.fail(keys);
    await audit({ who, action: "login", result: "fail", ip });
    return NextResponse.json({ error: GENERIC }, { status: 401, headers: noStoreHeaders });
  }

  guard.succeed(`email:${email}`);
  const { token } = createSession(user, gate.secret);
  await audit({ who: email, action: "login", result: "ok", ip });
  const res = NextResponse.json({ ok: true }, { headers: noStoreHeaders });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  return res;
}
