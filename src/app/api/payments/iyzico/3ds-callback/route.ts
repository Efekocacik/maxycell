import { NextResponse } from "next/server";
import { completeThreeDS } from "@/lib/iyzico";
import { markOrderFailed, markOrderPaid } from "@/lib/orders";
import { attachOrderCookie, readOrderCookie } from "@/lib/orderCookie";

/** The bank's 3D Secure page posts back here (via iyzico) after the customer confirms. */
export async function POST(req: Request) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
  const form = await req.formData();
  const status = String(form.get("status") ?? "");
  const paymentId = String(form.get("paymentId") ?? "");
  const conversationData = String(form.get("conversationData") ?? "");
  const orderId = String(form.get("conversationId") ?? "");
  const mdStatus = String(form.get("mdStatus") ?? "");

  if (status !== "success" || mdStatus !== "1" || !paymentId) {
    if (orderId) await markOrderFailed(orderId, `3ds failed (mdStatus=${mdStatus || "?"})`).catch(() => undefined);
    return NextResponse.redirect(`${origin}/odeme?hata=odeme&siparis=${encodeURIComponent(orderId)}`, 303);
  }
  try {
    const result = await completeThreeDS({ paymentId, conversationData, conversationId: orderId });
    if (result.status === "success") {
      const ref = result.paymentId ?? paymentId;
      await markOrderPaid(orderId, ref);
      const res = NextResponse.redirect(`${origin}/siparis/${orderId}?odeme=basarili`, 303);
      const cookie = await readOrderCookie(orderId);
      if (cookie) attachOrderCookie(res, { ...cookie, status: "processing", paymentRef: ref });
      return res;
    }
    await markOrderFailed(orderId, result.errorMessage ?? "payment failed");
    return NextResponse.redirect(`${origin}/odeme?hata=odeme&siparis=${encodeURIComponent(orderId)}`, 303);
  } catch (err) {
    console.error("[iyzico] 3ds completion failed", err);
    return NextResponse.redirect(`${origin}/odeme?hata=odeme`, 303);
  }
}

export const GET = () => NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL ?? "/"}/odeme`, 303);
