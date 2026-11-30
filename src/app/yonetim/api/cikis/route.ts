import { NextResponse } from "next/server";
import { guardAdminPost, noStoreHeaders, notPostHandlers, sessionCookieOptions } from "@/lib/adminAuth";
import { revokeSession, SESSION_COOKIE } from "@/lib/adminSession";
import { audit } from "@/lib/adminAudit";
import { resolveClient } from "@/lib/security";

export const dynamic = "force-dynamic";

/** With the screen off every other method is a 404 too, like the pages (otherwise Next answers 405 and shows the area exists). */
export const GET = notPostHandlers.GET;
export const HEAD = notPostHandlers.HEAD;
export const PUT = notPostHandlers.PUT;
export const PATCH = notPostHandlers.PATCH;
export const DELETE = notPostHandlers.DELETE;
export const OPTIONS = notPostHandlers.OPTIONS;

export async function POST(req: Request) {
  const gate = await guardAdminPost(req);
  if (gate instanceof NextResponse) {
    // An expired session still gets its cookie removed.
    if (gate.status === 401) gate.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
    return gate;
  }
  revokeSession(gate.session!);
  await audit({ who: gate.session!.email, action: "logout", result: "ok", ip: resolveClient(req).ip });
  const res = NextResponse.json({ ok: true }, { headers: noStoreHeaders });
  res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
  return res;
}
