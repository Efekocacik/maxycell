import "server-only";
import { allProducts, NOT_ON_STORE, products as models, WOO_ID_OVERRIDES } from "@/data/products";
import type { Product } from "./types";
import { summarizePacks } from "./packs";
import { bindingReport, fetchStoreProducts, fetchWooProducts, mergeWooIntoCatalog, storeProductsDatedAt, wooConfigured, wooReadable, type StoreSkuIssue, type WooProduct } from "./woocommerce";

const REPORT_EVERY_MS = 300_000; // an unchanged finding is repeated in the log every 5 minutes at most, not on every request or store read
let lastLogged = { key: "", at: 0 };

const isPack = (p: Product) => (p.cards ?? 1) > 1;

type Unmatched = { id: number; sku: string; name: string };

/**
 * Unbound products are easy to miss (a renamed store title unbinds silently), so they are named in the log: single
 * cards without a store product, packs whose hand-set store id the store did not return, store products whose
 * KD-MAXY SKU could not be bound (`skuIssues`) and store Maxycell products no site SKU claimed (`unmatched`: a newly
 * added product the site does not know). Packs that have neither an id nor a store SKU are simply not on the store yet
 * ("Yakında" in the selector) and are not worth a warning.
 */
function logUnbound(unboundModels: string[], missingPacks: string[], conflicted: string[], skuIssues: StoreSkuIssue[] = [], unmatched: Unmatched[] = []) {
  const issueKeys = skuIssues.map((i) => `${i.id}:${i.reason}`);
  const unmatchedKeys = unmatched.map((u) => String(u.id));
  const key = [...unboundModels, "|", ...missingPacks, "|", ...conflicted, "|", ...issueKeys, "|", ...unmatchedKeys].join(",");
  const now = Date.now();
  if (key === lastLogged.key && now - lastLogged.at < REPORT_EVERY_MS) return;
  const clean = "|,|,|,|";
  const recovered = key === clean && lastLogged.key && lastLogged.key !== clean;
  lastLogged = { key, at: now };
  if (unboundModels.length) console.warn(`[catalog] ${unboundModels.length} models have no store product for their single card: ${unboundModels.join(",")}`);
  if (missingPacks.length) console.warn(`[catalog] ${missingPacks.length} packs have a store id the store did not return, shown as "Yakında": ${missingPacks.join(",")}`);
  if (conflicted.length) console.warn(`[catalog] ${conflicted.length} SKUs have a store id another SKU already took (fix WOO_ID_OVERRIDES), shown as "Yakında": ${conflicted.join(",")}`);
  if (skuIssues.length) console.warn(`[catalog] ${skuIssues.length} store products carry a KD-MAXY SKU that was not bound: ${skuIssues.map((i) => `${i.id} ${i.storeSku} -> ${i.sku} (${i.reason})`).join(", ")}`);
  if (unmatched.length) console.warn(`[catalog] ${unmatched.length} store Maxycell products are not bound to any site SKU: ${unmatched.map((u) => `${u.id} ${u.sku || "(no SKU)"}`).join(", ")}`);
  if (recovered) console.info("[catalog] every model and every pack with a store id is bound, and every store Maxycell product has a site SKU");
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
 * The bundled data, before the store said anything (local development, tests): packs without a hand-set store id
 * (WOO_ID_OVERRIDES) and the single options listed in NOT_ON_STORE are "Yakında" here. Packs the store sells under its
 * KD-MAXY SKU scheme have no id in the table, so they open only once the store answers (the binding needs its answer).
 * Every other single card and set stays as it is (bundled prices).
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
let lastGood: (Loaded & { at: number; datedAt?: string }) | undefined;
/** When the store started failing (undefined while it answers): the owner panel says the prices are the last good ones. */
let failingSince: number | undefined;

/** For the owner panel's data-flow view: is the catalog live, or the last good answer (and since when)? */
export const catalogFreshness = () => ({
  lastGoodAt: lastGood ? new Date(lastGood.at).toISOString() : undefined,
  /** The store's own clock (Date header) on the answer now in use: a later response that was then rejected does not move it. */
  datedAt: lastGood?.datedAt,
  failingSince: failingSince ? new Date(failingSince).toISOString() : undefined,
});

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
    const binding = bindingReport(allProducts, remote, WOO_ID_OVERRIDES);
    logUnbound(
      all.filter((p) => p.comingSoon && !isPack(p)).map((p) => p.sku),
      withId.missing.filter((sku) => all.some((p) => p.sku === sku && isPack(p))),
      withId.conflicted,
      binding.skuIssues,
      binding.unmatchedStore,
    );
    const loaded = { all, remote };
    lastGood = { ...loaded, at: Date.now(), datedAt: storeProductsDatedAt() };
    failingSince = undefined;
    return loaded;
  } catch (err) {
    failingSince ??= Date.now();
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

/** All options of one model in `all`, ordered by cards (just the product itself for a mixed set). */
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

/** A model for its product page: the listing face and every pack option (1–5 cards, "Yakında" ones included; one option for a set). */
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
    /**
     * Store Maxycell products bound to no site SKU (id, store SKU, title): a renamed title, a model the site does not
     * list, or a new product whose SKU is not KD-MAXY-<MODEL>-<PIECES>. A newly added product shows up here.
     */
    unmatchedStoreProducts: binding?.unmatchedStore ?? [],
    /** Store products whose KD-MAXY SKU names a site SKU but were not bound: title contradicts the SKU, a hand-set id won, or a duplicate. */
    storeSkuIssues: binding?.skuIssues ?? [],
    packs: {
      /** Pack SKUs the site offers (2–5 cards of every model). */
      total: packs.length,
      bound: remote ? boundPacks.length : 0,
      /** Of those, packs bound through the store's KD-MAXY SKU (no hand-set id). */
      boundByStoreSku: binding ? binding.boundByStoreSku.filter((sku) => packs.some((p) => p.sku === sku)).length : 0,
      inStock: remote ? boundPacks.filter((p) => p.inStock).length : packs.filter((p) => p.inStock && !p.comingSoon).length,
      /** Packs with a hand-set store id that the store did not return: they show as "Yakında" until fixed. */
      missing: remote ? unboundWithId(packs, remote, WOO_ID_OVERRIDES).missing : [],
      /** SKUs left unbound because their hand-set id already belongs to another SKU (never also listed as missing). */
      conflicts: binding?.conflicts ?? [],
    },
  };
}
