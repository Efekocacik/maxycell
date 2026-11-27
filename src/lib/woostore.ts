/**
 * WooCommerce Store API (wc/store/v1) client. Server-only, needs NO credentials:
 * the public cart/checkout endpoints let a headless storefront quote shipping and
 * place orders on any WooCommerce site, using that store's own shipping rates,
 * fees and payment gateways. Used when WOO_URL is set but REST keys are not.
 */
import "server-only";
import { env } from "./env";
import type { CheckoutPayload, OrderSummary, PaymentMethod, Product, Quote } from "./types";
import { defaultPostcode, provinceCode } from "@/data/provinces";

const base = env.wooUrl;

/** Offline gateways; anything else the store lists is its online (card) payment method. */
const OFFLINE_GATEWAYS = new Set(["cod", "bacs", "cheque"]);

/**
 * The store's own card gateway, whatever it is called (iyzico, PayTR, Stripe…): the WOO_STORE_CARD_GATEWAY pin when set,
 * else the first online gateway the store lists. An empty list (store unreachable) means "unknown", not "none".
 */
export function storeCardGateway(methods: string[]): string | undefined {
  if (env.storeCardGateway) return methods.length === 0 || methods.includes(env.storeCardGateway) ? env.storeCardGateway : undefined;
  return methods.find((m) => !OFFLINE_GATEWAYS.has(m));
}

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

  /** The Store API cart token of this guest session (empty until the store answered once). */
  get cartToken() {
    return this.token;
  }

  async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    // Cache-bust GETs: some hosts cache anonymous Store API responses (token included).
    const isGet = !init.method || init.method === "GET";
    const url = `${this.url}/wp-json/wc/store/v1${path}${isGet ? `${path.includes("?") ? "&" : "?"}_=${Date.now()}` : ""}`;
    const res = await fetch(url, {
      ...init,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "maxycell-storefront/1.0",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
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

  /** Opens a guest session. Cache-busted GET: POSTs without a token/nonce are rejected (401). */
  start() {
    return this.call<StoreCart>("/cart");
  }

  addItem(id: number, quantity: number) {
    return this.call<StoreCart>("/cart/add-item", { method: "POST", body: JSON.stringify({ id, quantity }) });
  }

  /** DELETE /cart/items answers with the (now empty) item list, not a cart. */
  clearItems() {
    return this.call<unknown[]>("/cart/items", { method: "DELETE" });
  }

  updateCustomer(address: ReturnType<typeof toAddresses> | ReturnType<typeof toRegion>) {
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
  // Some stores (checkout field editors) mark every address field as required, so never send
  // empty strings: individuals get "Bireysel" as company and the district as the second line.
  const common = {
    first_name: payload.customer.firstName,
    last_name: payload.customer.lastName,
    company: "Bireysel",
    address_1: payload.address.line1,
    address_2: `${payload.address.district} / ${payload.address.city}`,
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

const cartMatches = (cart: StoreCart, lines: { product: Product; quantity: number }[]) =>
  cart.items.length === lines.length &&
  lines.every((l) => cart.items.some((i) => i.id === l.product.wooId && i.quantity === l.quantity));

/**
 * Only what a shipping zone can depend on (country, province, postcode): the pay cart's token travels in a URL that
 * the store's analytics scripts record, so that cart must never hold a name, street, phone or e-mail.
 */
export function toRegion(payload: CheckoutPayload) {
  const region = { country: "TR", state: provinceCode(payload.address.city), postcode: payload.address.postcode || defaultPostcode(payload.address.city) };
  return { billing_address: region, shipping_address: region };
}

async function buildCart(lines: { product: Product; quantity: number }[], payload?: CheckoutPayload, { personal = true } = {}) {
  if (!base) throw new Error("WOO_URL missing");
  if (!lines.length) throw new Error("Sepet boş");
  for (const l of lines) {
    if (!l.product.wooId) throw new Error(`Ürün mağazada bulunamadı: ${l.product.sku}`);
  }
  const s = new StoreSession(base);
  // The session GET is cache-busted so a cached anonymous /cart can never hand us a shared token;
  // the contents are verified anyway and rebuilt if the session carried anything foreign.
  let cart = await s.start();
  if (cart.items.length) await s.clearItems();
  for (const l of lines) cart = await s.addItem(l.product.wooId!, l.quantity);
  if (!cartMatches(cart, lines)) {
    // Session carried foreign items/quantities: wipe it and rebuild from scratch.
    await s.clearItems();
    for (const l of lines) cart = await s.addItem(l.product.wooId!, l.quantity);
    if (!cartMatches(cart, lines)) throw new Error("Mağaza sepeti doğrulanamadı, lütfen tekrar deneyin.");
  }
  if (payload) cart = await s.updateCustomer(personal ? toAddresses(payload) : toRegion(payload));
  const picked = pickRate(cart);
  if (picked && picked.rate.rate_id !== picked.cheapest.rate_id) {
    cart = await s.selectRate(picked.packageId, picked.cheapest.rate_id);
  }
  return { session: s, cart };
}

export function paymentGatewayFor(payment: PaymentMethod, methods: string[]) {
  return payment === "card" ? storeCardGateway(methods) : payment === "bacs" ? "bacs" : "cod";
}

/** WooCommerce's own "pay for this order" page: the fallback when a gateway hands no redirect back through the Store API. */
export const storePayUrl = (orderId: number, orderKey: string) =>
  `${base}/${env.storeCheckoutPath}/order-pay/${orderId}/?pay_for_order=true&key=${encodeURIComponent(orderKey)}`;

/**
 * Where a customer may be sent to pay: the shop itself or the payment provider, over https (plain http only for a
 * local test shop). Anything else the backend answers with is ignored, so a tampered response can't turn the
 * checkout into an open redirect to a look-alike payment page.
 */
export function isTrustedPayUrl(raw: string | undefined, shop = base): raw is string {
  if (!raw || !shop) return false;
  try {
    const url = new URL(raw);
    const shopHost = new URL(shop);
    const local = /^(localhost|127\.0\.0\.1)$/.test(shopHost.hostname);
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return false;
    return url.hostname === shopHost.hostname || /(^|\.)(iyzipay|iyzico)\.com$/.test(url.hostname);
  } catch {
    return false;
  }
}

/**
 * The store's card plugin (iyzico) builds its payment form from the *browser's* store cart (cart items x current store
 * price + shipping), but this headless flow places the order server-side, so the customer would arrive with an empty
 * (or a stale) store cart and the form would fail or charge the wrong basket.
 *
 * WooCommerce restores a Store API cart into the browser when a page is opened with `?session=<Cart-Token>` (the
 * mechanism behind its shareable checkout links): it replaces whatever cart the visitor had and stays for later pages.
 * Only the items and the chosen shipping rate come back, not the address. So a second guest cart with exactly the
 * order's lines (and only the province/postcode, see toRegion) is prepared server-side, and its token rides on the pay
 * link. Any number of products works, and the URL carries no quantity a customer could edit. The token is valid ~48 h.
 * (Checked on teknokalite.com 2026-11-27: an existing cart was replaced, the restored cart survived the next page, the
 * flat 120 TL rate is the same with or without an address.) A gateway's own page (iyzico domain) is left untouched:
 * only the store reads the token, so it must not leak anywhere else.
 */
export function withStoreSession(payUrl: string, cartToken: string, shop = base) {
  const url = new URL(payUrl);
  if (!shop || url.hostname !== new URL(shop).hostname) return payUrl;
  url.searchParams.delete("add-to-cart");
  url.searchParams.delete("quantity");
  url.searchParams.set("session", cartToken);
  return url.toString();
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
    const res = await fetch(`${base}/wp-json/wc/store/v1/cart?_=${Math.floor(Date.now() / 300_000)}`, {
      next: { revalidate: 300 },
      headers: { "User-Agent": "maxycell-storefront/1.0", "Cache-Control": "no-cache" },
    });
    if (!res.ok) return [];
    const cart = (await res.json()) as StoreCart;
    return cart.payment_methods ?? [];
  } catch {
    return [];
  }
}

/** One fixed, greppable line: which text the buyer accepted, when, and from where. */
export const consentLine = (c?: { at: string; version: string; ip?: string }) =>
  c ? `[Onay: sözleşme ${c.version} · ${c.at}${c.ip ? ` · IP ${c.ip}` : ""}]` : "";

/** Places the order on the remote store with the customer's address and chosen gateway. */
export async function storeCheckout(
  payload: CheckoutPayload,
  lines: { product: Product; quantity: number }[],
  consent?: { at: string; version: string; ip?: string },
): Promise<OrderSummary> {
  // The cart the pay page will charge is prepared BEFORE the order exists: if the store refuses it, nothing is created.
  const payCart = payload.payment === "card" ? await buildCart(lines, payload, { personal: false }) : undefined;
  if (payCart && !payCart.session.cartToken) throw new Error("Mağaza ödeme sepeti hazırlanamadı, lütfen tekrar deneyin.");
  const { session, cart } = await buildCart(lines, payload);
  const gateway = paymentGatewayFor(payload.payment, cart.payment_methods);
  if (!gateway || !cart.payment_methods.includes(gateway)) {
    throw new Error(`Mağaza bu ödeme yöntemini sunmuyor: ${payload.payment} (mevcut: ${cart.payment_methods.join(", ") || "yok"})`);
  }
  const quote = quoteFromCart(cart);
  const result = await session.checkout({
    ...toAddresses(payload),
    // The Store API takes no custom fields, so the consent record travels as a fixed line of the order note.
    customer_note: [payload.address.note, payload.payment === "cod_card" ? "Kapıda kartla ödeme talep edildi." : "", consentLine(consent)].filter(Boolean).join(" "),
    payment_method: gateway,
    create_account: false,
    extensions: {},
  });
  const pr = result.payment_result;
  if (pr?.payment_status === "failure" || pr?.payment_status === "error") {
    throw new Error(`Ödeme başlatılamadı (${pr.payment_status})`);
  }
  // A card order is paid on the store itself: use the gateway's own page, else WooCommerce's pay-for-order page
  // (the order already exists and waits there), so a missing redirect never strands a created order.
  const payUrl = (isTrustedPayUrl(pr?.redirect_url) ? pr.redirect_url : undefined) || (payload.payment === "card" && pr?.payment_status !== "success" ? storePayUrl(result.order_id, result.order_key) : undefined);
  const redirectUrl = payUrl && payCart ? withStoreSession(payUrl, payCart.session.cartToken) : payUrl;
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
    redirectUrl,
    lines: lines.map((l) => ({ sku: l.product.sku, name: l.product.name, quantity: l.quantity, unitPrice: l.product.price })),
    customer: payload.customer,
    address: payload.address,
  };
}
