/**
 * Backfill of the owner panel's order log from the store: orders this site created on teknokalite before the log
 * existed (the log only starts with the package that writes it). Pure: the store call and the file write live in
 * adminOrders.ts / orderLog.ts, so the rules here can be tested on their own.
 *
 * Which store orders are ours: teknokalite also sells Maxycell batteries in its own shop, so "has a Maxycell product"
 * would pull in its customers. Only two marks prove an order came through this site:
 *  - Store API orders (the live mode) carry the checkout consent line in the order note (consentLine in woostore.ts:
 *    "[Onay: sözleşme <version> · <time> …]"); the store's own checkout never writes it.
 *  - REST orders carry the meta `_maxycell_channel = headless-storefront`.
 */
import type { OrderLogLine, OrderLogRecord } from "./orderLog";
import type { PaymentMethod, Product } from "./types";

/** The fixed start of consentLine(). A unit test holds the two together. */
export const SITE_CONSENT_MARK = "[Onay: sözleşme ";
/** What the checkout appends to the note for "kapıda kartla" (woostore.ts); the store only sees gateway "cod". */
export const COD_CARD_NOTE = "Kapıda kartla ödeme talep edildi.";

export interface WooImportLine {
  product_id?: number;
  variation_id?: number;
  sku?: string;
  name?: string;
  quantity?: number;
  /** Unit price at order time (a number in wc/v3). */
  price?: number | string;
  total?: string;
  total_tax?: string;
}

export interface WooImportAddress {
  first_name?: string;
  last_name?: string;
  phone?: string;
  email?: string;
  address_1?: string;
  city?: string;
  state?: string;
  postcode?: string;
}

/** The wc/v3 order fields the import reads (see IMPORT_FIELDS in wooAdminClient.ts). */
export interface WooImportOrder {
  id: number;
  number?: string;
  status: string;
  /** UTC without a zone suffix. */
  date_created_gmt?: string;
  date_created?: string;
  payment_method?: string;
  customer_note?: string;
  total?: string;
  shipping_total?: string;
  shipping_tax?: string;
  fee_lines?: { total?: string; total_tax?: string }[];
  line_items?: WooImportLine[];
  billing?: WooImportAddress;
  shipping?: WooImportAddress;
  meta_data?: { key?: string; value?: unknown }[];
}

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
const round = (n: number) => Math.round(n * 100) / 100;

/** Did this order come through this site? (See the file comment.) */
export function isSiteOrder(o: WooImportOrder): boolean {
  if ((o.customer_note ?? "").includes(SITE_CONSENT_MARK)) return true;
  return (o.meta_data ?? []).some((m) => m.key === "_maxycell_channel" && m.value === "headless-storefront");
}

/** The buyer's own note, without what the checkout added (consent line, "kapıda kartla"). */
export function buyerNote(note: string | undefined): string | undefined {
  const own = (note ?? "")
    .replace(/\[Onay: sözleşme [^\]]*\]/g, "")
    .replace(COD_CARD_NOTE, "")
    .replace(/\s+/g, " ")
    .trim();
  return own || undefined;
}

/** "2026-11-20T09:15:00" (UTC, no zone) → ISO with Z. Falls back to the local-time field read as UTC+3 (Türkiye). */
export function createdAtOf(o: WooImportOrder): string | undefined {
  const gmt = o.date_created_gmt;
  if (gmt) {
    const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(gmt) ? gmt : `${gmt}Z`);
    if (Number.isFinite(t)) return new Date(t).toISOString();
  }
  const local = o.date_created;
  if (local) {
    const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(local) ? local : `${local}+03:00`);
    if (Number.isFinite(t)) return new Date(t).toISOString();
  }
  return undefined;
}

export function paymentOf(o: WooImportOrder): PaymentMethod {
  if (o.payment_method === "bacs") return "bacs";
  if (o.payment_method === "cod") return (o.customer_note ?? "").includes(COD_CARD_NOTE) ? "cod_card" : "cod";
  return "card";
}

