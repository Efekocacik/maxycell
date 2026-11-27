import { NextResponse } from "next/server";
import { settleFromToken, settlementRedirect } from "@/lib/settle";
import { returnOrigin } from "@/lib/site";
import { guardRequest, readForm } from "@/lib/security";

/** iyzico redirects the customer here with a form POST containing `token`. */
export async function POST(req: Request) {
  const origin = returnOrigin(req);
  // The provider posts from its own origin, so only size and rate are checked here.
  const blocked = guardRequest(req, { scope: "iyzico-callback", limit: 60, maxBytes: 20_000, crossSite: true });
  if (blocked) return blocked;

  let token = "";
  try {
    token = String((await readForm(req, 20_000)).get("token") ?? "");
  } catch {
    // A body that isn't a form or is oversized (probes, broken clients) is just "no token".
  }
  if (!token || token.length > 200) return NextResponse.redirect(`${origin}/odeme?hata=token`, 303);

  try {
    return await settlementRedirect(origin, await settleFromToken(token));
  } catch (err) {
    // Not an iyzico verdict: whether the customer was charged is unknown, so don't say the card failed.
    console.error("[iyzico] callback failed", err);
    return NextResponse.redirect(`${origin}/odeme?hata=dogrulanamadi`, 303);
  }
}

export const GET = (req: Request) => NextResponse.redirect(`${returnOrigin(req)}/odeme`, 303);
