import type { CheckoutPayload, PaymentMethod } from "./types";
import { provinceCode } from "@/data/provinces";
import { plain, plainMultiline } from "./text";

export const PAYMENT_IDS: PaymentMethod[] = ["cod", "cod_card", "bacs", "card"];
const str = plain;
/**
 * Distinct products one order may carry. Above the whole catalogue (every model in every pack: a unit test keeps it
 * so), so a real basket never reaches it; it only stops a body made of thousands of lines. A basket over it is
 * refused (422), never trimmed: the order must cover every line the customer saw.
 */
export const MAX_LINES = 200;
export const TOO_MANY_LINES = `Sepette en fazla ${MAX_LINES} farklı ürün olabilir. Lütfen sepeti bölerek sipariş verin.`;

/**
 * iyzico wants +90XXXXXXXXXX. Only mobile numbers (5XX) qualify: the form accepts any common Turkish spelling,
 * anything else yields undefined. Pure, so the checkout form can mirror the same rule.
 */
export function toGsm(phone: string): string | undefined {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("90") && d.length === 12) d = d.slice(2);
  if (d.startsWith("0") && d.length === 11) d = d.slice(1);
  return /^5\d{9}$/.test(d) ? `+90${d}` : undefined;
}

/** iyzico rejects longer e-mail addresses. */
export const MAX_EMAIL = 100;

/** Order ids that may travel in redirects and lookups: letters, digits, dash and underscore only. */
export const safeOrderId = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : "");

/**
 * Same product listed twice becomes one line (capped at 99). Lines are never dropped here: callers refuse a list
 * longer than MAX_LINES (the request body size already bounds the work).
 */
export function mergeLines(raw: unknown): { sku: string; quantity: number }[] {
  if (!Array.isArray(raw)) return [];
  const merged = new Map<string, number>();
  for (const l of raw as { sku?: unknown; quantity?: unknown }[]) {
    const sku = str(l?.sku, 40);
    if (!sku) continue;
    merged.set(sku, Math.min(99, (merged.get(sku) ?? 0) + Math.min(99, Math.max(1, Math.floor(Number(l?.quantity) || 0)))));
  }
  return [...merged].map(([sku, quantity]) => ({ sku, quantity }));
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
      email: str(c.email, 300), // longer than allowed is an error below, not silently cut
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
  else if (payload.customer.email.length > MAX_EMAIL) errors.email = `E-posta en fazla ${MAX_EMAIL} karakter olabilir`;
  const phoneDigits = payload.customer.phone.replace(/\D/g, "").length;
  if (phoneDigits < 10 || phoneDigits > 13) errors.phone = "Geçerli bir telefon girin";
  // Card payments are checked by the bank, which needs a reachable mobile number for 3D Secure.
  else if (payload.payment === "card" && !toGsm(payload.customer.phone)) errors.phone = "Kartlı ödeme için geçerli bir cep telefonu girin (05XX XXX XX XX)";
  if (payload.address.line1.length < 10) errors.line1 = "Açık adres gerekli";
  if (!payload.address.district) errors.district = "İlçe gerekli";
  if (!provinceCode(payload.address.city)) errors.city = "Listeden bir il seçin";
  if (payload.address.postcode && !/^\d{5}$/.test(payload.address.postcode)) errors.postcode = "Posta kodu 5 haneli olmalı";
  if (!payload.lines.length) errors.lines = "Sepet boş";
  else if (payload.lines.length > MAX_LINES) errors.lines = TOO_MANY_LINES;
  if (!PAYMENT_IDS.includes(b.payment as PaymentMethod)) errors.payment = "Ödeme yöntemi seçin";
  if (b.consent !== true) errors.consent = "Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi'ni onaylayın";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, payload };
}
