import { NextResponse } from "next/server";
import { guardAdminPost, noStoreHeaders, notPostHandlers } from "@/lib/adminAuth";
import { validateActionInput } from "@/lib/adminActions";
import { executeAction } from "@/lib/adminOrders";
import { bodyErrorResponse, guardRequest, readJson, resolveClient } from "@/lib/security";

export const dynamic = "force-dynamic";

/** With the screen off every other method is a 404 too, like the pages (otherwise Next answers 405 and shows the area exists). */
export const GET = notPostHandlers.GET;
export const HEAD = notPostHandlers.HEAD;
export const PUT = notPostHandlers.PUT;
export const PATCH = notPostHandlers.PATCH;
export const DELETE = notPostHandlers.DELETE;
export const OPTIONS = notPostHandlers.OPTIONS;

/** One owner action on one order (see src/lib/adminActions.ts for what each one does). */
export async function POST(req: Request) {
  const gate = await guardAdminPost(req);
  if (gate instanceof NextResponse) return gate;
  const blocked = guardRequest(req, { scope: "admin-action", limit: 30, maxBytes: 4_000 });
  if (blocked) return blocked;
  let body: unknown;
  try {
    body = await readJson(req, 4_000);
  } catch (err) {
    return bodyErrorResponse(err);
  }
  const v = validateActionInput(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 422, headers: noStoreHeaders });
  const out = await executeAction(v.input, gate.session!.email, resolveClient(req).ip);
  return NextResponse.json(out.ok ? { ok: true, message: out.message, status: out.newStatus } : { error: out.message }, { status: out.status, headers: noStoreHeaders });
}
