import type { Unavailable, UnavailableReason } from "./availability";

/**
 * The 409 answer of /api/quote, /api/orders and /api/payments/iyzico/init when a requested line cannot be bought
 * as asked: { error, unavailable: [{ sku, name, reason, available? }] }. Pure helpers for the checkout banner.
 */
const REASONS: UnavailableReason[] = ["out_of_stock", "not_sold", "limited"];

/** Keeps only well-formed entries of an untrusted JSON body. */
export function parseUnavailable(raw: unknown): Unavailable[] {
  if (!Array.isArray(raw)) return [];
  const out: Unavailable[] = [];
  for (const r of raw.slice(0, 50) as Record<string, unknown>[]) {
    const reason = REASONS.find((x) => x === r?.reason);
    if (!reason || typeof r.sku !== "string" || !r.sku) continue;
    out.push({
      sku: r.sku,
      name: typeof r.name === "string" && r.name ? r.name.slice(0, 120) : r.sku,
      reason,
      ...(typeof r.available === "number" && Number.isFinite(r.available) ? { available: Math.max(0, Math.floor(r.available)) } : {}),
    });
  }
  return out;
}

/** Why one line cannot be bought, as the end of a sentence ("<name>: …"). */
export function reasonText(u: Unavailable): string {
  if (u.reason === "out_of_stock") return "stokta yok";
  if (u.reason === "not_sold") return "şu an satışta değil";
  return u.available && u.available > 0 ? `en fazla ${u.available} adet sipariş verilebilir` : "istenen adet stokta yok";
}
