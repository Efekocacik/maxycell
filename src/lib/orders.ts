import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CheckoutPayload, OrderSummary, Product, Quote } from "./types";
import { codFeeFor, shippingFor } from "./shipping";
import { addWooOrderNote, createWooOrder, fetchWooOrder, listWooOrders, updateWooOrder, wooConfigured, wooMeta, wooReadable, type WooOrder } from "./woocommerce";
import { storeCheckout, storeQuote } from "./woostore";
import { consentRecord } from "./consent";
import { provinceName } from "@/data/provinces";
import { env } from "./env";

const dataDir = env.dataDir;
const file = path.join(dataDir, "orders.json");

async function readLocal(): Promise<OrderSummary[]> {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return [];
  }
}

async function writeLocal(orders: OrderSummary[]) {
  await mkdir(dataDir, { recursive: true });
  await writeFile(file, JSON.stringify(orders, null, 2));
}

export function priceOrder(lines: { product: Product; quantity: number }[], payment: string) {
  const subtotal = lines.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const shipping = shippingFor(subtotal);
  const codFee = codFeeFor(payment);
  return { subtotal, shipping, codFee, total: subtotal + shipping + codFee };
}

export const localQuote = (lines: { product: Product; quantity: number }[], payment: string): Quote => {
  const p = priceOrder(lines, payment);
  return { subtotal: p.subtotal, shipping: p.shipping, shippingLabel: p.shipping === 0 ? "Ücretsiz kargo" : "Standart kargo", fees: p.codFee, total: p.total, source: "local" };
};

/** Mode of operation, derived from env: REST keys → woocommerce, URL only → store-api, else local. */
export const orderMode = (): OrderSummary["source"] => (wooConfigured ? "woocommerce" : wooReadable ? "store-api" : "local");

/** Authoritative totals for the checkout page. Store API mode asks the remote store. */
export async function quoteOrder(lines: { product: Product; quantity: number }[], payload: CheckoutPayload | undefined, payment: string): Promise<Quote> {
  if (orderMode() === "store-api") {
    try {
      return (await storeQuote(lines, payload)).quote;
    } catch (err) {
      console.error("[quote] store quote failed, using local rules:", (err as Error).message);
    }
  }
  return localQuote(lines, payment);
}

export async function placeOrder(
  payload: CheckoutPayload,
  lines: { product: Product; quantity: number }[],
  opts: { status?: "processing" | "pending" | "on-hold"; /** Buyer address, kept with the consent record. */ ip?: string } = {},
): Promise<OrderSummary> {
  const status = opts.status ?? (payload.payment === "bacs" ? "on-hold" : "processing");
  const { shipping, codFee, total } = priceOrder(lines, payload.payment);
  const summaryLines = lines.map((l) => ({
    sku: l.product.sku,
    name: l.product.name,
    quantity: l.quantity,
    unitPrice: l.product.price,
  }));

  const consent = consentRecord(opts.ip);

  if (orderMode() === "store-api") {
    return storeCheckout(payload, lines, consent);
  }

  if (wooConfigured) {
    const order = await createWooOrder(payload, lines, shipping, codFee, status, consent);
    return {
      id: String(order.id),
      number: order.number,
      status: order.status,
      total: Number(order.total),
      payment: payload.payment,
      createdAt: order.date_created,
      source: "woocommerce",
      lines: summaryLines,
      customer: payload.customer,
      address: payload.address,
    };
  }

  const orders = await readLocal();
  const seq = orders.length + 1001;
  const order: OrderSummary = {
    id: `MXC${seq}`,
    number: String(seq),
    status,
    total,
    payment: payload.payment,
    createdAt: new Date().toISOString(),
    source: "local",
    lines: summaryLines,
    customer: payload.customer,
    address: payload.address,
  };
  orders.push(order);
  await writeLocal(orders);
  return order;
}

