import { NextResponse } from "next/server";
import { completeThreeDS } from "@/lib/iyzico";
import { markOrderFailed, markOrderPaid, paymentCoversOrder } from "@/lib/orders";
import { returnOrigin } from "@/lib/site";
import { guardRequest } from "@/lib/security";
import { safeOrderId } from "@/lib/validate";

/** The bank's 3D Secure page posts back here (via iyzico) after the customer confirms. */
export async function POST(req: Request) {
  const origin = returnOrigin(req);
  const blocked = guardRequest(req, { scope: "iyzico-3ds-callback", limit: 60, maxBytes: 20_000, crossSite: true });
  if (blocked) return blocked;
  const form = await req.formData();
  const status = String(form.get("status") ?? "");
  const paymentId = String(form.get("paymentId") ?? "");
  const conversationData = String(form.get("conversationData") ?? "");
  const orderId = safeOrderId(form.get("conversationId"));
  const mdStatus = String(form.get("mdStatus") ?? "");

  if (status !== "success" || mdStatus !== "1" || !paymentId) {
    // Nothing here proves who is calling (any visitor can post this form), so a failure is not written to the order:
    // an unpaid card order simply stays "pending" and the store cancels it. Only iyzico's own answer below may change an order.
    return NextResponse.redirect(`${origin}/odeme?hata=odeme&siparis=${encodeURIComponent(orderId)}`, 303);
  }
  if (!orderId) return NextResponse.redirect(`${origin}/odeme?hata=odeme`, 303);
  try {
    const result = await completeThreeDS({ paymentId, conversationData, conversationId: orderId });
    if (result.status === "success") {
      if (!(await paymentCoversOrder(orderId, result))) {
        console.error("[iyzico] 3ds payment does not match order", orderId);
        return NextResponse.redirect(`${origin}/odeme?hata=odeme`, 303);
      }
      await markOrderPaid(orderId, result.paymentId ?? paymentId);
      return NextResponse.redirect(`${origin}/siparis/${encodeURIComponent(orderId)}?odeme=basarili`, 303);
    }
    await markOrderFailed(orderId, result.errorMessage ?? "payment failed");
    return NextResponse.redirect(`${origin}/odeme?hata=odeme&siparis=${encodeURIComponent(orderId)}`, 303);
  } catch (err) {
    console.error("[iyzico] 3ds completion failed", err);
    return NextResponse.redirect(`${origin}/odeme?hata=odeme`, 303);
  }
}

export const GET = (req: Request) => NextResponse.redirect(`${returnOrigin(req)}/odeme`, 303);
