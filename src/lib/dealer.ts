/**
 * Dealer (bayilik) applications: the option lists and the validation, shared by the form and the API route.
 * Pure TypeScript, no server-only imports, so it is unit tested and runs on both sides.
 */
export const DEALER_BUSINESS = [
  "Pil / elektronik satıcısı",
  "Saatçi / saat tamircisi",
  "Anahtarcı",
  "Market / zincir mağaza",
  "Online satıcı",
  "Toptancı",
  "Diğer",
] as const;

export const DEALER_VOLUME = ["100 pakete kadar", "100 – 500 paket", "500 – 2.000 paket", "2.000 paketin üzeri"] as const;

export interface DealerInput {
  name: string;
  company: string;
  phone: string;
  email: string;
  city: string;
  business: string;
  volume: string;
  note: string;
  consent: boolean;
}

export type DealerErrors = Partial<Record<keyof DealerInput, string>>;

export interface DealerRecord extends Omit<DealerInput, "consent"> {
  createdAt: string;
  source: "bayilik";
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Turkish numbers in any common spelling (0532 123 45 67, +90 532…, 532…) → 05321234567. */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("90") && d.length === 12) d = "0" + d.slice(2);
  if (d.length === 10 && !d.startsWith("0")) d = "0" + d;
  return /^0[2-5]\d{9}$/.test(d) ? d : null;
}

export function validateDealer(body: unknown): { ok: true; record: DealerRecord } | { ok: false; errors: DealerErrors } {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const v = {
    name: clean(b.name, 80),
    company: clean(b.company, 100),
    phone: clean(b.phone, 30),
    email: clean(b.email, 120).toLowerCase(),
    city: clean(b.city, 60),
    business: clean(b.business, 60),
    volume: clean(b.volume, 40),
    note: typeof b.note === "string" ? b.note.replace(/\r/g, "").trim().slice(0, 800) : "",
  };
  const errors: DealerErrors = {};
  if (v.name.length < 3 || !v.name.includes(" ")) errors.name = "Ad ve soyadınızı yazın";
  if (v.company.length < 2) errors.company = "Firma ya da işletme adını yazın";
  const phone = normalizePhone(v.phone);
  if (!phone) errors.phone = "Geçerli bir telefon girin (örn. 0532 123 45 67)";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) errors.email = "Geçerli bir e-posta girin";
  if (v.city.length < 2) errors.city = "Şehri yazın";
  if (!(DEALER_BUSINESS as readonly string[]).includes(v.business)) errors.business = "İşletme türünü seçin";
  if (!(DEALER_VOLUME as readonly string[]).includes(v.volume)) errors.volume = "Tahmini alımı seçin";
  if (b.consent !== true) errors.consent = "Devam etmek için aydınlatma metnini onaylayın";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, record: { ...v, phone: phone!, createdAt: new Date().toISOString(), source: "bayilik" } };
}

/** A ready-to-send WhatsApp message with the application's details, so a lead can always reach the shop directly. */
export function dealerWhatsAppText(i: Pick<DealerInput, "name" | "company" | "phone" | "city" | "business" | "volume">) {
  return `Merhaba, Maxycell bayilik başvurusu yapmak istiyorum.\nAd: ${i.name}\nFirma: ${i.company}\nŞehir: ${i.city}\nİşletme: ${i.business}\nAylık alım: ${i.volume}\nTelefon: ${i.phone}`;
}
