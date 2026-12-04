import { NextResponse } from "next/server";
import { guardAdminPost, noStoreHeaders, notPostHandlers } from "@/lib/adminAuth";
import { ensureSentosChannel, syncSentos } from "@/lib/sentos";
import { bodyErrorResponse, guardRequest, readJson, resolveClient } from "@/lib/security";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export const GET = notPostHandlers.GET;
export const HEAD = notPostHandlers.HEAD;
export const PUT = notPostHandlers.PUT;
export const PATCH = notPostHandlers.PATCH;
export const DELETE = notPostHandlers.DELETE;
export const OPTIONS = notPostHandlers.OPTIONS;

/** Ayarlar → Sentos: "kanal" finds or creates the Maxycell sales channel, "gonder" sends what is waiting now. */
export async function POST(req: Request) {
  const gate = await guardAdminPost(req);
  if (gate instanceof NextResponse) return gate;
  const blocked = guardRequest(req, { scope: "admin-sentos", limit: 10, maxBytes: 500 });
  if (blocked) return blocked;
  let body: unknown;
  try {
    body = await readJson(req, 500);
  } catch (err) {
    return bodyErrorResponse(err);
  }
  const action = (body as { action?: unknown } | null)?.action;
  if (action !== "kanal" && action !== "gonder") return NextResponse.json({ error: "Geçersiz işlem." }, { status: 422, headers: noStoreHeaders });
  const who = gate.session!.email;
  const ip = resolveClient(req).ip;
  const out = action === "kanal" ? await ensureSentosChannel(who, ip) : await syncSentos(who, ip);
  return NextResponse.json(out.ok ? { ok: true, message: out.message, sent: out.sent ?? 0 } : { error: out.message }, { status: out.ok ? 200 : out.status, headers: noStoreHeaders });
}
