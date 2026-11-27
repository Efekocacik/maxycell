import "server-only";
import { allProducts, NOT_ON_STORE, products as models, WOO_ID_OVERRIDES } from "@/data/products";
import type { Product } from "./types";
import { summarizePacks } from "./packs";
import { bindingReport, fetchStoreProducts, fetchWooProducts, mergeWooIntoCatalog, wooConfigured, wooReadable, type WooProduct } from "./woocommerce";

const REPORT_EVERY_MS = 300_000; // the store list is cached for 5 minutes: one line per revalidation, not per request
let lastLogged = { key: "", at: 0 };

const isPack = (p: Product) => (p.cards ?? 1) > 1;

/**
 * Unbound products are easy to miss (a renamed store title unbinds silently), so they are named in the log: single
 * cards without a store product, and packs whose hand-set store id the store did not return. Packs that have no id
 * at all are simply not on the store yet ("Yakında" in the selector) and are not worth a warning.
 */
function logUnbound(unboundModels: string[], missingPacks: string[], conflicted: string[]) {
  const key = [...unboundModels, "|", ...missingPacks, "|", ...conflicted].join(",");
  const now = Date.now();
  if (key === lastLogged.key && now - lastLogged.at < REPORT_EVERY_MS) return;
  const clean = "|,|";
  const recovered = key === clean && lastLogged.key && lastLogged.key !== clean;
  lastLogged = { key, at: now };
  if (unboundModels.length) console.warn(`[catalog] ${unboundModels.length} models have no store product for their single card: ${unboundModels.join(",")}`);
  if (missingPacks.length) console.warn(`[catalog] ${missingPacks.length} packs have a store id the store did not return, shown as "Yakında": ${missingPacks.join(",")}`);
  if (conflicted.length) console.warn(`[catalog] ${conflicted.length} SKUs have a store id another SKU already took (fix WOO_ID_OVERRIDES), shown as "Yakında": ${conflicted.join(",")}`);
  if (recovered) console.info("[catalog] every model and every pack with a store id is bound to a store product");
}

/**
 * Why SKUs with a hand-set store id are unbound: `missing`, the store did not return that id (deleted, unpublished,
 * a typo); `conflicted`, the store returned it but another SKU already holds it (the same id written twice). The two
 * never overlap: a conflict is a mistake in WOO_ID_OVERRIDES, not a product gone from the store.
 */
export function unboundWithId(all: Product[], remote: Pick<WooProduct, "id">[], overrides: Record<string, number>) {
  const returned = new Set(remote.map((r) => r.id));
  const unbound = all.filter((p) => !p.wooId && overrides[p.sku]);
  return {
    missing: unbound.filter((p) => !returned.has(overrides[p.sku])).map((p) => p.sku),
    conflicted: unbound.filter((p) => returned.has(overrides[p.sku])).map((p) => p.sku),
  };
}

/**
 * The bundled data, before the store said anything: packs without a store id (WOO_ID_OVERRIDES) and the single options
 * listed in NOT_ON_STORE are known not to exist on the store, so they are "Yakında" here too. Every other single card,
 * special size and set stays as it is (bundled prices).
 */
const knownAbsent = (p: Product) => (isPack(p) ? !WOO_ID_OVERRIDES[p.sku] : NOT_ON_STORE.has(p.sku));
const bundled = (): Product[] => allProducts.map((p) => (knownAbsent(p) ? { ...p, inStock: false, comingSoon: true } : p));

interface Loaded {
  /** Every sellable SKU (single cards, packs, specials), live data applied. */
  all: Product[];
  /** The store's answer; undefined when the bundled catalog is in use (store not configured or not reachable). */
  remote?: WooProduct[];
}

/** The last answer the store gave: served (stale) when the store is briefly unreachable, so a hiccup never changes what is for sale. */
let lastGood: (Loaded & { at: number }) | undefined;

async function loadCatalog(): Promise<Loaded> {
  if (!wooReadable) return { all: bundled() };
  try {
    const ids = Object.values(WOO_ID_OVERRIDES);
    const remote = wooConfigured ? await fetchWooProducts(ids) : await fetchStoreProducts(ids);
    // An empty answer is a broken search, not an empty shop: believing it would turn every model into "Yakında".
    if (!remote.length) throw new Error("the store returned no Maxycell products");
    const merged = mergeWooIntoCatalog(allProducts, remote, WOO_ID_OVERRIDES);
    // Only products that exist on the store can be ordered (an order line must point at a real store product). The store
    // answered, so a product without one is not sold (yet): "comingSoon", never a plain "Stokta yok".
    const all = merged.map((p) => (p.wooId ? p : { ...p, inStock: false, comingSoon: true }));
    const withId = unboundWithId(all, remote, WOO_ID_OVERRIDES);
    logUnbound(
      all.filter((p) => p.comingSoon && !isPack(p)).map((p) => p.sku),
      withId.missing.filter((sku) => all.some((p) => p.sku === sku && isPack(p))),
      withId.conflicted,
    );
    const loaded = { all, remote };
    lastGood = { ...loaded, at: Date.now() };
    return loaded;
  } catch (err) {
    if (lastGood) {
      console.error("[catalog] WooCommerce unavailable, serving the last good answer from", new Date(lastGood.at).toISOString(), "-", (err as Error).message);
      return { all: lastGood.all, remote: lastGood.remote };
    }
    // Never answered yet: the bundled products have placeholder prices and no store product behind them, so none can be
    // sold until the store answers (an order line must point at a real store product).
    console.error("[catalog] WooCommerce unavailable and no earlier answer: nothing is for sale until it answers:", (err as Error).message);
    return { all: bundled().map((p) => ({ ...p, inStock: false })) };
  }
}

