import { NextResponse } from "next/server";
import { getCatalogBySkus } from "@/lib/catalog";
import { placeOrder } from "@/lib/orders";
import type { CheckoutPayload, PaymentMethod } from "@/lib/types";

const METHODS: PaymentMethod[] = ["cod", "cod_card", "bacs"];
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function validate(body: unknown): { ok: true; payload: CheckoutPayload } | { ok: false; errors: Record<string, string> } {
  const b = (body ?? {}) as Record<string, Record<string, unknown>> & { payment?: unknown; lines?: unknown };
  const c = b.customer ?? {};
  const a = b.address ?? {};
  const errors: Record<string, string> = {};
  const payload: CheckoutPayload = {
    customer: {
      firstName: str(c.firstName, 60),
      lastName: str(c.lastName, 60),
      email: str(c.email, 120),
      phone: str(c.phone, 30).replace(/[^\d+ ]/g, ""),
    },
    address: {
      line1: str(a.line1, 300),
      district: str(a.district, 80),
      city: str(a.city, 80),
      postcode: str(a.postcode, 10),
      note: str(a.note, 500),
    },
    payment: METHODS.includes(b.payment as PaymentMethod) ? (b.payment as PaymentMethod) : "cod",
    lines: Array.isArray(b.lines)
      ? (b.lines as { sku?: unknown; quantity?: unknown }[])
          .map((l) => ({ sku: str(l.sku, 40), quantity: Math.min(99, Math.max(1, Math.floor(Number(l.quantity) || 0))) }))
          .filter((l) => l.sku)
      : [],
  };
  if (payload.customer.firstName.length < 2) errors.firstName = "Ad gerekli";
  if (payload.customer.lastName.length < 2) errors.lastName = "Soyad gerekli";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payload.customer.email)) errors.email = "Geçerli bir e-posta girin";
  if (payload.customer.phone.replace(/\D/g, "").length < 10) errors.phone = "Geçerli bir telefon girin";
  if (payload.address.line1.length < 10) errors.line1 = "Açık adres gerekli";
  if (!payload.address.district) errors.district = "İlçe gerekli";
  if (!payload.address.city) errors.city = "İl gerekli";
  if (!payload.lines.length) errors.lines = "Sepet boş";
  if (!METHODS.includes(b.payment as PaymentMethod)) errors.payment = "Ödeme yöntemi seçin";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, payload };
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  const v = validate(body);
  if (!v.ok) return NextResponse.json({ error: "Form hatalı", errors: v.errors }, { status: 422 });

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
