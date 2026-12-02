import { NextResponse } from "next/server";
import { guardAdminPost, noStoreHeaders, notPostHandlers } from "@/lib/adminAuth";
import { importStoreOrders, validImportAfter } from "@/lib/adminOrders";
import { bodyErrorResponse, guardRequest, readJson, resolveClient } from "@/lib/security";

export const dynamic = "force-dynamic";
/** A run reads up to 30 store pages; give it time on a slow store. */
export const maxDuration = 120;

/** With the screen off every other method is a 404 too, like the pages. */
export const GET = notPostHandlers.GET;
export const HEAD = notPostHandlers.HEAD;
export const PUT = notPostHandlers.PUT;
export const PATCH = notPostHandlers.PATCH;
export const DELETE = notPostHandlers.DELETE;
export const OPTIONS = notPostHandlers.OPTIONS;

/** Ayarlar → "Geçmiş siparişleri aktar": copies the site's past orders from the store into the panel (read-only on the store). */
export async function POST(req: Request) {
  const gate = await guardAdminPost(req);
  if (gate instanceof NextResponse) return gate;
  const blocked = guardRequest(req, { scope: "admin-import", limit: 6, maxBytes: 1_000 });
  if (blocked) return blocked;
  let body: unknown;
  try {
    body = await readJson(req, 1_000);
  } catch (err) {
    return bodyErrorResponse(err);
  }
  const after = (body as { after?: unknown } | null)?.after;
  if (after !== undefined && !validImportAfter(after)) return NextResponse.json({ error: "Geçersiz devam noktası." }, { status: 422, headers: noStoreHeaders });
  const out = await importStoreOrders(gate.session!.email, resolveClient(req).ip, after);
  return NextResponse.json(
    out.ok ? { ok: true, message: out.message, added: out.added, more: out.more, nextAfter: out.nextAfter } : { error: out.message },
    { status: out.status, headers: noStoreHeaders },
  );
}
