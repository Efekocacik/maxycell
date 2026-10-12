/**
 * WooCommerce Store API (wc/store/v1) client. Server-only, needs NO credentials:
 * the public cart/checkout endpoints let a headless storefront quote shipping and
 * place orders on any WooCommerce site, using that store's own shipping rates,
 * fees and payment gateways. Used when WOO_URL is set but REST keys are not.
 */
import "server-only";
import type { CheckoutPayload, OrderSummary, PaymentMethod, Product, Quote } from "./types";
import { defaultPostcode, provinceCode } from "@/data/provinces";

const base = process.env.WOO_URL?.replace(/\/$/, "");
/** Gateway id used on the remote store for "Kredi / Banka Kartı" (teknokalite.com runs iyzico). */
export const STORE_CARD_GATEWAY = process.env.WOO_STORE_CARD_GATEWAY ?? "iyzico";

export interface StoreCart {
  items: { id: number; quantity: number; name: string }[];
  totals: { total_items: string; total_shipping: string | null; total_fees: string; total_price: string; currency_minor_unit: number };
  needs_shipping: boolean;
  shipping_rates: { package_id: number; shipping_rates: { rate_id: string; name: string; price: string; selected: boolean }[] }[];
  payment_methods: string[];
  errors: { code: string; message: string }[];
}

export interface StoreCheckoutResult {
  order_id: number;
  order_key: string;
  status: string;
  customer_id: number;
  billing_address: Record<string, string>;
  shipping_address: Record<string, string>;
  payment_method: string;
  payment_result: { payment_status: "success" | "pending" | "failure" | "error"; payment_details: { key: string; value: string }[]; redirect_url: string };
}

class StoreSession {
  private token = "";
  constructor(private readonly url: string) {}

  async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${this.url}/wp-json/wc/store/v1${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "maxycell-storefront/1.0",
        ...(this.token ? { "Cart-Token": this.token } : {}),
        ...(init.headers ?? {}),
      },
    });
    const next = res.headers.get("cart-token");
    if (next) this.token = next;
    const body = (await res.json().catch(() => ({}))) as T & { code?: string; message?: string };
    if (!res.ok) throw new Error(`Store API ${res.status} ${path}: ${body.message ?? body.code ?? "unknown"}`);
    return body;
  }

  start() {
    return this.call<StoreCart>("/cart");
  }

  addItem(id: number, quantity: number) {
    return this.call<StoreCart>("/cart/add-item", { method: "POST", body: JSON.stringify({ id, quantity }) });
  }

  updateCustomer(address: ReturnType<typeof toAddresses>) {
    return this.call<StoreCart>("/cart/update-customer", { method: "POST", body: JSON.stringify(address) });
  }

  selectRate(packageId: number, rateId: string) {
    return this.call<StoreCart>("/cart/select-shipping-rate", { method: "POST", body: JSON.stringify({ package_id: packageId, rate_id: rateId }) });
  }

  checkout(body: object) {
    return this.call<StoreCheckoutResult>("/checkout", { method: "POST", body: JSON.stringify(body) });
  }
}

export function toAddresses(payload: CheckoutPayload) {
  const state = provinceCode(payload.address.city);
  const common = {
    first_name: payload.customer.firstName,
    last_name: payload.customer.lastName,
    company: "",
    address_1: payload.address.line1,
    address_2: "",
    city: payload.address.district,
    state,
    postcode: payload.address.postcode || defaultPostcode(payload.address.city),
    country: "TR",
    phone: payload.customer.phone,
  };
  return {
    billing_address: { ...common, email: payload.customer.email },
    shipping_address: common,
  };
}

const minor = (v: string | null | undefined, unit: number) => (v ? Number(v) / 10 ** unit : 0);

function pickRate(cart: StoreCart) {
  const pkg = cart.shipping_rates[0];
  if (!pkg || pkg.shipping_rates.length === 0) return undefined;
  const selected = pkg.shipping_rates.find((r) => r.selected);
  const cheapest = [...pkg.shipping_rates].sort((a, b) => Number(a.price) - Number(b.price))[0];
  return { packageId: pkg.package_id, rate: selected ?? cheapest, cheapest };
}