/**
 * One store order as an order-log record. Lines are named from the site catalog when the store product is bound
 * (`wooId`), so they read like the site's own records; the price is always the one the store charged.
 */
export function importRecordFrom(o: WooImportOrder, catalog: Pick<Product, "sku" | "name" | "wooId" | "cards" | "packSize" | "countUnknown">[], provinceName: (code: string) => string = (c) => c): OrderLogRecord | undefined {
  const createdAt = createdAtOf(o);
  if (!createdAt || !Number.isInteger(o.id) || o.id <= 0) return undefined;
  const byWooId = new Map(catalog.filter((p) => p.wooId).map((p) => [p.wooId!, p]));
  const lines: OrderLogLine[] = (o.line_items ?? []).map((li) => {
    const p = byWooId.get(li.variation_id || 0) ?? byWooId.get(li.product_id ?? 0);
    const qty = Math.max(1, Math.round(num(li.quantity)));
    // wc/v3 gives the unit price; an old store may leave it out, then the line total over the quantity.
    const unitPrice = round(li.price !== undefined && li.price !== "" ? num(li.price) : num(li.total) / qty);
    return p
      ? { sku: p.sku, name: p.name, cards: p.cards ?? 1, pieces: p.countUnknown ? undefined : p.packSize, qty, unitPrice }
      : { sku: li.sku || `woo-${li.product_id ?? "?"}`, name: li.name || "Ürün", cards: 1, qty, unitPrice };
  });
  const b = o.billing ?? {};
  const s = o.shipping ?? {};
  const state = s.state || b.state || "";
  return {
    v: 1,
    id: String(o.id),
    number: o.number || String(o.id),
    createdAt,
    mode: (o.meta_data ?? []).some((m) => m.key === "_maxycell_channel") ? "woocommerce" : "store-api",
    payment: paymentOf(o),
    status: o.status,
    totals: {
      items: round(lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0)),
      shipping: round(num(o.shipping_total)),
      fees: round((o.fee_lines ?? []).reduce((sum, f) => sum + num(f.total), 0)),
      total: round(num(o.total)),
    },
    lines,
    customer: { name: `${b.first_name ?? ""} ${b.last_name ?? ""}`.trim(), phone: b.phone ?? "", email: b.email ?? "" },
    address: {
      line1: s.address_1 || b.address_1 || "",
      district: s.city || b.city || "",
      city: state ? provinceName(state) : "",
      postcode: b.postcode || undefined,
      note: buyerNote(o.customer_note),
    },
    importedAt: new Date().toISOString(),
  };
}

export interface ImportPlan {
  /** Records to add, oldest first. */
  add: OrderLogRecord[];
  /** Store orders looked at. */
  scanned: number;
  /** Of those, orders that came through this site. */
  siteOrders: number;
  /** Site orders already in the log. */
  already: number;
}

/** Which store orders to add: site orders not in the log yet (by store order id), inside the log's retention window. */
export function planImport(orders: WooImportOrder[], loggedIds: Set<string>, catalog: Parameters<typeof importRecordFrom>[1], provinceName?: (code: string) => string, retentionFrom?: number): ImportPlan {
  const add: OrderLogRecord[] = [];
  let siteOrders = 0;
  let already = 0;
  const seen = new Set<string>();
  for (const o of orders) {
    if (!isSiteOrder(o)) continue;
    siteOrders++;
    const id = String(o.id);
    if (loggedIds.has(id) || seen.has(id)) {
      already++;
      continue;
    }
    const rec = importRecordFrom(o, catalog, provinceName);
    if (!rec) continue;
    if (retentionFrom !== undefined && Date.parse(rec.createdAt) < retentionFrom) continue;
    seen.add(id);
    add.push(rec);
  }
  add.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { add, scanned: orders.length, siteOrders, already };
}
