/**
 * WooCommerce REST API (wc/v3) client. Server-only.
 *
 * Configure with:
 *   WOO_URL=https://www.maxycell.com.tr
 *   WOO_CONSUMER_KEY=ck_...
 *   WOO_CONSUMER_SECRET=cs_...
 *
 * When the variables are missing the storefront falls back to the local catalog
 * and stores orders on disk (see orders.ts), so the site works before the
 * WordPress side is live.
 */
import "server-only";
import { env } from "./env";
import type { CheckoutPayload, Product } from "./types";
import { PAYMENT_METHODS } from "./shipping";
import { defaultPostcode, provinceCode } from "@/data/provinces";

export interface WooProduct {
  id: number;
  name: string;
  slug: string;
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  stock_status: "instock" | "outofstock" | "onbackorder";
  stock_quantity?: number | null;
  manage_stock?: boolean;
  images: { src: string; alt: string }[];
  categories: { id: number; name: string; slug: string }[];
  /** Normalised purchasable cap (Store API add_to_cart.maximum / REST stock_quantity). */
  max_quantity?: number;
}

export interface WooAddress {
  first_name: string;
  last_name: string;
  address_1: string;
  city: string;
  state: string;
  postcode: string;
  email?: string;
  phone?: string;
}

export interface WooOrder {
  id: number;
  number: string;
  status: string;
  total: string;
  date_created: string;
  payment_method: string;
  customer_note?: string;
  transaction_id?: string;
  date_created_gmt?: string;
  shipping_total?: string;
  prices_include_tax?: boolean;
  fee_lines?: { name?: string; total: string }[];
  /** Custom fields; `_iyzico_*` / `_maxycell_*` keys are written by this storefront. */
  meta_data?: { id?: number; key: string; value: unknown }[];
  billing: WooAddress;
  shipping: WooAddress;
  line_items: { sku: string; name: string; quantity: number; price: number | string }[];
}

const base = env.wooUrl;
const key = env.wooKey;
const secret = env.wooSecret;

/** Full read/write access (orders) needs the REST keys. */
export const wooConfigured = Boolean(base && key && secret);
/** Prices and stock can be read from the public Store API with just the URL. */
export const wooReadable = Boolean(base);

/**
 * How long a store read (products, prices, stock) is reused before it is fetched again: a price changed on the store
 * shows on the site within a minute. Keep the page `revalidate` values and /api/products' s-maxage in step with it.
 */
export const STORE_REVALIDATE_SECONDS = 60;

/**
 * When the store produced the product data the site is showing: the `Date` header of the last product answer. The
 * answer may come from the fetch cache (at most STORE_REVALIDATE_SECONDS old, then refreshed), and a cached answer
 * keeps its original header, so this is the true age of the prices, not the time of the last page view.
 */
let productsDatedAt: string | undefined;
const noteProductsDate = (res: Response) => {
  const d = res.headers.get("date");
  if (d && !Number.isNaN(Date.parse(d))) productsDatedAt = new Date(d).toISOString();
};
export const storeProductsDatedAt = () => productsDatedAt;

const authHeader = () => "Basic " + Buffer.from(`${key}:${secret}`).toString("base64");

async function woo<T>(path: string, init: RequestInit = {}, revalidate = STORE_REVALIDATE_SECONDS): Promise<T> {
  if (!wooConfigured) throw new Error("WooCommerce is not configured");
  const res = await fetch(`${base}/wp-json/wc/v3${path}`, {
    ...init,
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    next: init.method && init.method !== "GET" ? undefined : { revalidate },
    cache: init.method && init.method !== "GET" ? "no-store" : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`WooCommerce ${res.status} ${path}: ${text.slice(0, 300)}`);
  }
  if (path.startsWith("/products")) noteProductsDate(res);
  return res.json() as Promise<T>;
}

