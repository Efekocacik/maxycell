import { NextResponse } from "next/server";
import { getCatalogBySkus } from "@/lib/catalog";
import { placeOrder } from "@/lib/orders";
import { validateCheckout } from "@/lib/validate";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  const v = validateCheckout(body);
  if (!v.ok) return NextResponse.json({ error: "Form hatalı", errors: v.errors }, { status: 422 });
  if (v.payload.payment === "card") return NextResponse.json({ error: "Kart ödemesi /api/payments/iyzico/init üzerinden başlatılır" }, { status: 422 });

  const catalog = await getCatalogBySkus(v.payload.lines.map((l) => l.sku));
  const lines = v.payload.lines
    .map((l) => ({ product: catalog.find((p) => p.sku === l.sku)!, quantity: l.quantity }))
    .filter((l) => l.product && l.product.inStock);
  if (!lines.length) return NextResponse.json({ error: "Sepetteki ürünler bulunamadı" }, { status: 422 });

  try {
    const order = await placeOrder(v.payload, lines);
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    console.error("[orders] placeOrder failed", err);
    return NextResponse.json({ error: "Sipariş oluşturulamadı, lütfen tekrar deneyin." }, { status: 502 });
  }
}