/** An order as the storefront sees it, plus the payment bookkeeping the store keeps in custom fields. */
export interface OrderView extends OrderSummary {
  /** Paid through iyzico's TEST environment (only possible on the live site by explicit opt-in): the goods must not ship. */
  sandbox?: boolean;
  /** Payment received but not released: "fraud" (iyzico risk review), "mismatch" (amount/currency), "store" (store update failed). */
  review?: string;
  /** Checkout-form token and init time (epoch ms), kept so a payment can be settled without the customer coming back. */
  iyzicoToken?: string;
  initAt?: number;
  /** iyzico payment id written when a payment was recorded on this order (settled, held or flagged). */
  iyzicoPaymentId?: string;
  vatIncluded?: boolean;
}

function fromWoo(o: WooOrder): OrderView {
  const fees = (o.fee_lines ?? []).reduce((sum, f) => sum + (Number(f.total) || 0), 0);
  const shipping = Number(o.shipping_total);
  const initAt = Number(wooMeta(o, "_iyzico_init_at"));
  return {
    id: String(o.id),
    number: o.number,
    status: o.status,
    total: Number(o.total),
    payment: o.payment_method === "bacs" ? "bacs" : o.payment_method === "cod" ? "cod" : "card",
    createdAt: o.date_created,
    source: "woocommerce",
    paymentRef: o.transaction_id || undefined,
    ...(o.shipping_total !== undefined && Number.isFinite(shipping) ? { shipping } : {}),
    ...(o.fee_lines ? { fees } : {}),
    lines: o.line_items.map((l) => ({ sku: l.sku, name: l.name, quantity: l.quantity, unitPrice: Number(l.price) })),
    customer: { firstName: o.billing.first_name, lastName: o.billing.last_name, email: o.billing.email ?? "", phone: o.billing.phone ?? "" },
    address: { line1: o.shipping.address_1 || o.billing.address_1, district: o.shipping.city || o.billing.city, city: provinceName(o.shipping.state || o.billing.state), postcode: o.billing.postcode, note: o.customer_note },
    sandbox: wooMeta(o, "_iyzico_sandbox") === "1" || undefined,
    review: wooMeta(o, "_iyzico_review"),
    iyzicoPaymentId: wooMeta(o, "_iyzico_payment_id") || undefined,
    iyzicoToken: wooMeta(o, "_iyzico_token"),
    initAt: Number.isFinite(initAt) && initAt > 0 ? initAt : undefined,
    vatIncluded: o.prices_include_tax || undefined,
  };
}

/**
 * Reads an order and tells "does not exist" (undefined) apart from "could not ask" (throws). Settling a payment must not
 * treat a store outage as a missing order.
 */
export async function loadOrderStrict(id: string): Promise<OrderView | undefined> {
  if (wooConfigured && /^\d+$/.test(id)) {
    try {
      return fromWoo(await fetchWooOrder(id));
    } catch (err) {
      if (/^WooCommerce 404 /.test((err as Error).message)) return undefined;
      throw err;
    }
  }
  return (await readLocal()).find((o) => o.id === id);
}

export async function getOrder(id: string): Promise<OrderView | undefined> {
  try {
    return await loadOrderStrict(id);
  } catch {
    return undefined;
  }
}

/** What iyzico confirmed, as far as the order check needs it. */
export interface PaidFacts {
  basketId?: string;
  paidPrice?: string;
  currency?: string;
}

/** "ok", or why a payment confirmed by iyzico must not release this order. */
export function assessPayment(order: OrderSummary, facts: PaidFacts): "ok" | "basket" | "currency" | "amount" {
  if (!facts.basketId || facts.basketId !== order.id) return "basket";
  if (facts.currency !== "TRY") return "currency";
  const paid = Number(facts.paidPrice);
  if (facts.paidPrice === undefined || !Number.isFinite(paid) || paid + 0.01 < order.total) return "amount";
  return "ok";
}

/**
 * Does a payment confirmed by iyzico really belong to this order and cover it? The 3D Secure callback receives the order
 * id from a form field anyone can post to, so a real payment for a cheap order must not be able to settle a bigger one.
 * Fails closed: an order that can't be read, a missing amount or any currency other than TRY all say no.
 */
