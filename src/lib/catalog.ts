import "server-only";
import { products as localProducts, WOO_ID_OVERRIDES } from "@/data/products";
import type { Product } from "./types";
import { bindingReport, fetchStoreProducts, fetchWooProducts, mergeWooIntoCatalog, wooConfigured, wooReadable, type WooProduct } from "./woocommerce";

const REPORT_EVERY_MS = 300_000; // the store list is cached for 5 minutes: one line per revalidation, not per request
let lastLogged = { key: "", at: 0 };

/** Unbound models are easy to miss (a renamed store title unbinds silently), so they are named in the log. */
function logUnbound(unbound: string[]) {
  const key = unbound.join(",");
  const now = Date.now();
  if (key === lastLogged.key && now - lastLogged.at < REPORT_EVERY_MS) return;
  const recovered = !key && lastLogged.key;
  lastLogged = { key, at: now };
  if (key) console.warn(`[catalog] ${unbound.length} models have no store product and show as "Yakında": ${key}`);
  else if (recovered) console.info("[catalog] every model is bound to a store product");
}

interface Loaded {
  products: Product[];
  /** The store's answer; undefined when the bundled catalog is in use (store not configured or not reachable). */
  remote?: WooProduct[];
}

/** The last answer the store gave: served (stale) when the store is briefly unreachable, so a hiccup never changes what is for sale. */
let lastGood: (Loaded & { at: number }) | undefined;

async function loadCatalog(): Promise<Loaded> {
  if (!wooReadable) return { products: localProducts };
  try {
    const ids = Object.values(WOO_ID_OVERRIDES);
    const remote = wooConfigured ? await fetchWooProducts(ids) : await fetchStoreProducts(ids);
    // An empty answer is a broken search, not an empty shop: believing it would turn every model into "Yakında".
    if (!remote.length) throw new Error("the store returned no Maxycell products");
    const merged = mergeWooIntoCatalog(localProducts, remote, WOO_ID_OVERRIDES);
    // Only products that exist on the store can be ordered (an order line must point at a real store product). The store
    // answered, so a model without one is not sold (yet): "comingSoon", never a plain "Stokta yok".
    const marked = merged.map((p) => (p.wooId ? p : { ...p, inStock: false, comingSoon: true }));
    logUnbound(marked.filter((p) => p.comingSoon).map((p) => p.sku));
    // Models the store sells come first; the ones still to come close the list (stable, so the old order is kept inside both groups).
    const loaded = { products: [...marked.filter((p) => !p.comingSoon), ...marked.filter((p) => p.comingSoon)], remote };
    lastGood = { ...loaded, at: Date.now() };
    return loaded;
  } catch (err) {
    if (lastGood) {
      console.error("[catalog] WooCommerce unavailable, serving the last good answer from", new Date(lastGood.at).toISOString(), "-", (err as Error).message);
      return { products: lastGood.products, remote: lastGood.remote };
    }
    // Never answered yet: the bundled models have placeholder prices and no store product behind them, so none can be
    // sold until the store answers (an order line must point at a real store product).
    console.error("[catalog] WooCommerce unavailable and no earlier answer: nothing is for sale until it answers:", (err as Error).message);
    return { products: localProducts.map((p) => ({ ...p, inStock: false })) };
  }
}

/**
 * Catalog with live WooCommerce price/stock overlay:
 *  - REST keys present → authenticated wc/v3 read (also returns ids for order line items)
 *  - only WOO_URL present → public Store API read (prices + stock, no keys needed)
 *  - nothing configured → bundled catalog
 */
export async function getCatalog(): Promise<Product[]> {
  return (await loadCatalog()).products;
}

export async function getCatalogProduct(slug: string) {
  const all = await getCatalog();
  return all.find((p) => p.slug === slug);
}

export async function getCatalogBySkus(skus: string[]) {
  const all = await getCatalog();
  const set = new Set(skus);
  return all.filter((p) => set.has(p.sku));
}

/**
 * How the site is bound to the store, for the token-protected health report.
 * `source: "bundled"` means the store is not configured or did not answer: nothing can be said about bindings then.
 */
export async function getCatalogReport() {
  const { products, remote } = await loadCatalog();
  const bound = products.filter((p) => p.wooId);
  const binding = remote ? bindingReport(localProducts, remote, WOO_ID_OVERRIDES) : undefined;
  return {
    source: remote ? ("store" as const) : ("bundled" as const),
    total: products.length,
    /** Models that have a store product (in stock or not). */
    bound: remote ? bound.length : 0,
    /** Bound models that can be bought right now. */
    inStock: remote ? bound.filter((p) => p.inStock).length : products.filter((p) => p.inStock).length,
    /** Local SKUs without a store product: they show as "Yakında" and are left out of the sitemap. */
    unboundSkus: binding?.unboundSkus ?? [],
    /** Store products no model claimed: a renamed title, a model the site does not list, or another pack size. */
    unmatchedStoreProducts: binding?.unmatchedStore ?? [],
  };
}