/** Pages of 100 until a short page (at most `max` pages): the range must never be cut at the first hundred. */
async function allPages<T>(page: (n: number) => Promise<T[]>, max = 5): Promise<T[]> {
  const out: T[] = [];
  for (let n = 1; n <= max; n++) {
    const batch = await page(n);
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}

/**
 * Only the Maxycell range: the shop sells other brands too, and a plain list stops at 100 products.
 * `ids` are products bound by hand (WOO_ID_OVERRIDES); they are fetched even when their title no longer says "Maxycell".
 */
export async function fetchWooProducts(ids: number[] = []): Promise<WooProduct[]> {
  const list = await allPages((n) => woo<WooProduct[]>(`/products?per_page=100&page=${n}&status=publish&search=maxycell`));
  const missing = ids.filter((id) => !list.some((p) => p.id === id));
  if (!missing.length) return list;
  return [...list, ...(await woo<WooProduct[]>(`/products?per_page=100&status=publish&include=${missing.join(",")}`).catch(() => []))];
}

interface StoreProduct {
  id: number;
  name: string;
  slug: string;
  sku: string;
  is_in_stock: boolean;
  low_stock_remaining?: number | null;
  add_to_cart?: { minimum: number; maximum: number; multiple_of: number };
  prices: { price: string; regular_price: string; sale_price: string; currency_minor_unit: number };
  images: { src: string; alt: string }[];
  categories: { id: number; name: string; slug: string }[];
}

/** Public, unauthenticated Store API read: enough for live prices and stock. `ids`: see fetchWooProducts. */
export async function fetchStoreProducts(ids: number[] = [], search = "maxycell"): Promise<WooProduct[]> {
  if (!base) throw new Error("WOO_URL missing");
  const get = async (query: string) => {
    const res = await fetch(`${base}/wp-json/wc/store/v1/products?${query}&per_page=100`, { next: { revalidate: STORE_REVALIDATE_SECONDS } });
    if (!res.ok) throw new Error(`Store API ${res.status}`);
    noteProductsDate(res);
    return (await res.json()) as StoreProduct[];
  };
  const found = await allPages((n) => get(`search=${encodeURIComponent(search)}&page=${n}`));
  const missing = ids.filter((id) => !found.some((p) => p.id === id));
  const list = missing.length ? [...found, ...(await get(`include=${missing.join(",")}`).catch(() => []))] : found;
  return list.map((p) => {
    const div = 10 ** p.prices.currency_minor_unit;
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      sku: p.sku,
      price: String(Number(p.prices.price) / div),
      regular_price: String(Number(p.prices.regular_price) / div),
      sale_price: p.prices.sale_price !== p.prices.regular_price ? String(Number(p.prices.sale_price) / div) : "",
      stock_status: p.is_in_stock ? "instock" : "outofstock",
      images: p.images,
      categories: p.categories,
      max_quantity: p.add_to_cart && p.add_to_cart.maximum > 0 && p.add_to_cart.maximum < 9999
        ? p.add_to_cart.maximum
        : p.low_stock_remaining ?? undefined,
    };
  });
}

/** Store titles arrive HTML-encoded from the Store API ("36&#8217;lı"). */
const decodeTitle = (name: string) =>
  name
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&rsquo;|&apos;/g, "’")
    .replace(/&amp;/g, "&");

/**
 * How many pieces a store title announces, or undefined when it names none. The store writes it several ways:
 * "… – 6 Adet", "Maxycell 12 x AG13 …", "… 36’lı (3 Kart) …", "… 12'li …". A card count alone ("(3 Kart)") is not a
 * piece count, so a title that only says that stays undefined.
 */
