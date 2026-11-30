/**
 * Multi-card packs of one battery model. Pure module (no server or browser APIs): the product page selector, the cart,
 * listings and the server all name and pick packs with the same rules.
 */
import type { Product } from "./types";

/** Every model (CR, AG and the special sizes 23A, 27A, LR1, 4LR44) is offered in 1–5 cards; the mixed sets are not. */
export const PACK_CARDS = [1, 2, 3, 4, 5] as const;

/**
 * Bundled prices per card count (KDV dahil) of the CR and AG models, the store's own ladder on 27 Kasım 2026. The
 * special sizes have their own seed prices (PACK_SEED_PRICES in data/products.ts). Live prices override them all.
 */
export const PACK_PRICE_LADDER: Record<number, number> = { 1: 90, 2: 140, 3: 190, 4: 240, 5: 290 };

type Named = Pick<Product, "model" | "packSize"> & Partial<Pick<Product, "cards" | "countUnknown">>;

/** Last vowel of each digit's and each round ten's Turkish name ("altı" → ı, "otuz" → u), for the "-li" suffix. */
const ONES = ["", "i", "i", "ü", "ö", "e", "ı", "i", "i", "u"]; // bir iki üç dört beş altı yedi sekiz dokuz
const TENS = ["", "o", "i", "u", "ı", "i", "ı", "i", "e", "a"]; // on yirmi otuz kırk elli altmış yetmiş seksen doksan
const HARMONY: Record<string, string> = { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" };

/**
 * The Turkish "-li" suffix of a count, by vowel harmony with how the number is read: 6 → "lı" (altı), 5 / 12 → "li",
 * 24 → "lü" (dört), 30 → "lu" (otuz), 100 → "lü" (yüz), 1000 → "li" (bin).
 */
export function countSuffix(n: number): string {
  const v = Math.abs(Math.trunc(n));
  let vowel: string;
  if (v === 0) vowel = "ı"; // sıfır
  else if (v % 10) vowel = ONES[v % 10];
  else if (v % 100) vowel = TENS[(v % 100) / 10];
  else if (v % 1000) vowel = "ü"; // yüz
  else if (v % 1_000_000) vowel = "i"; // bin
  else vowel = "o"; // milyon
  return `l${HARMONY[vowel]}`;
}

/** "6'lı", "12'li", "24'lü", "30'lu". */
export const withSuffix = (n: number) => `${n}'${countSuffix(n)}`;

/**
 * "3 kart (18 adet)" for a pack, "6'lı" for a single card or a set, "karışık set" for a set whose
 * piece count nobody has confirmed (`countUnknown`: its `packSize` is a placeholder and is never shown).
 */
export const packLabel = (p: Named) =>
  (p.cards ?? 1) > 1 ? `${p.cards} kart (${p.packSize} adet)` : p.countUnknown ? "karışık set" : withSuffix(p.packSize);

/** Short, readable product name for cart lines and messages: "CR2032 · 3 kart (18 adet)", "CR2032 · 6'lı". */
export const shortName = (p: Named) => `${p.model} · ${packLabel(p)}`;

/**
 * Card counts as copy: "1–3" for a run, "1 veya 3" / "1, 2 veya 4" otherwise. Used with the options the store sells,
 * so a title or chip never promises a pack that is only "Yakında".
 */
export function cardRange(cards: number[]): string {
  const c = [...new Set(cards)].sort((a, b) => a - b);
  if (c.length <= 1) return String(c[0] ?? "");
  if (c.length > 2 && c.every((n, i) => i === 0 || n === c[i - 1] + 1)) return `${c[0]}–${c[c.length - 1]}`;
  if (c.length === 2 && c[1] === c[0] + 1) return `${c[0]}–${c[1]}`;
  return `${c.slice(0, -1).join(", ")} veya ${c[c.length - 1]}`;
}

/**
 * The model page with this very pack preselected. Pack models always carry `?kart=N`, `?kart=1` included: without it
 * the page opens on its default option, which is a bigger pack when the single card is out of stock. The mixed sets
 * (one option) keep the bare URL.
 */
export const productHref = (p: Pick<Product, "slug"> & Partial<Pick<Product, "cards" | "group">>) =>
  `/urunler/${p.slug}${p.group || (p.cards ?? 1) > 1 ? `?kart=${p.cards ?? 1}` : ""}`;

export type OptionState = "available" | "out_of_stock" | "coming_soon";

/** How the selector shows one option: "Yakında" (not on the store, cannot be chosen), "Stokta yok" or buyable. */
export const optionState = (p: Pick<Product, "inStock" | "comingSoon">): OptionState =>
  p.comingSoon ? "coming_soon" : p.inStock ? "available" : "out_of_stock";

/** First option that can be bought, else the first one on the store, else the first one. */
export function defaultOption<T extends Pick<Product, "inStock" | "comingSoon">>(options: T[]): T {
  return options.find((o) => optionState(o) === "available") ?? options.find((o) => !o.comingSoon) ?? options[0];
}

/**
 * The option a `?kart=N` value asks for. An unknown or malformed value, or a "Yakında" pack, falls back to the default:
 * a shared link can never preselect something that cannot be chosen.
 */
export function pickOption<T extends Pick<Product, "inStock" | "comingSoon" | "cards">>(options: T[], kart: string | null | undefined): T {
  const n = kart && /^[1-9]$/.test(kart) ? Number(kart) : undefined;
  const wanted = n === undefined ? undefined : options.find((o) => (o.cards ?? 1) === n);
  return wanted && !wanted.comingSoon ? wanted : defaultOption(options);
}

/** Whether a listing face stands for a model the store sells in any pack (otherwise the whole model is "Yakında"). */
export const modelListed = (p: Pick<Product, "comingSoon" | "packInfo">) => (p.packInfo ? p.packInfo.sellable > 0 : !p.comingSoon);

/** Whether any pack of the model can be bought right now. */
export const modelInStock = (p: Pick<Product, "inStock" | "comingSoon" | "packInfo">) =>
  p.packInfo ? p.packInfo.inStock : p.inStock && !p.comingSoon;

/** "From" price of a model: the cheapest pack that can be bought (the face's own price for single-option models). */
export const modelFromPrice = (p: Pick<Product, "price" | "packInfo">) => p.packInfo?.fromPrice ?? p.price;

/**
 * The price a listing card shows for a model. A model with packs shows its "from" price (cheapest pack that can be
 * bought) with "'den" whenever the face itself is not the one option to sell: several options, or a single card the
 * store does not sell while a pack is listed. Only a model sold as just its face shows that face's own price.
 */
export function listingPrice(p: Pick<Product, "price" | "comingSoon" | "packInfo">): { price: number; from: boolean; options: number } {
  const info = p.packInfo;
  if (!info || info.options <= 1) return { price: p.price, from: false, options: 1 };
  return { price: modelFromPrice(p), from: info.sellable > 1 || Boolean(p.comingSoon), options: info.sellable };
}

/** Summary of a model's options for its listing face. */
export function summarizePacks(options: Pick<Product, "price" | "inStock" | "comingSoon">[]) {
  const sellable = options.filter((o) => !o.comingSoon);
  const buyable = sellable.filter((o) => o.inStock);
  const pool = buyable.length ? buyable : sellable;
  return {
    options: options.length,
    sellable: sellable.length,
    inStock: buyable.length > 0,
    fromPrice: pool.length ? Math.min(...pool.map((o) => o.price)) : undefined,
  };
}

/**
 * Battery models among listing faces, "Yakında" ones included: the range a listing shows ("25 model" on /urunler).
 * Packs are options of a model and a mixed set is not a model of its own, so neither is counted. Derived from the
 * catalogue so the figure never goes stale. Marketing figures use countListedModels.
 */
export const countModels = (list: Pick<Product, "set" | "cards">[]) => list.filter((p) => !p.set && (p.cards ?? 1) === 1).length;

/** Mixed sets among listing faces (see countModels). */
export const countSets = (list: Pick<Product, "set">[]) => list.filter((p) => p.set).length;

type Listable = Pick<Product, "set" | "cards" | "comingSoon" | "packInfo">;

/** Models the store sells in some pack: the figure for copy such as "24 model, tek tedarikçi" (no "Yakında" model). */
export const countListedModels = (list: Listable[]) => countModels(list.filter(modelListed));

/** Mixed sets the store sells (see countListedModels). */
export const countListedSets = (list: Listable[]) => countSets(list.filter(modelListed));
