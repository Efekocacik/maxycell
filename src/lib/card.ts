/** Card number helpers shared by the checkout preview (client) and the payment route (server). */

export type CardBrand = "visa" | "mastercard" | "troy" | "amex" | "unknown";

export const digitsOnly = (v: string) => v.replace(/\D/g, "");

export function detectBrand(number: string): CardBrand {
  const n = digitsOnly(number);
  if (/^4/.test(n)) return "visa";
  if (/^(5[1-5]|2[2-7])/.test(n)) return "mastercard";
  if (/^(9792|65)/.test(n)) return "troy";
  if (/^3[47]/.test(n)) return "amex";
  return "unknown";
}

export const maxLength = (brand: CardBrand) => (brand === "amex" ? 15 : 16);

/** Groups digits like the embossed card: "1234 5678 9012 3456" (amex: 4-6-5). */
export function formatCardNumber(value: string): string {
  const brand = detectBrand(value);
  const n = digitsOnly(value).slice(0, maxLength(brand));
  if (brand === "amex") return [n.slice(0, 4), n.slice(4, 10), n.slice(10, 15)].filter(Boolean).join(" ");
  return n.replace(/(.{4})/g, "$1 ").trim();
}

/** Preview text: typed digits, "#" for the rest → "1234 56## #### ####". */
export function previewNumber(value: string): string {
  const brand = detectBrand(value);
  const len = maxLength(brand);
  const n = digitsOnly(value).slice(0, len);
  const padded = n + "#".repeat(len - n.length);
  if (brand === "amex") return `${padded.slice(0, 4)} ${padded.slice(4, 10)} ${padded.slice(10, 15)}`;
  return padded.replace(/(.{4})/g, "$1 ").trim();
}

export function luhnValid(value: string): boolean {
  const n = digitsOnly(value);
  if (n.length < 13) return false;
  let sum = 0;
  let dbl = false;
  for (let i = n.length - 1; i >= 0; i--) {
    let d = Number(n[i]);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

export function expiryValid(month: string, year: string): boolean {
  const m = Number(month);
  const y = Number(year.length === 2 ? `20${year}` : year);
  if (!m || m < 1 || m > 12 || !y) return false;
  const now = new Date();
  const end = new Date(y, m, 0, 23, 59, 59); // last day of that month
  return end >= now && y <= now.getFullYear() + 20;
}

export const cvvValid = (cvv: string, brand: CardBrand) => new RegExp(brand === "amex" ? "^\\d{4}$" : "^\\d{3}$").test(cvv);

export interface CardInput {
  number: string;
  holder: string;
  month: string;
  year: string;
  cvv: string;
}

export function validateCard(c: CardInput): Partial<Record<keyof CardInput, string>> {
  const errors: Partial<Record<keyof CardInput, string>> = {};
  const brand = detectBrand(c.number);
  if (!luhnValid(c.number)) errors.number = "Kart numarası geçersiz";
  if (c.holder.trim().length < 3 || !/\s/.test(c.holder.trim())) errors.holder = "Kart üzerindeki ad soyad";
  if (!expiryValid(c.month, c.year)) errors.month = "Son kullanma tarihi geçersiz";
  if (!cvvValid(c.cvv, brand)) errors.cvv = brand === "amex" ? "4 haneli CVV" : "3 haneli CVV";
  return errors;
}

/** Never log or echo full PANs. */
export const maskPan = (value: string) => {
  const n = digitsOnly(value);
  return n.length < 8 ? "****" : `${n.slice(0, 6)}******${n.slice(-4)}`;
};
