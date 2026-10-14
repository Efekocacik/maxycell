import { NextResponse } from "next/server";
import { retrieveCheckoutForm } from "@/lib/iyzico";
import { markOrderPaid, markOrderFailed, paymentCoversOrder } from "@/lib/orders";
import { returnOrigin } from "@/lib/site";
import { guardRequest } from "@/lib/security";
import { safeOrderId } from "@/lib/validate";

/** iyzico redirects the customer here with a form POST containing `token`. */
export async function POST(req: Request) {
  const origin = returnOrigin(req);
  // The provider posts from its own origin, so only size and rate are checked here.
  const blocked = guardRequest(req, { scope: "iyzico-callback", limit: 60, maxBytes: 20_000, crossSite: true });
  if (blocked) return blocked;
  const form = await req.formData();
  const token = String(form.get("token") ?? "");
  if (!token) return NextResponse.redirect(`${origin}/odeme?hata=token`, 303);

  try {
    const result = await retrieveCheckoutForm(token);
    const orderId = safeOrderId(result.basketId ?? result.conversationId);
    if (result.status === "success" && result.paymentStatus === "SUCCESS" && orderId) {
      if (!(await paymentCoversOrder(orderId, result))) {
        console.error("[iyzico] payment does not match order", orderId);
        return NextResponse.redirect(`${origin}/odeme?hata=odeme`, 303);
      }
      await markOrderPaid(orderId, result.paymentId ?? token);
      return NextResponse.redirect(`${origin}/siparis/${encodeURIComponent(orderId)}?odeme=basarili`, 303);
    }
    if (orderId) await markOrderFailed(orderId, result.errorMessage ?? "payment failed");
    return NextResponse.redirect(`${origin}/odeme?hata=odeme&siparis=${encodeURIComponent(orderId)}`, 303);
  } catch (err) {
    console.error("[iyzico] callback failed", err);
    return NextResponse.redirect(`${origin}/odeme?hata=odeme`, 303);
  }
}

export const GET = (req: Request) => NextResponse.redirect(`${returnOrigin(req)}/odeme`, 303);