export async function paymentCoversOrder(orderId: string, result: PaidFacts): Promise<boolean> {
  try {
    const order = await loadOrderStrict(orderId);
    return Boolean(order) && assessPayment(order!, result) === "ok";
  } catch {
    return false;
  }
}

async function updateLocal(id: string, patch: Partial<OrderSummary>) {
  const orders = await readLocal();
  const i = orders.findIndex((o) => o.id === id);
  if (i < 0) return undefined;
  orders[i] = { ...orders[i], ...patch };
  await writeLocal(orders);
  return orders[i];
}

const isWooId = (id: string) => wooConfigured && /^\d+$/.test(id);
const meta = (pairs: Record<string, string | number | undefined>) => Object.entries(pairs).filter(([, v]) => v !== undefined).map(([key, value]) => ({ key, value: String(value) }));

/** A private order note for the shop staff. History only, so it is best effort: a failed note never undoes a settlement. */
export async function noteOrder(id: string, text: string) {
  if (!isWooId(id)) return;
  try {
    await addWooOrderNote(id, text);
  } catch (err) {
    console.error("[orders] could not write order note", id, (err as Error).message);
  }
}

/** Card orders that may still be settled by a payment: waiting, retried after a failure, held for review or cancelled too early. */
const SETTLEABLE = new Set(["pending", "failed", "on-hold", "cancelled"]);
const settleable = (o: OrderSummary | undefined) => !o || (o.payment === "card" && SETTLEABLE.has(o.status));

export interface PaymentRecord {
  paymentId?: string;
  paidPrice?: string;
  installment?: number;
}

const paymentMeta = (rec: PaymentRecord) => meta({ _iyzico_payment_id: rec.paymentId, _iyzico_paid_price: rec.paidPrice, _iyzico_installment: rec.installment });
const paymentNote = (rec: PaymentRecord) => `iyzico paymentId ${rec.paymentId ?? "-"}, tahsil edilen ${rec.paidPrice ?? "-"} TRY${rec.installment && rec.installment > 1 ? `, ${rec.installment} taksit` : ""}`;

/**
 * Called once iyzico confirmed the payment and it was checked against the order. Throws when the store can't be reached
 * so the caller can retry: a charged customer must never be told "payment failed" because of our own hiccup.
 * On the live site with test keys (IYZICO_ALLOW_SANDBOX_ON_LIVE) the order is held, never released.
 */
export async function markOrderPaid(id: string, paymentRef: string, rec: PaymentRecord = {}) {
  // Only an unsettled card order can be settled: a callback must never touch cash-on-delivery or finished orders.
  const current = await loadOrderStrict(id);
  if (current && !settleable(current)) return current;
  const sandbox = env.iyzicoSandboxOnLive;
  if (isWooId(id)) {
    if (!current) throw new Error(`order ${id} not found`);
    const patch = sandbox
      ? { status: "on-hold", transaction_id: paymentRef, meta_data: [...paymentMeta(rec), ...meta({ _iyzico_sandbox: 1, _iyzico_review: "" })] }
      : { status: "processing", set_paid: true, transaction_id: paymentRef, meta_data: [...paymentMeta(rec), ...meta({ _iyzico_review: "" })] };
    const updated = fromWoo(await updateWooOrder(id, patch));
    await noteOrder(id, sandbox ? `SANDBOX ÖDEME - gönderme. Gerçek tahsilat yok. ${paymentNote(rec)}` : `Kart ödemesi alındı. ${paymentNote(rec)}`);
    return updated;
  }
  return updateLocal(id, { status: sandbox ? "on-hold" : "processing", paymentRef });
}

/**
 * Payment received but the order must not be released yet: iyzico's fraud check is still open ("fraud"), the amount does not
 * add up ("mismatch"), or the store could not be updated ("store"). The customer is told it is being reviewed, never "failed".
 */
