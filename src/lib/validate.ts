import type { CheckoutPayload, PaymentMethod } from "./types";

export const PAYMENT_IDS: PaymentMethod[] = ["cod", "cod_card", "bacs", "card"];
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function validateCheckout(body: unknown): { ok: true; payload: CheckoutPayload } | { ok: false; errors: Record<string, string> } {
  const b = (body ?? {}) as Record<string, Record<string, unknown>> & { payment?: unknown; lines?: unknown; consent?: unknown };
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
    payment: PAYMENT_IDS.includes(b.payment as PaymentMethod) ? (b.payment as PaymentMethod) : "cod",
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
  if (!PAYMENT_IDS.includes(b.payment as PaymentMethod)) errors.payment = "Ödeme yöntemi seçin";
  if (b.consent !== true) errors.consent = "Mesafeli satış sözleşmesini onaylayın";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, payload };
}
