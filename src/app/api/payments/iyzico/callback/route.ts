import { NextResponse } from "next/server";
import { retrieveCheckoutForm } from "@/lib/iyzico";
import { markOrderPaid, markOrderFailed } from "@/lib/orders";

/** iyzico redirects the customer here with a form POST containing `token`. */
export async function POST(req: Request) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
  const form = await req.formData();
  const token = String(form.get("token") ?? "");
  if (!token) return NextResponse.redirect(`${origin}/odeme?hata=token`, 303);

  try {
    const result = await retrieveCheckoutForm(token);
    const orderId = result.basketId ?? result.conversationId ?? "";
    if (result.status === "success" && result.paymentStatus === "SUCCESS" && orderId) {
      await markOrderPaid(orderId, result.paymentId ?? token);
      return NextResponse.redirect(`${origin}/siparis/${orderId}?odeme=basarili`, 303);
    }
    if (orderId) await markOrderFailed(orderId, result.errorMessage ?? "payment failed");
    return NextResponse.redirect(`${origin}/odeme?hata=odeme&siparis=${encodeURIComponent(orderId)}`, 303);
  } catch (err) {
    console.error("[iyzico] callback failed", err);
    return NextResponse.redirect(`${origin}/odeme?hata=odeme`, 303);
  }
}

export const GET = () => NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL ?? "/"}/odeme`, 303);