async function buildCart(lines: { product: Product; quantity: number }[], payload?: CheckoutPayload) {
  if (!base) throw new Error("WOO_URL missing");
  const s = new StoreSession(base);
  await s.start();
  let cart: StoreCart | undefined;
  for (const l of lines) {
    if (!l.product.wooId) throw new Error(`Ürün mağazada bulunamadı: ${l.product.sku}`);
    cart = await s.addItem(l.product.wooId, l.quantity);
  }
  if (!cart) throw new Error("Sepet boş");
  if (payload) cart = await s.updateCustomer(toAddresses(payload));
  const picked = pickRate(cart);
  if (picked && picked.rate.rate_id !== picked.cheapest.rate_id) {
    cart = await s.selectRate(picked.packageId, picked.cheapest.rate_id);
  }
  return { session: s, cart };
}

export function paymentGatewayFor(payment: PaymentMethod) {
  return payment === "card" ? STORE_CARD_GATEWAY : payment === "bacs" ? "bacs" : "cod";
}

export function quoteFromCart(cart: StoreCart): Quote {
  const unit = cart.totals.currency_minor_unit;
  const picked = pickRate(cart);
  return {
    subtotal: minor(cart.totals.total_items, unit),
    shipping: minor(cart.totals.total_shipping, unit),
    shippingLabel: picked ? picked.rate.name : cart.needs_shipping ? "Kargo" : "Kargo gerekmiyor",
    fees: minor(cart.totals.total_fees, unit),
    total: minor(cart.totals.total_price, unit),
    source: "store-api",
  };
}

/** Totals the remote store would charge for these lines (and address, when known). */
export async function storeQuote(lines: { product: Product; quantity: number }[], payload?: CheckoutPayload) {
  const { cart } = await buildCart(lines, payload);
  return { quote: quoteFromCart(cart), paymentMethods: cart.payment_methods };
}

/** Which gateways the remote store currently offers (cached 5 minutes). */
export async function storePaymentMethods(): Promise<string[]> {
  if (!base) return [];
  try {
    const res = await fetch(`${base}/wp-json/wc/store/v1/cart`, { next: { revalidate: 300 }, headers: { "User-Agent": "maxycell-storefront/1.0" } });
    if (!res.ok) return [];
    const cart = (await res.json()) as StoreCart;
    return cart.payment_methods ?? [];
  } catch {
    return [];
  }
}

/** Places the order on the remote store with the customer's address and chosen gateway. */
export async function storeCheckout(payload: CheckoutPayload, lines: { product: Product; quantity: number }[]): Promise<OrderSummary> {
  const { session, cart } = await buildCart(lines, payload);
  const gateway = paymentGatewayFor(payload.payment);
  if (!cart.payment_methods.includes(gateway)) {
    throw new Error(`Mağaza bu ödeme yöntemini sunmuyor: ${gateway} (mevcut: ${cart.payment_methods.join(", ") || "yok"})`);
  }
  const quote = quoteFromCart(cart);
  const result = await session.checkout({
    ...toAddresses(payload),
    customer_note: [payload.address.note, payload.payment === "cod_card" ? "Kapıda kartla ödeme talep edildi." : ""].filter(Boolean).join(" "),
    payment_method: gateway,
    create_account: false,
    extensions: {},
  });
  const pr = result.payment_result;
  if (pr?.payment_status === "failure" || pr?.payment_status === "error") {
    throw new Error(`Ödeme başlatılamadı (${pr.payment_status})`);
  }
  return {
    id: String(result.order_id),
    number: String(result.order_id),
    status: result.status,
    total: quote.total,
    shipping: quote.shipping,
    fees: quote.fees,
    payment: payload.payment,
    createdAt: new Date().toISOString(),
    source: "store-api",
    orderKey: result.order_key,
    redirectUrl: pr?.redirect_url || undefined,
    lines: lines.map((l) => ({ sku: l.product.sku, name: l.product.name, quantity: l.quantity, unitPrice: l.product.price })),
    customer: payload.customer,
    address: payload.address,
  };
}
