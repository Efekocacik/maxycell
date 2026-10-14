import type { CheckoutPayload, PaymentMethod } from "./types";
import { provinceCode } from "@/data/provinces";
import { plain, plainMultiline } from "./text";

export const PAYMENT_IDS: PaymentMethod[] = ["cod", "cod_card", "bacs", "card"];
const str = plain;
/** More distinct products than any real basket; stops a body made of thousands of lines. */
export const MAX_LINES = 30;

/** Order ids that may travel in redirects and lookups: letters, digits, dash and underscore only. */
export const safeOrderId = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : "");

/** Same product listed twice becomes one line (capped at 99), and the list is capped: no 1000-line orders. */
export function mergeLines(raw: unknown): { sku: string; quantity: number }[] {
  if (!Array.isArray(raw)) return [];
  const merged = new Map<string, number>();
  for (const l of (raw as { sku?: unknown; quantity?: unknown }[]).slice(0, 200)) {
    const sku = str(l?.sku, 40);
    if (!sku) continue;
    merged.set(sku, Math.min(99, (merged.get(sku) ?? 0) + Math.min(99, Math.max(1, Math.floor(Number(l?.quantity) || 0)))));
  }
  return [...merged].slice(0, MAX_LINES).map(([sku, quantity]) => ({ sku, quantity }));
}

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
      note: plainMultiline(a.note, 500),
    },
    payment: PAYMENT_IDS.includes(b.payment as PaymentMethod) ? (b.payment as PaymentMethod) : "cod",
    lines: mergeLines(b.lines),
  };
  if (payload.customer.firstName.length < 2) errors.firstName = "Ad gerekli";
  if (payload.customer.lastName.length < 2) errors.lastName = "Soyad gerekli";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payload.customer.email)) errors.email = "Geçerli bir e-posta girin";
  const phoneDigits = payload.customer.phone.replace(/\D/g, "").length;
  if (phoneDigits < 10 || phoneDigits > 13) errors.phone = "Geçerli bir telefon girin";
  if (payload.address.line1.length < 10) errors.line1 = "Açık adres gerekli";
  if (!payload.address.district) errors.district = "İlçe gerekli";
  if (!provinceCode(payload.address.city)) errors.city = "Listeden bir il seçin";
  if (payload.address.postcode && !/^\d{5}$/.test(payload.address.postcode)) errors.postcode = "Posta kodu 5 haneli olmalı";
  if (!payload.lines.length) errors.lines = "Sepet boş";
  if (!PAYMENT_IDS.includes(b.payment as PaymentMethod)) errors.payment = "Ödeme yöntemi seçin";
  if (b.consent !== true) errors.consent = "Mesafeli satış sözleşmesini onaylayın";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, payload };
}
