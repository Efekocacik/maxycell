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
import type { CheckoutPayload, Product } from "./types";
import { PAYMENT_METHODS } from "./shipping";

export interface WooProduct {
  id: number;
  name: string;
  slug: string;
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  stock_status: "instock" | "outofstock" | "onbackorder";
  images: { src: string; alt: string }[];
  categories: { id: number; name: string; slug: string }[];
}

export interface WooOrder {
  id: number;
  number: string;
  status: string;
  total: string;
  date_created: string;
  payment_method: string;
  line_items: { sku: string; name: string; quantity: number; price: number | string }[];
}

const base = process.env.WOO_URL?.replace(/\/$/, "");
const key = process.env.WOO_CONSUMER_KEY;
const secret = process.env.WOO_CONSUMER_SECRET;

export const wooConfigured = Boolean(base && key && secret);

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

export const fetchWooProducts = () =>
  woo<WooProduct[]>("/products?per_page=100&status=publish");

export const fetchWooProductBySku = async (sku: string) => {
  const list = await woo<WooProduct[]>(`/products?sku=${encodeURIComponent(sku)}`);
  return list[0];
};

/** Overlay live WooCommerce price / stock / id onto the local catalog entries by SKU. */
export function mergeWooIntoCatalog(local: Product[], remote: WooProduct[]): Product[] {
  const bySku = new Map(remote.map((r) => [r.sku, r]));
  return local.map((p) => {
    const r = bySku.get(p.sku);
    if (!r) return p;
    const price = Number(r.price || r.regular_price || p.price);
    const compare = r.sale_price ? Number(r.regular_price) : undefined;
    return {
      ...p,
      wooId: r.id,
      price: Number.isFinite(price) && price > 0 ? price : p.price,
      compareAtPrice: compare,
      inStock: r.stock_status !== "outofstock",
    };
  });
}

export async function createWooOrder(payload: CheckoutPayload, lines: { product: Product; quantity: number }[], shipping: number, codFee: number) {
  const method = PAYMENT_METHODS.find((m) => m.id === payload.payment)!;
  const body = {
    payment_method: method.wooId,
    payment_method_title: method.title,
    set_paid: false,
    status: "processing",
    customer_note: payload.address.note ?? "",
    billing: {
      first_name: payload.customer.firstName,
      last_name: payload.customer.lastName,
      address_1: payload.address.line1,
      city: payload.address.city,
      state: payload.address.district,
      postcode: payload.address.postcode ?? "",
      country: "TR",
      email: payload.customer.email,
      phone: payload.customer.phone,
    },
    shipping: {
      first_name: payload.customer.firstName,
      last_name: payload.customer.lastName,
      address_1: payload.address.line1,
      city: payload.address.city,
      state: payload.address.district,
      postcode: payload.address.postcode ?? "",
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
    ],
  };
  return woo<WooOrder>("/orders", { method: "POST", body: JSON.stringify(body) });
}

export const fetchWooOrder = (id: string) => woo<WooOrder>(`/orders/${id}`, {}, 0);