export async function markOrderOnHold(id: string, review: "fraud" | "mismatch" | "store", note: string, rec: PaymentRecord = {}) {
  const current = await loadOrderStrict(id);
  if (current && !settleable(current)) return current;
  if (isWooId(id)) {
    const updated = fromWoo(await updateWooOrder(id, { status: "on-hold", meta_data: [...paymentMeta(rec), ...meta({ _iyzico_review: review })] }));
    await noteOrder(id, `${note} ${paymentNote(rec)}`);
    return updated;
  }
  return updateLocal(id, { status: "on-hold" });
}

/**
 * Best effort when even the store write failed: leave a flag and a note so staff see "paid at iyzico" on the order.
 * Never throws.
 */
export async function flagPaymentReceived(id: string, note: string, rec: PaymentRecord = {}) {
  if (!isWooId(id)) return;
  try {
    await updateWooOrder(id, { meta_data: [...paymentMeta(rec), ...meta({ _iyzico_review: "store" })] });
  } catch {
    /* the store is down; the note below will likely fail too, and the log line from the caller remains */
  }
  await noteOrder(id, `${note} ${paymentNote(rec)}`);
}

export async function markOrderFailed(id: string, reason: string, opts: { fromOnHold?: boolean } = {}) {
  // The 3-D Secure failure callback is unauthenticated: it may only fail an order that is still waiting for its card payment.
  const current = await getOrder(id);
  if (current && !(current.payment === "card" && (current.status === "pending" || (opts.fromOnHold && current.status === "on-hold")))) return current;
  if (isWooId(id)) {
    // Only the status: the customer's own note stays untouched; the reason goes to a private order note.
    const updated = await updateWooOrder(id, { status: "failed" });
    await noteOrder(id, `Kart ödemesi tamamlanmadı: ${reason.slice(0, 300)}`);
    return fromWoo(updated);
  }
  return updateLocal(id, { status: "failed", paymentRef: reason });
}

/** An order that never got a payment page (iyzico refused to start) or whose payment page was abandoned: release it. */
export async function markOrderCancelled(id: string, reason: string) {
  const current = await getOrder(id);
  if (current && !(current.payment === "card" && current.status === "pending")) return current;
  if (isWooId(id)) {
    const updated = await updateWooOrder(id, { status: "cancelled" });
    await noteOrder(id, `Sipariş iptal edildi: ${reason.slice(0, 300)}`);
    return fromWoo(updated);
  }
  return updateLocal(id, { status: "cancelled" });
}

/** Remember the checkout-form token on the order so a payment can be settled even if the customer never returns. */
export async function recordCheckoutToken(id: string, token: string) {
  if (!isWooId(id)) return;
  await updateWooOrder(id, { meta_data: meta({ _iyzico_token: token, _iyzico_init_at: Date.now() }) });
}

/** Unsettled card orders of this storefront that carry a token and are old enough to have been abandoned or paid unnoticed. */
export async function listReconcilable(opts: { minAgeMs: number; maxAgeMs: number; now?: number }): Promise<OrderView[]> {
  if (!wooConfigured) return [];
  const now = opts.now ?? Date.now();
  const rows = await listWooOrders(["pending", "on-hold"], { after: new Date(now - opts.maxAgeMs - 3_600_000).toISOString().slice(0, 19) });
  return rows
    .filter((o) => o.payment_method === "iyzico" && wooMeta(o, "_maxycell_channel") === "headless-storefront" && Boolean(wooMeta(o, "_iyzico_token")))
    .map(fromWoo)
    .filter((o) => {
      if (!o.initAt) return false;
      const age = now - o.initAt;
      if (age < opts.minAgeMs || age > opts.maxAgeMs) return false;
      // Held orders are looked at again only while iyzico's fraud review is open; mismatches and test payments wait for a human.
      return o.status === "pending" || (o.status === "on-hold" && o.review === "fraud" && !o.sandbox);
    });
}
