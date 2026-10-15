/**
 * iyzico Checkout Form (hosted payment page) integration. Server-only.
 *
 *   IYZICO_API_KEY=sandbox-...
 *   IYZICO_SECRET_KEY=sandbox-...
 *   IYZICO_BASE_URL=https://sandbox-api.iyzipay.com   (prod: https://api.iyzipay.com)
 *
 * Flow: /api/payments/iyzico/init creates a pending order and asks iyzico for a
 * payment page URL → customer pays on iyzico → iyzico POSTs a token to
 * /api/payments/iyzico/callback → we retrieve the result, mark the order paid
 * and redirect to /siparis/[id].
 */
import "server-only";
import { createRequire } from "node:module";
import { env } from "./env";
import type { CheckoutPayload, OrderSummary, Product } from "./types";

const require = createRequire(import.meta.url);
// The SDK ships without types; keep the surface we use typed locally.
type IyzipayCtor = new (cfg: { apiKey: string; secretKey: string; uri: string }) => {
  checkoutFormInitialize: { create: (req: object, cb: (err: unknown, res: IyzicoInitResult) => void) => void };
  checkoutForm: { retrieve: (req: object, cb: (err: unknown, res: IyzicoRetrieveResult) => void) => void };
  threedsInitialize: { create: (req: object, cb: (err: unknown, res: ThreeDSInitResult) => void) => void };
  threedsPayment: { create: (req: object, cb: (err: unknown, res: ThreeDSPaymentResult) => void) => void };
};

export interface ThreeDSInitResult {
  status: "success" | "failure";
  errorMessage?: string;
  /** Base64 HTML that redirects the customer to the bank's 3D Secure page. */
  threeDSHtmlContent?: string;
  paymentId?: string;
}
export interface ThreeDSPaymentResult {
  status: "success" | "failure";
  errorMessage?: string;
  paymentId?: string;
  paidPrice?: string;
  basketId?: string;
}

/**
 * How "Kredi / Banka Kartı" is handled:
 *  - hosted: our iyzico keys → the customer pays on iyzico's own payment page and comes back to /siparis.
 *            Card data never reaches this site (default whenever keys are set).
 *  - onsite: keys + IYZICO_CHECKOUT=onsite → card form on the site, 3D Secure through iyzico (card data passes our server)
 *  - simulate: no keys but IYZICO_SIMULATE=1 outside the live site → card form, local validation, order marked paid
 *  - redirect: no keys, remote store offers a card gateway → hosted page of the store (decided by the checkout page)
 *  - off: nothing available
 */
export function cardMode(): "hosted" | "onsite" | "simulate" | "off" {
  if (iyzicoConfigured) return env.iyzicoOnsite ? "onsite" : "hosted";
  // Simulation only when explicitly switched on in a test environment; env.ts refuses it on the live deployment.
  if (env.simulateCards) return "simulate";
  return "off";
}

/** iyzico wants +90XXXXXXXXXX; the form accepts any common Turkish spelling. Anything else is left out (the field is optional). */
export function toGsm(phone: string): string | undefined {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("90") && d.length === 12) d = d.slice(2);
  if (d.startsWith("0") && d.length === 11) d = d.slice(1);
  return /^[2-5]\d{9}$/.test(d) ? `+90${d}` : undefined;
}

export interface IyzicoInitResult {
  status: "success" | "failure";
  errorMessage?: string;
  token?: string;
  paymentPageUrl?: string;
  checkoutFormContent?: string;
}
export interface IyzicoRetrieveResult {
  status: "success" | "failure";
  paymentStatus?: "SUCCESS" | "FAILURE" | "INIT_THREEDS" | "CALLBACK_THREEDS";
  paymentId?: string;
  basketId?: string;
  paidPrice?: string;
  errorMessage?: string;
  conversationId?: string;
}

const apiKey = env.iyzicoKey;
const secretKey = env.iyzicoSecret;
const uri = env.iyzicoBaseUrl;

export const iyzicoConfigured = Boolean(apiKey && secretKey);

function client() {
  if (!iyzicoConfigured) throw new Error("iyzico is not configured");
  const Iyzipay = require("iyzipay") as IyzipayCtor;
  return new Iyzipay({ apiKey: apiKey!, secretKey: secretKey!, uri });
}

const money = (n: number) => n.toFixed(2);