export const titlePackSize = (raw: string) => {
  const name = decodeTitle(raw);
  const m =
    name.match(/(\d+)\s*adet/i) ??
    name.match(/(\d+)\s*['’]\s*(?:l[ıiuü]|y[ıiuü])(?![a-zçğıöşü])/i) ??
    name.match(/(?:^|\s)(\d+)\s*x\s/i);
  return m ? Number(m[1]) : undefined;
};
const namesCards = (raw: string) => /\(\s*\d+\s*kart\s*\)/i.test(decodeTitle(raw));

/** Cards a store title announces ("… 36’lı (3 Kart) …"), or undefined. */
const titleCards = (raw: string) => {
  const m = decodeTitle(raw).match(/\(\s*(\d+)\s*kart\s*\)/i);
  return m ? Number(m[1]) : undefined;
};

/**
 * The store's own SKU scheme for Maxycell products made in the Sentos panel: KD-MAXY-<MODEL>-<PIECES>
 * (KD-MAXY-CR2450-12, KD-MAXY-23A-10, KD-MAXY-4LR44-25). It names the site SKU MXC-<MODEL>-<PIECES> outright.
 */
const STORE_SKU = /^KD-MAXY-(.+)-(\d+)$/i;

/** The site SKU a store SKU of the KD-MAXY scheme names (upper-cased), or undefined for any other store SKU. */
export const siteSkuOfStoreSku = (storeSku: string | undefined) => {
  const m = STORE_SKU.exec((storeSku ?? "").trim());
  return m ? `MXC-${m[1].toUpperCase()}-${Number(m[2])}` : undefined;
};

const isSchemeSku = (r: Pick<WooProduct, "sku">) => siteSkuOfStoreSku(r.sku) !== undefined;
const namesSku = (r: Pick<WooProduct, "sku">, local: Pick<Product, "sku">) => siteSkuOfStoreSku(r.sku) === local.sku.toUpperCase();

/**
 * Why a store product whose KD-MAXY SKU names `local` must still not be bound to it: its title states another piece
 * count or another card count than the SKU. One of the two is a typo, and guessing which would sell the wrong pack.
 * A title that states neither is fine (the SKU is the statement).
 */
export function storeSkuContradiction(local: Pick<Product, "packSize" | "cards" | "countUnknown">, r: Pick<WooProduct, "name" | "sku">) {
  const skuPieces = Number(STORE_SKU.exec((r.sku ?? "").trim())?.[2]);
  const titlePieces = titlePackSize(r.name);
  const cards = titleCards(r.name);
  if (local.countUnknown || skuPieces !== local.packSize) return { skuPieces, titlePieces };
  if (titlePieces !== undefined && titlePieces !== skuPieces) return { skuPieces, titlePieces };
  if (cards !== undefined && cards !== (local.cards ?? 1)) return { skuPieces, titlePieces, titleCards: cards };
  return undefined;
}

/** Step 4 of matchRemote: the title. Never for a multi-card pack, never a store product that carries a KD-MAXY SKU. */
function matchByTitle(local: Product, pool: WooProduct[]): WooProduct | undefined {
  if ((local.cards ?? 1) > 1) return undefined;
  const code = local.model.toLowerCase();
  const re = new RegExp(`(^|[^a-z0-9])${code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i");
  const candidates = pool.filter((r) => {
    if (isSchemeSku(r)) return false;
    const n = r.name.toLowerCase();
    if (!n.includes("maxycell") || !re.test(n)) return false;
    return !/kar[ıi]ş[ıi]k|mixed/.test(n);
  });
  // A count-less title may bind, but never one that names a card count: "(3 Kart)" is a multi-card pack, not this one.
  return (
    candidates.find((r) => titlePackSize(r.name) === local.packSize) ??
    candidates.find((r) => titlePackSize(r.name) === undefined && !namesCards(r.name))
  );
}

/** Step 3 of matchRemote: the store product whose KD-MAXY SKU names this one (lowest store id when several do). */
const matchByStoreSku = (local: Product, pool: WooProduct[]) =>
  pool
    .filter((r) => namesSku(r, local) && !storeSkuContradiction(local, r))
    .sort((a, b) => a.id - b.id)[0];

/**
 * Match a remote product to a local one:
 *  1. a hand-set store id (`overrides`, by local SKU) always wins, whatever the title says;
 *  2. the very same SKU;
 *  3. the store's SKU scheme: KD-MAXY-<MODEL>-<PIECES> (any letter case) is MXC-<MODEL>-<PIECES>. This is how the
 *     multi-card packs bind without a hand-set id. Refused when the store title states another piece or card count
 *     than the SKU (see storeSkuContradiction): the product stays unbound and is reported;
 *  4. otherwise the title must contain "Maxycell" and the model code as a whole token (e.g. "Maxycell CR2032 3V … – 6 Adet"),
 *     must not be a mixed pack, and its "N Adet" must equal the local pack size. A title without a count may bind;
 *     a different count never does (a 5-piece store product must not sell a 6-pack), the product stays unbound instead.
 * Multi-card packs (`cards` > 1) stop after step 3: they bind by a hand-set id or by the store SKU, never by a title.
 * A store product that carries a KD-MAXY SKU binds through steps 1–3 only: its SKU says which product it is, so its
 * title is never used to hand it to another one.
 * `claimed`: store ids already bound to another SKU; they are never handed out a second time.
 * The older store SKUs are Amazon/barcode numbers that never equal ours, so those single cards bind by step 4.
 */
export function matchRemote(
  local: Product,
  remote: WooProduct[],
  overrides: Record<string, number> = {},
  claimed: ReadonlySet<number> = new Set(),
): WooProduct | undefined {
  const free = claimed.size ? remote.filter((r) => !claimed.has(r.id)) : remote;
  const forced = overrides[local.sku];
  if (forced) {
    const byId = free.find((r) => r.id === forced);
    if (byId) return byId;
  }
  return free.find((r) => r.sku === local.sku) ?? matchByStoreSku(local, free) ?? matchByTitle(local, free);
}

/** Store ids written for more than one SKU in the hand-set table: a mistake that must never sell one product as two. */
export function duplicateOverrideIds(overrides: Record<string, number>): { id: number; skus: string[] }[] {
  const bySku = new Map<number, string[]>();
  for (const [sku, id] of Object.entries(overrides)) bySku.set(id, [...(bySku.get(id) ?? []), sku]);
  return [...bySku].filter(([, skus]) => skus.length > 1).map(([id, skus]) => ({ id, skus }));
}

/** How a site SKU found its store product (see matchRemote). */
export type BoundVia = "override" | "sku" | "storeSku" | "title";

/**
 * A store product whose KD-MAXY SKU names a site SKU but was not bound to it:
 *  - `title_contradicts`: its title states another piece / card count than its SKU (nothing is bound, fix the store);
 *  - `override`: the site SKU is bound by hand (WOO_ID_OVERRIDES) to another store product, which wins;
 *  - `duplicate`: another store product names the same site SKU; the lowest store id was bound (`boundTo`).
 */
export interface StoreSkuIssue {
  id: number;
  storeSku: string;
  name: string;
  /** The site SKU the store SKU names. */
  sku: string;
  reason: "title_contradicts" | "override" | "duplicate";
  /** The store id that holds the site SKU instead. */
  boundTo?: number;
  /** Pieces the title states, when it contradicts the SKU. */
  titlePieces?: number;
}

/**
 * Binds the whole catalog at once, so one store product can never be bound to two SKUs:
 *  1. hand-set ids first (in catalog order; a second SKU naming an id that is already taken stays unbound and is
 *     reported in `conflicts`);
 *  2. then SKUs: the very same SKU, then the store's KD-MAXY-<MODEL>-<PIECES> scheme (store products in id order, so
 *     two that name one site SKU always resolve the same way; the loser is reported in `skuIssues`);
 *  3. then the single cards that are left, by title, skipping store products already taken or carrying a KD-MAXY SKU.
 */
export function bindCatalog(local: Product[], remote: WooProduct[], overrides: Record<string, number> = {}) {
  const bound = new Map<string, WooProduct>();
  const via = new Map<string, BoundVia>();
  const claimed = new Set<number>();
  const conflicts: { sku: string; id: number; boundTo: string }[] = [];
  const skuIssues: StoreSkuIssue[] = [];
  const owner = new Map<number, string>();
  const take = (p: Product, r: WooProduct, how: BoundVia) => {
    bound.set(p.sku, r);
    via.set(p.sku, how);
    claimed.add(r.id);
    owner.set(r.id, p.sku);
  };
  for (const p of local) {
    const id = overrides[p.sku];
    if (!id) continue;
    const r = remote.find((x) => x.id === id);
    if (!r) continue;
    if (claimed.has(id)) {
      conflicts.push({ sku: p.sku, id, boundTo: owner.get(id)! });
      continue;
    }
    take(p, r, "override");
  }
  // A SKU whose own id lost to another SKU must not fall back to a SKU or a title: the table says which product it is.
  const blocked = new Set(conflicts.map((c) => c.sku));
  for (const p of local) {
    if (bound.has(p.sku) || blocked.has(p.sku)) continue;
    const r = remote.find((x) => !claimed.has(x.id) && x.sku === p.sku);
    if (r) take(p, r, "sku");
  }
  const bySiteSku = new Map(local.map((p) => [p.sku.toUpperCase(), p]));
  for (const r of [...remote].sort((a, b) => a.id - b.id)) {
    const target = siteSkuOfStoreSku(r.sku);
    const p = target ? bySiteSku.get(target) : undefined;
    if (!p || claimed.has(r.id)) continue; // not this scheme, a model the site does not list, or already bound by hand
    const issue = { id: r.id, storeSku: r.sku, name: decodeTitle(r.name), sku: p.sku };
    const contradiction = storeSkuContradiction(p, r);
    if (contradiction) skuIssues.push({ ...issue, reason: "title_contradicts", titlePieces: contradiction.titlePieces });
    else if (blocked.has(p.sku)) skuIssues.push({ ...issue, reason: "override" });
    else if (bound.has(p.sku)) skuIssues.push({ ...issue, reason: via.get(p.sku) === "override" ? "override" : "duplicate", boundTo: bound.get(p.sku)!.id });
    else take(p, r, "storeSku");
  }
  for (const p of local) {
    if (bound.has(p.sku) || blocked.has(p.sku)) continue;
    const r = matchByTitle(p, remote.filter((x) => !claimed.has(x.id)));
    if (r) take(p, r, "title");
  }
  return { bound, conflicts, skuIssues, via };
}

export const fetchWooProductBySku = async (sku: string) => {
  const list = await woo<WooProduct[]>(`/products?sku=${encodeURIComponent(sku)}`);
  return list[0];
};

/** Overlay live WooCommerce price / stock / id onto the local catalog entries (see bindCatalog / matchRemote for how they are bound). */
export function mergeWooIntoCatalog(local: Product[], remote: WooProduct[], overrides: Record<string, number> = {}): Product[] {
  const { bound } = bindCatalog(local, remote, overrides);
  return local.map((p) => {
    const r = bound.get(p.sku);
    if (!r) return p;
    const price = Number(r.price || r.regular_price || p.price);
    const compare = r.sale_price ? Number(r.regular_price) : undefined;
    const cap = r.max_quantity ?? (r.manage_stock && typeof r.stock_quantity === "number" ? r.stock_quantity : undefined);
    // A set whose contents nobody had confirmed takes its piece count from the store title ("… – 4 Adet") once it is
    // bound, so the page never shows an invented count (or a per-piece price from it) next to the real product.
    const counted = p.countUnknown ? titlePackSize(r.name) : undefined;
    return {
      ...p,
      ...(counted ? { packSize: counted, countUnknown: undefined } : {}),
      wooId: r.id,
      price: Number.isFinite(price) && price > 0 ? price : p.price,
      compareAtPrice: compare,
      inStock: r.stock_status !== "outofstock" && (cap === undefined || cap > 0),
      maxQuantity: cap !== undefined && cap > 0 ? cap : undefined,
    };
  });
}

/**
 * Which local products found a store product, and which store products nobody claimed (a renamed title, a model the
 * site does not list yet, or a new product whose SKU is not of the KD-MAXY scheme). Feeds the log line and the
 * token-protected health report. `conflicts`: SKUs left unbound because their hand-set id already belongs to another
 * SKU. `skuIssues`: store products whose KD-MAXY SKU names a site SKU but could not be bound to it (see StoreSkuIssue).
 */
export function bindingReport(local: Product[], remote: WooProduct[], overrides: Record<string, number> = {}) {
  const { bound, conflicts, skuIssues, via } = bindCatalog(local, remote, overrides);
  const claimed = new Set([...bound.values()].map((r) => r.id));
  return {
    boundSkus: [...bound.keys()],
    /** Site SKUs bound through the store's KD-MAXY SKU (no hand-set id needed). */
    boundByStoreSku: [...via].filter(([, how]) => how === "storeSku").map(([sku]) => sku),
    unboundSkus: local.filter((p) => !bound.has(p.sku)).map((p) => p.sku),
    unmatchedStore: remote
      .filter((r) => !claimed.has(r.id))
      .map((r) => ({ id: r.id, sku: r.sku, name: decodeTitle(r.name), inStock: r.stock_status !== "outofstock" })),
    conflicts,
    skuIssues,
  };
}

export async function createWooOrder(
  payload: CheckoutPayload,
  lines: { product: Product; quantity: number }[],
  shipping: number,
  codFee: number,
  status: "processing" | "pending" | "on-hold" = "processing",
  /** Proof of the checkout consent (contract + pre-information), kept on the order for disputes. */
  consent?: { at: string; version: string; ip?: string },
) {
  const method = PAYMENT_METHODS.find((m) => m.id === payload.payment)!;
  const body = {
    payment_method: method.wooId,
    payment_method_title: method.title,
    set_paid: false,
    status,
    customer_note: payload.address.note ?? "",
    billing: {
      first_name: payload.customer.firstName,
      last_name: payload.customer.lastName,
      address_1: payload.address.line1,
      city: payload.address.district,
      state: provinceCode(payload.address.city) || payload.address.city,
      postcode: payload.address.postcode || defaultPostcode(payload.address.city),
      country: "TR",
      email: payload.customer.email,
      phone: payload.customer.phone,
    },
    shipping: {
      first_name: payload.customer.firstName,
      last_name: payload.customer.lastName,
      address_1: payload.address.line1,
      city: payload.address.district,
      state: provinceCode(payload.address.city) || payload.address.city,
      postcode: payload.address.postcode || defaultPostcode(payload.address.city),
      country: "TR",
    },
    line_items: lines.map((l) =>
      l.product.wooId
        ? { product_id: l.product.wooId, quantity: l.quantity }
        : { sku: l.product.sku, name: l.product.name, quantity: l.quantity, total: (l.product.price * l.quantity).toFixed(2) },
    ),
    shipping_lines: [
      { method_id: shipping === 0 ? "free_shipping" : "flat_rate", method_title: shipping === 0 ? "Ücretsiz Kargo" : "Standart Kargo", total: shipping.toFixed(2) },
    ],
    fee_lines: codFee > 0 ? [{ name: "Kapıda Ödeme Hizmet Bedeli", total: codFee.toFixed(2) }] : [],
    meta_data: [
      { key: "_maxycell_payment_variant", value: payload.payment },
      { key: "_maxycell_channel", value: "headless-storefront" },
      ...(consent
        ? [
            { key: "_maxycell_consent_at", value: consent.at },
            { key: "_maxycell_consent_version", value: consent.version },
            ...(consent.ip ? [{ key: "_maxycell_consent_ip", value: consent.ip }] : []),
          ]
        : []),
    ],
  };
  return woo<WooOrder>("/orders", { method: "POST", body: JSON.stringify(body) });
}

export const fetchWooOrder = (id: string) => woo<WooOrder>(`/orders/${id}`, {}, 0);

export const updateWooOrder = (id: string, patch: Record<string, unknown>) =>
  woo<WooOrder>(`/orders/${id}`, { method: "PUT", body: JSON.stringify(patch) });

/** A private order note (visible to shop staff only). Notes are append-only history, so they never overwrite anything. */
export const addWooOrderNote = (id: string, note: string) =>
  woo<{ id: number }>(`/orders/${id}/notes`, { method: "POST", body: JSON.stringify({ note: note.slice(0, 600), customer_note: false }) });

/** Orders in the given states, newest first (one page: reconciliation only looks at the last two days). */
export const listWooOrders = (statuses: string[], opts: { after?: string; perPage?: number } = {}) =>
  woo<WooOrder[]>(
    `/orders?status=${statuses.join(",")}&per_page=${opts.perPage ?? 100}&orderby=date&order=desc${opts.after ? `&after=${encodeURIComponent(opts.after)}&dates_are_gmt=true` : ""}`,
    {},
    0,
  );

export const wooMeta = (o: WooOrder, key: string): string | undefined => {
  const v = o.meta_data?.find((m) => m.key === key)?.value;
  return v === undefined || v === null || v === "" ? undefined : String(v);
};
