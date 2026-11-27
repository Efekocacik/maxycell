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

const authHeader = () => "Basic " + Buffer.from(`${key}:${secret}`).toString("base64");

async function woo<T>(path: string, init: RequestInit = {}, revalidate = 300): Promise<T> {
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
  return res.json() as Promise<T>;
}

/**
 * Only the Maxycell range: the shop sells other brands too, and a plain list stops at 100 products.
 * `ids` are products bound by hand (WOO_ID_OVERRIDES); they are fetched even when their title no longer says "Maxycell".
 */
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
    const res = await fetch(`${base}/wp-json/wc/store/v1/products?${query}&per_page=100`, { next: { revalidate: 300 } });
    if (!res.ok) throw new Error(`Store API ${res.status}`);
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

/**
 * Match a remote product to a local one:
 *  1. a hand-set store id (`overrides`, by local SKU) always wins, whatever the title says;
 *  2. the SKU;
 *  3. otherwise the title must contain "Maxycell" and the model code as a whole token (e.g. "Maxycell CR2032 3V … – 6 Adet"),
 *     must not be a mixed pack, and its "N Adet" must equal the local pack size. A title without a count may bind;
 *     a different count never does (a 5-piece store product must not sell a 6-pack), the product stays unbound instead.
 * Multi-card packs (`cards` > 1) stop after step 2: they bind by their hand-set id only, never by a title.
 * `claimed`: store ids already bound to another SKU; they are never handed out a second time.
 * Store SKUs are Amazon/barcode numbers that never equal ours, so in practice single cards bind by step 3.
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
  const bySku = free.find((r) => r.sku === local.sku);
  if (bySku) return bySku;
  if ((local.cards ?? 1) > 1) return undefined;
  const code = local.model.toLowerCase();
  const re = new RegExp(`(^|[^a-z0-9])${code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i");
  const candidates = free.filter((r) => {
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

/** Store ids written for more than one SKU in the hand-set table: a mistake that must never sell one product as two. */
export function duplicateOverrideIds(overrides: Record<string, number>): { id: number; skus: string[] }[] {
  const bySku = new Map<number, string[]>();
  for (const [sku, id] of Object.entries(overrides)) bySku.set(id, [...(bySku.get(id) ?? []), sku]);
  return [...bySku].filter(([, skus]) => skus.length > 1).map(([id, skus]) => ({ id, skus }));
}

/**
 * Binds the whole catalog at once, so one store product can never be bound to two SKUs:
 *  1. hand-set ids first (in catalog order; a second SKU naming an id that is already taken stays unbound and is
 *     reported in `conflicts`);
 *  2. then everything else by SKU / title, skipping store products already taken.
 */
export function bindCatalog(local: Product[], remote: WooProduct[], overrides: Record<string, number> = {}) {
  const bound = new Map<string, WooProduct>();
  const claimed = new Set<number>();
  const conflicts: { sku: string; id: number; boundTo: string }[] = [];
  const owner = new Map<number, string>();
  for (const p of local) {
    const id = overrides[p.sku];
    if (!id) continue;
    const r = remote.find((x) => x.id === id);
    if (!r) continue;
    if (claimed.has(id)) {
      conflicts.push({ sku: p.sku, id, boundTo: owner.get(id)! });
      continue;
    }
    bound.set(p.sku, r);
    claimed.add(id);
    owner.set(id, p.sku);
  }
  for (const p of local) {
    if (bound.has(p.sku)) continue;
    // A SKU whose own id lost to another SKU must not fall back to a title: the table says which product it is.
    if (conflicts.some((c) => c.sku === p.sku)) continue;
    const r = matchRemote(p, remote, {}, claimed);
    if (!r) continue;
    bound.set(p.sku, r);
    claimed.add(r.id);
    owner.set(r.id, p.sku);
  }
  return { bound, conflicts };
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
 * Which local products found a store product, and which store products nobody claimed (a renamed title or a model
 * the site does not list yet). Feeds the log line and the token-protected health report. `conflicts`: SKUs left
 * unbound because their hand-set id already belongs to another SKU.
 */
export function bindingReport(local: Product[], remote: WooProduct[], overrides: Record<string, number> = {}) {
  const { bound, conflicts } = bindCatalog(local, remote, overrides);
  const claimed = new Set([...bound.values()].map((r) => r.id));
  return {
    boundSkus: [...bound.keys()],
    unboundSkus: local.filter((p) => !bound.has(p.sku)).map((p) => p.sku),
    unmatchedStore: remote.filter((r) => !claimed.has(r.id)).map((r) => ({ id: r.id, name: r.name, inStock: r.stock_status !== "outofstock" })),
    conflicts,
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