export function initializeCheckoutForm(opts: {
  order: OrderSummary;
  payload: CheckoutPayload;
  lines: { product: Product; quantity: number }[];
  shipping: number;
  callbackUrl: string;
  ip: string;
}): Promise<IyzicoInitResult> {
  const { order, payload, lines, shipping, callbackUrl, ip } = opts;
  const address = `${payload.address.line1}, ${payload.address.district}`;
  const basketItems: { id: string; name: string; category1: string; category2: string; itemType: string; price: string }[] = lines.map((l) => ({
    id: l.product.sku,
    name: l.product.name,
    category1: l.product.chemistry,
    category2: l.product.category,
    itemType: "PHYSICAL",
    price: money(l.product.price * l.quantity),
  }));
  if (shipping > 0) {
    basketItems.push({ id: "SHIPPING", name: "Kargo", category1: "Hizmet", category2: "kargo", itemType: "VIRTUAL", price: money(shipping) });
  }
  const total = basketItems.reduce((s, b) => s + Number(b.price), 0);

  const request = {
    locale: "tr",
    conversationId: order.id,
    price: money(total),
    paidPrice: money(total),
    currency: "TRY",
    basketId: order.id,
    paymentGroup: "PRODUCT",
    callbackUrl,
    enabledInstallments: [1, 2, 3, 6],
    buyer: {
      id: payload.customer.email,
      name: payload.customer.firstName,
      surname: payload.customer.lastName,
      ...(toGsm(payload.customer.phone) ? { gsmNumber: toGsm(payload.customer.phone) } : {}),
      email: payload.customer.email,
      identityNumber: "11111111111",
      registrationAddress: address,
      ip,
      city: payload.address.city,
      country: "Turkey",
      zipCode: payload.address.postcode || "00000",
    },
    shippingAddress: { contactName: `${payload.customer.firstName} ${payload.customer.lastName}`, city: payload.address.city, country: "Turkey", address, zipCode: payload.address.postcode || "00000" },
    billingAddress: { contactName: `${payload.customer.firstName} ${payload.customer.lastName}`, city: payload.address.city, country: "Turkey", address, zipCode: payload.address.postcode || "00000" },
    basketItems,
  };

  return new Promise((resolve, reject) => {
    client().checkoutFormInitialize.create(request, (err, res) => (err ? reject(err) : resolve(res)));
  });
}

export function initializeThreeDS(opts: {
  order: OrderSummary;
  payload: CheckoutPayload;
  lines: { product: Product; quantity: number }[];
  shipping: number;
  card: { number: string; holder: string; month: string; year: string; cvv: string };
  callbackUrl: string;
  ip: string;
}): Promise<ThreeDSInitResult> {
  const { order, payload, lines, shipping, card, callbackUrl, ip } = opts;
  const address = `${payload.address.line1}, ${payload.address.district}`;
  const basketItems: { id: string; name: string; category1: string; category2: string; itemType: string; price: string }[] = lines.map((l) => ({
    id: l.product.sku,
    name: l.product.name,
    category1: l.product.chemistry,
    category2: l.product.category,
    itemType: "PHYSICAL",
    price: money(l.product.price * l.quantity),
  }));
  if (shipping > 0) basketItems.push({ id: "SHIPPING", name: "Kargo", category1: "Hizmet", category2: "kargo", itemType: "VIRTUAL", price: money(shipping) });
  const total = basketItems.reduce((s, b) => s + Number(b.price), 0);
  const request = {
    locale: "tr",
    conversationId: order.id,
    price: money(total),
    paidPrice: money(total),
    currency: "TRY",
    installment: 1,
    basketId: order.id,
    paymentChannel: "WEB",
    paymentGroup: "PRODUCT",
    callbackUrl,
    paymentCard: {
      cardHolderName: card.holder,
      cardNumber: card.number,
      expireMonth: card.month,
      expireYear: card.year.length === 2 ? `20${card.year}` : card.year,
      cvc: card.cvv,
      registerCard: "0",
    },
    buyer: {
      id: payload.customer.email,
      name: payload.customer.firstName,
      surname: payload.customer.lastName,
      ...(toGsm(payload.customer.phone) ? { gsmNumber: toGsm(payload.customer.phone) } : {}),
      email: payload.customer.email,
      identityNumber: "11111111111",
      registrationAddress: address,
      ip,
      city: payload.address.city,
      country: "Turkey",
      zipCode: payload.address.postcode || "00000",
    },
    shippingAddress: { contactName: `${payload.customer.firstName} ${payload.customer.lastName}`, city: payload.address.city, country: "Turkey", address, zipCode: payload.address.postcode || "00000" },
    billingAddress: { contactName: `${payload.customer.firstName} ${payload.customer.lastName}`, city: payload.address.city, country: "Turkey", address, zipCode: payload.address.postcode || "00000" },
    basketItems,
  };
  return new Promise((resolve, reject) => {
    client().threedsInitialize.create(request, (err, res) => (err ? reject(err) : resolve(res)));
  });
}

export function completeThreeDS(opts: { paymentId: string; conversationData: string; conversationId: string }): Promise<ThreeDSPaymentResult> {
  return new Promise((resolve, reject) => {
    client().threedsPayment.create({ locale: "tr", ...opts }, (err, res) => (err ? reject(err) : resolve(res)));
  });
}

export function retrieveCheckoutForm(token: string): Promise<IyzicoRetrieveResult> {
  return new Promise((resolve, reject) => {
    client().checkoutForm.retrieve({ locale: "tr", token }, (err, res) => (err ? reject(err) : resolve(res)));
  });
}
