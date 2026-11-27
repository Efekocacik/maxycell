/**
 * Which cart lines can be bought as requested. Pure module (no server or browser APIs): the API routes use it to
 * answer 409, the cart store uses the same rules against the live product feed, so both say the same thing.
 */
import type { Product } from "./types";
import { shortName } from "./packs";

export type UnavailableReason = "out_of_stock" | "not_sold" | "limited";

export interface Unavailable {
  sku: string;
  /** Short, readable product name for messages ("CR2032 · 6'lı", "CR2032 · 3 kart (18 adet)"). */
  name: string;
  reason: UnavailableReason;
  /** Packs that can still be bought ("limited" only). */
  available?: number;
}

/** The part of a product that decides whether it can be sold. */
export type StockView = Pick<Product, "sku" | "model" | "packSize" | "inStock" | "comingSoon" | "maxQuantity"> & Partial<Pick<Product, "cards" | "countUnknown">>;

export { shortName };

/**
 * Lines that are not buyable as requested. A product missing from the catalog, or one the store does not sell yet,
 * is "not_sold"; a quantity above what is left is "limited". Nothing is dropped or reduced here: the caller decides.
 */
export function findUnavailable(
  wanted: { sku: string; quantity: number; name?: string }[],
  catalog: StockView[],
): Unavailable[] {
  const bySku = new Map(catalog.map((p) => [p.sku, p]));
  const out: Unavailable[] = [];
  for (const l of wanted) {
    const p = bySku.get(l.sku);
    if (!p) out.push({ sku: l.sku, name: l.name ?? l.sku, reason: "not_sold" });
    else if (p.comingSoon) out.push({ sku: l.sku, name: shortName(p), reason: "not_sold" });
    else if (!p.inStock) out.push({ sku: l.sku, name: shortName(p), reason: "out_of_stock" });
    else if (p.maxQuantity !== undefined && l.quantity > p.maxQuantity) out.push({ sku: l.sku, name: shortName(p), reason: "limited", available: p.maxQuantity });
  }
  return out;
}

/** One Turkish sentence naming the products, for the 409 body and the cart banner. */
export function unavailableMessage(list: Unavailable[]): string {
  const names = (r: UnavailableReason) => list.filter((u) => u.reason === r).map((u) => u.name).join(", ");
  const parts: string[] = [];
  if (names("out_of_stock")) parts.push(`${names("out_of_stock")} stokta yok`);
  if (names("not_sold")) parts.push(`${names("not_sold")} şu an satışta değil`);
  for (const u of list.filter((x) => x.reason === "limited")) parts.push(`${u.name} için en fazla ${u.available} paket alınabilir`);
  const head = parts.join("; ");
  return `${head.charAt(0).toLocaleUpperCase("tr-TR")}${head.slice(1)}. Sepeti güncelleyip tekrar deneyin.`;
}

/** Short note for one flagged cart line. */
export function lineNote(u: Unavailable): string {
  if (u.reason === "out_of_stock") return "Stokta yok";
  if (u.reason === "not_sold") return "Şu an satışta değil";
  return `En fazla ${u.available} paket`;
}

/**
 * The cart after the customer accepts the update: lines that cannot be sold are removed, lines above the available
 * amount are lowered to it. Lines that were not flagged are returned untouched.
 */
export function applyAvailabilityTo<T extends { product: { sku: string }; quantity: number }>(items: T[], unavailable: Unavailable[]): T[] {
  const flagged = new Map(unavailable.map((u) => [u.sku, u]));
  return items.flatMap((i) => {
    const u = flagged.get(i.product.sku);
    if (!u) return [i];
    if (u.reason === "limited" && (u.available ?? 0) > 0) return [{ ...i, quantity: Math.min(i.quantity, u.available!) }];
    return [];
  });
}