/** All options of one model in `all`, ordered by cards (just the product itself for a special size). */
const optionsOf = (all: Product[], slug: string) => all.filter((p) => p.slug === slug).sort((a, b) => (a.cards ?? 1) - (b.cards ?? 1));

/**
 * One listing face per model: its single card, with `packInfo` summarising the packs when the model has any. Models
 * the store sells (in any pack) come first, models still to come close the list; the old order is kept inside both.
 */
function faces(all: Product[]): Product[] {
  const list = models.map((m) => {
    const options = optionsOf(all, m.slug);
    const face = options.find((o) => (o.cards ?? 1) === 1) ?? options[0];
    return options.length > 1 ? { ...face, packInfo: summarizePacks(options) } : face;
  });
  const listed = (p: Product) => (p.packInfo ? p.packInfo.sellable > 0 : !p.comingSoon);
  return [...list.filter(listed), ...list.filter((p) => !listed(p))];
}

/**
 * Catalog with live WooCommerce price/stock overlay, ONE product per model (the listing face, see `faces`):
 *  - REST keys present → authenticated wc/v3 read (also returns ids for order line items)
 *  - only WOO_URL present → public Store API read (prices + stock, no keys needed)
 *  - nothing configured → bundled catalog
 * Packs are reached through getCatalogModel (product page) and getCatalogBySkus / getSellableCatalog (cart, orders).
 */
export async function getCatalog(): Promise<Product[]> {
  return faces((await loadCatalog()).all);
}

/** Every SKU that can be put in a cart (single cards, packs, specials), with live price and stock. */
export async function getSellableCatalog(): Promise<Product[]> {
  return (await loadCatalog()).all;
}

/** A model for its product page: the listing face and every pack option (1–5 cards, "Yakında" ones included). */
export async function getCatalogModel(slug: string): Promise<{ face: Product; options: Product[] } | undefined> {
  const all = (await loadCatalog()).all;
  const face = faces(all).find((p) => p.slug === slug);
  return face ? { face, options: optionsOf(all, slug) } : undefined;
}

export async function getCatalogProduct(slug: string) {
  return (await getCatalogModel(slug))?.face;
}

export async function getCatalogBySkus(skus: string[]) {
  const all = await getSellableCatalog();
  const set = new Set(skus);
  return all.filter((p) => set.has(p.sku));
}

/**
 * How the site is bound to the store, for the token-protected health report.
 * `source: "bundled"` means the store is not configured or did not answer: nothing can be said about bindings then.
 * The top-level figures count listing faces (models and sets, one per product page); `packs` reports the 2–5 card packs separately.
 */
export async function getCatalogReport() {
  const { all, remote } = await loadCatalog();
  const list = faces(all);
  const binding = remote ? bindingReport(allProducts, remote, WOO_ID_OVERRIDES) : undefined;
  const packs = all.filter(isPack);
  const boundPacks = packs.filter((p) => p.wooId);
  const modelBound = (p: Product) => (p.packInfo ? p.packInfo.sellable > 0 : Boolean(p.wooId));
  const modelInStock = (p: Product) => (p.packInfo ? p.packInfo.inStock : p.inStock);
  return {
    source: remote ? ("store" as const) : ("bundled" as const),
    total: list.length,
    /** Models that have a store product in any pack (in stock or not). */
    bound: remote ? list.filter(modelBound).length : 0,
    /** Models that can be bought right now, in any pack. */
    inStock: remote ? list.filter(modelInStock).length : list.filter((p) => modelInStock(p)).length,
    /** Single cards (and specials) without a store product. */
    unboundSkus: binding ? binding.unboundSkus.filter((sku) => !packs.some((p) => p.sku === sku)) : [],
    /** Store products no SKU claimed: a renamed title, a model the site does not list, or a pack without a hand-set id. */
    unmatchedStoreProducts: binding?.unmatchedStore ?? [],
    packs: {
      /** Pack SKUs the site offers (2–5 cards of every CR and AG model). */
      total: packs.length,
      bound: remote ? boundPacks.length : 0,
      inStock: remote ? boundPacks.filter((p) => p.inStock).length : packs.filter((p) => p.inStock && !p.comingSoon).length,
      /** Packs with a hand-set store id that the store did not return: they show as "Yakında" until fixed. */
      missing: remote ? unboundWithId(packs, remote, WOO_ID_OVERRIDES).missing : [],
      /** SKUs left unbound because their hand-set id already belongs to another SKU (never also listed as missing). */
      conflicts: binding?.conflicts ?? [],
    },
  };
}
