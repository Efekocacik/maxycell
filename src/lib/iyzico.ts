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
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { isIP } from "node:net";
import { env } from "./env";
import { toGsm } from "./validate";
import { defaultPostcode } from "@/data/provinces";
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
  currency?: string;
  /** 1 = approved, 0 = under fraud review, -1 = refused. Missing is read as approved. */
  fraudStatus?: number | string;
  installment?: number;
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

export { toGsm };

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
  price?: string;
  currency?: string;
  /** 1 = approved, 0 = under fraud review, -1 = refused. Missing is read as approved. */
  fraudStatus?: number | string;
  installment?: number;
  errorMessage?: string;
  errorCode?: string;
  conversationId?: string;
  token?: string;
  /** HMAC from iyzico; not verified yet (the exact format has to be proven in the sandbox first). */
  signature?: string;
}

const apiKey = env.iyzicoKey;
const secretKey = env.iyzicoSecret;
const uri = env.iyzicoBaseUrl;

/** Keys present AND allowed for this deployment (sandbox keys on the live site count as not configured, see env.ts). */
export const iyzicoConfigured = Boolean(apiKey && secretKey);

function client() {
  if (!iyzicoConfigured) throw new Error("iyzico is not configured");
  const Iyzipay = require("iyzipay") as IyzipayCtor;
  return new Iyzipay({ apiKey: apiKey!, secretKey: secretKey!, uri });
}

const money = (n: number) => n.toFixed(2);

/** What customers see when iyzico refuses to start a payment. The provider's own wording stays in the server log. */
export const PAYMENT_START_ERROR = "Ödeme başlatılamadı. Bilgilerinizi kontrol edip tekrar deneyin ya da kapıda ödemeyi seçin.";

/** A usable buyer address for iyzico, or undefined: it must parse as IPv4/IPv6 and fit the field. Never invented. */
export const validBuyerIp = (ip: string | undefined) => (ip && ip.length < 50 && isIP(ip) ? ip : undefined);

type Lines = { product: Product; quantity: number }[];

function basketOf(lines: Lines, shipping: number) {
  const items: { id: string; name: string; category1: string; category2: string; itemType: string; price: string }[] = lines.map((l) => ({
    id: l.product.sku,
    name: l.product.name,
    category1: l.product.chemistry,
    category2: l.product.category,
    itemType: "PHYSICAL",
    price: money(l.product.price * l.quantity),
  }));
  if (shipping > 0) items.push({ id: "SHIPPING", name: "Kargo", category1: "Hizmet", category2: "kargo", itemType: "VIRTUAL", price: money(shipping) });
  return { items, total: items.reduce((s, b) => s + Number(b.price), 0) };
}

/** What iyzico will charge for these lines; the order's own total must agree before a payment page is requested. */
export const basketTotal = (lines: Lines, shipping: number) => basketOf(lines, shipping).total;

/** Same buyer, same id on every attempt (iyzico links repeat payments to it), without putting the e-mail address into the id. */
const buyerId = (email: string) => `BY${createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 20)}`;

/** The parts of an iyzico payment request that both flows share. */
function paymentRequest(opts: { order: OrderSummary; payload: CheckoutPayload; lines: Lines; shipping: number; callbackUrl: string; ip?: string }) {
  const { order, payload, lines, shipping, callbackUrl } = opts;
  const { customer, address: a } = payload;
  // iyzico limits the field lengths; a long street line must not make the whole payment fail.
  const address = `${a.line1}, ${a.district}`.slice(0, 250);
  const zipCode = a.postcode || defaultPostcode(a.city) || "00000";
  const contactName = `${customer.firstName} ${customer.lastName}`.slice(0, 100);
  const gsm = toGsm(customer.phone);
  const ip = validBuyerIp(opts.ip);
  const basket = basketOf(lines, shipping);
  return {
    locale: "tr",
    conversationId: order.id,
    price: money(basket.total),
    paidPrice: money(basket.total),
    currency: "TRY",
    basketId: order.id,
    paymentGroup: "PRODUCT",
    callbackUrl,
    buyer: {
      id: buyerId(customer.email),
      name: customer.firstName,
      surname: customer.lastName,
      ...(gsm ? { gsmNumber: gsm } : {}),
      email: customer.email,
      // iyzico requires an identity number; we never collect one. Whether a constant is acceptable is an open question for iyzico.
      identityNumber: "11111111111",
      registrationAddress: address,
      ...(ip ? { ip } : {}),
      city: a.city,
      country: "Turkey",
      zipCode,
    },
    shippingAddress: { contactName, city: a.city, country: "Turkey", address, zipCode },
    billingAddress: { contactName, city: a.city, country: "Turkey", address, zipCode },
    basketItems: basket.items,
  };
}

export function initializeCheckoutForm(opts: {
  order: OrderSummary;
  payload: CheckoutPayload;
  lines: Lines;
  shipping: number;
  callbackUrl: string;
  ip?: string;
}): Promise<IyzicoInitResult> {
  const request = { ...paymentRequest(opts), enabledInstallments: [1, 2, 3, 6] };
  return new Promise((resolve, reject) => {
    client().checkoutFormInitialize.create(request, (err, res) => (err ? reject(err) : resolve(res)));
  });
}

export function initializeThreeDS(opts: {
  order: OrderSummary;
  payload: CheckoutPayload;
  lines: Lines;
  shipping: number;
  card: { number: string; holder: string; month: string; year: string; cvv: string };
  callbackUrl: string;
  ip?: string;
}): Promise<ThreeDSInitResult> {
  const { card } = opts;
  const request = {
    ...paymentRequest(opts),
    installment: 1,
    paymentChannel: "WEB",
    paymentCard: {
      cardHolderName: card.holder,
      cardNumber: card.number,
      expireMonth: card.month,
      expireYear: card.year.length === 2 ? `20${card.year}` : card.year,
      cvc: card.cvv,
      registerCard: "0",
    },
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
