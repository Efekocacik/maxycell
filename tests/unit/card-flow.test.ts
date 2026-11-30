/**
 * End-to-end card payment through iyzico's hosted page, against stand-ins for iyzico and the WooCommerce REST API:
 * checkout → pending store order → iyzico payment page → iyzico callback → order marked paid → customer back on /siparis.
 * Real route handlers, real iyzipay SDK, real HTTP; only the two remote services are fakes.
 *
 * Also covers what happens when things go wrong after the customer has been charged (store down, fraud review, amount or
 * currency mismatch), the cron reconciliation, orphan orders, the sandbox-on-live guard and the pre-flight rules.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

type Json = Record<string, unknown>;
type Outcome = { status: string; paymentStatus?: string; paidPrice?: string; currency?: string; fraudStatus?: number; errorMessage?: string };

const iyzicoCalls: { path: string; body: Json }[] = [];
const inits = new Map<string, Json>(); // token → initialise request
const orders = new Map<number, Json>();
const notes = new Map<number, string[]>();
let nextOrderId = 501;
const SUCCESS: Outcome = { status: "success", paymentStatus: "SUCCESS" };
let paymentOutcome: Outcome = SUCCESS;
const tokenOutcome = new Map<string, Outcome>();
const flags = { iyzicoInit: "ok" as "ok" | "failure" | "error", iyzicoDown: false, failPuts: 0, failGets: false, priceSkew: 0 };

const readBody = (req: http.IncomingMessage) =>
  new Promise<Json>((resolve) => {
    let s = "";
    req.on("data", (c) => (s += c)).on("end", () => resolve(s ? JSON.parse(s) : {}));
  });
const send = (res: http.ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
const listen = (server: http.Server) => new Promise<number>((r) => server.listen(0, "127.0.0.1", () => r((server.address() as AddressInfo).port)));

/** Fake iyzico: checkout form initialise + retrieve. */
const iyzico = http.createServer(async (req, res) => {
  const body = await readBody(req);
  iyzicoCalls.push({ path: req.url!, body });
  if (req.url!.includes("/checkoutform/initialize/")) {
    if (flags.iyzicoInit === "error") return send(res, 500, { status: "failure", errorMessage: "internal" });
    if (flags.iyzicoInit === "failure") return send(res, 200, { status: "failure", errorCode: "11", errorMessage: "Kart sahibi adı geçersiz (iç ayrıntı)" });
    const token = `tok-${body.basketId}`;
    inits.set(token, body);
    return send(res, 200, { status: "success", token, paymentPageUrl: `https://sandbox-cpp.iyzipay.com?token=${token}&lang=tr` });
  }
  if (req.url!.includes("/checkoutform/auth/ecom/detail")) {
    if (flags.iyzicoDown) return send(res, 503, "unavailable");
    const token = String(body.token);
    const init = inits.get(token);
    if (!init) return send(res, 200, { status: "failure", errorMessage: "unknown token" });
    const o = tokenOutcome.get(token) ?? paymentOutcome;
    if (o.status === "failure") return send(res, 200, { status: "failure", errorMessage: o.errorMessage ?? "not found" });
    return send(res, 200, { ...o, paymentId: "pay-9", basketId: init.basketId, conversationId: init.conversationId, price: init.price, paidPrice: o.paidPrice ?? init.paidPrice, currency: o.currency ?? "TRY" });
  }
  send(res, 404, {});
});

/** Fake WooCommerce REST (wc/v3): the Maxycell product, orders, order notes. */
const woo = http.createServer(async (req, res) => {
  const url = new URL(req.url!, "http://x");
  if (!req.headers.authorization?.startsWith("Basic ")) return send(res, 401, { code: "woocommerce_rest_cannot_view" });
  if (url.pathname === "/wp-json/wc/v3/products") {
    return send(res, 200, [
      { id: 9567, name: "Maxycell CR2032 3V Lityum Düğme Pil – 6 Adet", slug: "cr2032", sku: "", price: "55", regular_price: "60", sale_price: "55", stock_status: "instock", images: [], categories: [] },
    ]);
  }
  const noteMatch = url.pathname.match(/^\/wp-json\/wc\/v3\/orders\/(\d+)\/notes$/);
  if (noteMatch && req.method === "POST") {
    const b = await readBody(req);
    notes.set(+noteMatch[1], [...(notes.get(+noteMatch[1]) ?? []), String(b.note)]);
    return send(res, 201, { id: 1, ...b });
  }
  const m = url.pathname.match(/^\/wp-json\/wc\/v3\/orders(?:\/(\d+))?$/);
  if (m && req.method === "POST") {
    const b = await readBody(req);
    const lines = b.line_items as { product_id?: number; quantity: number }[];
    const shipping = Number((b.shipping_lines as { total: string }[])[0].total);
    const total = lines.reduce((s, l) => s + 55 * l.quantity, 0) + shipping + flags.priceSkew;
    const now = new Date().toISOString();
    const o = {
      ...b,
      id: nextOrderId,
      number: String(nextOrderId),
      total: total.toFixed(2),
      shipping_total: shipping.toFixed(2),
      date_created: now,
      date_created_gmt: now.slice(0, 19),
      line_items: lines.map((l) => ({ ...l, sku: "", name: "CR2032", price: 55 })),
    };
    orders.set(nextOrderId++, o);
    return send(res, 201, o);
  }
  if (m && !m[1] && req.method === "GET") {
    const want = (url.searchParams.get("status") ?? "").split(",");
    return send(res, 200, [...orders.values()].filter((o) => want.includes(String(o.status))));
  }
  if (m?.[1] && req.method === "GET") {
    if (flags.failGets) return send(res, 500, { code: "internal_server_error" });
    return orders.has(+m[1]) ? send(res, 200, orders.get(+m[1])) : send(res, 404, { code: "woocommerce_rest_shop_order_invalid_id" });
  }
  if (m?.[1] && req.method === "PUT") {
    if (flags.failPuts > 0) {
      flags.failPuts--;
      return send(res, 500, { code: "internal_server_error" });
    }
    const patch = await readBody(req);
    const before = orders.get(+m[1]) as { meta_data?: { key: string; value: unknown }[] };
    // WooCommerce merges custom fields by key.
    const metaPatch = (patch.meta_data as { key: string; value: unknown }[] | undefined) ?? [];
    const meta = [...(before.meta_data ?? []).filter((x) => !metaPatch.some((p) => p.key === x.key)), ...metaPatch];
    const o = { ...before, ...patch, meta_data: meta };
    orders.set(+m[1], o);
    return send(res, 200, o);
  }
  send(res, 404, {});
});

let initRoute: { POST: (r: Request) => Promise<Response> };
let callbackRoute: { POST: (r: Request) => Promise<Response> };
let reconcileRoute: { POST: (r: Request) => Promise<Response>; GET: (r: Request) => Promise<Response> };
let threeDsRoute: { POST: (r: Request) => Promise<Response> };
let iyzicoLib: typeof import("@/lib/iyzico");
let settleLib: typeof import("@/lib/settle");
let ordersLib: typeof import("@/lib/orders");
const RECONCILE_TOKEN = "c1e5a7f0b92d4e6a8c3f1b5d7e9a0c24f6b8d1e3";
const wooEnv = { WOO_CONSUMER_KEY: "ck_test_0000000000000000000000000000000000000000", WOO_CONSUMER_SECRET: "cs_test_0000000000000000000000000000000000000000" };
let baseEnv: Record<string, string>;
/** Local files (the owner screen's order log among them) go to a throw-away folder, not the repo's .data. */
const dataDir = mkdtempSync(path.join(os.tmpdir(), "mxc-card-"));

beforeAll(async () => {
  const [iyzicoPort, wooPort] = await Promise.all([listen(iyzico), listen(woo)]);
  baseEnv = {
    WOO_URL: `http://127.0.0.1:${wooPort}`,
    ...wooEnv,
    IYZICO_API_KEY: "sandbox-test-key",
    IYZICO_SECRET_KEY: "sandbox-test-secret",
    IYZICO_BASE_URL: `http://127.0.0.1:${iyzicoPort}`,
    NEXT_PUBLIC_SITE_URL: "https://www.maxycell.com.tr",
    ORDER_COOKIE_SECRET: "9f3c1ab2e47d58606b7cf4d1a2e9830b5c46d7e18f0a2b3c4d5e6f708192a3b4",
    RECONCILE_TOKEN,
    DATA_DIR: dataDir,
  };
  Object.assign(process.env, baseEnv);
  initRoute = await import("@/app/api/payments/iyzico/init/route");
  callbackRoute = await import("@/app/api/payments/iyzico/callback/route");
  reconcileRoute = await import("@/app/api/payments/iyzico/reconcile/route");
  threeDsRoute = await import("@/app/api/payments/iyzico/3ds-callback/route");
  iyzicoLib = await import("@/lib/iyzico");
  settleLib = await import("@/lib/settle");
  ordersLib = await import("@/lib/orders");
  settleLib.settleTuning.retryDelaysMs = [0, 0]; // no waiting between store retries in tests
});
afterAll(() => {
  iyzico.close();
  woo.close();
  rmSync(dataDir, { recursive: true, force: true });
});
beforeEach(() => {
  paymentOutcome = SUCCESS;
  tokenOutcome.clear();
  Object.assign(flags, { iyzicoInit: "ok", iyzicoDown: false, failPuts: 0, failGets: false, priceSkew: 0 });
});

let seq = 0;
const uniqueIp = () => `10.${Math.floor(seq / 250) % 250}.${seq++ % 250}.${7 + (seq % 200)}`;
const email = () => `ada${Date.now()}${Math.random()}@example.com`;
const mobile = () => `0532${Math.floor(1e6 + Math.random() * 8e6)}`;

type Customer = { firstName: string; lastName: string; email: string; phone: string };
const checkoutWith = (over: { customer?: Partial<Customer>; lines?: { sku: string; quantity: number }[]; ip?: string | null; address?: Json } = {}) =>
  initRoute.POST(
    new Request("https://www.maxycell.com.tr/api/payments/iyzico/init", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://www.maxycell.com.tr",
        host: "www.maxycell.com.tr",
        ...(over.ip === null ? {} : { "x-forwarded-for": over.ip ?? uniqueIp() }),
      },
      body: JSON.stringify({
        consent: true,
        payment: "card",
        customer: { firstName: "Ada", lastName: "Test", email: email(), phone: mobile(), ...over.customer },
        address: { line1: "Test Mahallesi Test Sokak No 1", district: "Adapazarı", city: "Sakarya", ...over.address },
        lines: over.lines ?? [{ sku: "MXC-CR2032-6", quantity: 2 }],
      }),
    }),
  );
const checkout = (lines = [{ sku: "MXC-CR2032-6", quantity: 2 }], ip?: string) => checkoutWith({ lines, ip });
const tokenOf = (orderId: unknown) => `tok-${orderId}`;
const callback = (token: string) => {
  const form = new FormData();
  form.set("token", token);
  return callbackRoute.POST(new Request("https://www.maxycell.com.tr/api/payments/iyzico/callback", { method: "POST", body: form }));
};
const metaOf = (orderId: unknown, key: string) => ((orders.get(Number(orderId))!.meta_data as { key: string; value: unknown }[] | undefined) ?? []).find((m) => m.key === key)?.value;
const orderNotes = (orderId: unknown) => notes.get(Number(orderId)) ?? [];
/** A started checkout whose customer is about to come back from iyzico. */
async function started() {
  const res = await checkout();
  expect(res.status).toBe(200);
  const { orderId } = await res.json();
  return String(orderId);
}
const silenceErrors = () => vi.spyOn(console, "error").mockImplementation(() => undefined);
afterEach(() => vi.restoreAllMocks());

describe("card payment on iyzico's hosted page", () => {
  it("is the default card mode once keys are set (no card data on this site)", () => {
    expect(iyzicoLib.cardMode()).toBe("hosted");
    expect(iyzicoLib.toGsm("0532 123 45 67")).toBe("+905321234567");
    expect(iyzicoLib.toGsm("+90 532 123 45 67")).toBe("+905321234567");
    expect(iyzicoLib.toGsm("053272190980")).toBeUndefined(); // malformed: left out rather than sent broken
    expect(iyzicoLib.toGsm("0264 123 45 67")).toBeUndefined(); // a landline is not a mobile number
  });

  it("creates a pending store order and hands back iyzico's payment page", async () => {
    iyzicoCalls.length = 0;
    const res = await checkout();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.paymentPageUrl).toMatch(/^https:\/\/sandbox-cpp\.iyzipay\.com/);
    expect(data.token).toBeUndefined(); // the provider token is a server-side secret
    const order = orders.get(Number(data.orderId))!;
    expect(order.status).toBe("pending");
    expect(order.payment_method).toBe("iyzico");
    expect((order.line_items as { product_id: number }[])[0].product_id).toBe(9567);
    // receipt cookie for the confirmation page
    expect(res.headers.get("set-cookie")).toMatch(new RegExp(`mxc_order_${data.orderId}=`));

    const init = iyzicoCalls.find((c) => c.path.includes("initialize"))!.body;
    expect(init.basketId).toBe(String(data.orderId));
    expect(init.callbackUrl).toBe("https://www.maxycell.com.tr/api/payments/iyzico/callback");
    const items = init.basketItems as { price: string }[];
    const sum = items.reduce((s, i) => s + Number(i.price), 0);
    expect(Number(init.price)).toBeCloseTo(sum, 2); // iyzico rejects a basket that doesn't add up
    expect(Number(init.paidPrice)).toBeCloseTo(Number(order.total), 2); // 2 × 55 + shipping
    expect((init.buyer as { gsmNumber: string }).gsmNumber).toMatch(/^\+90\d{10}$/);
  });

  it("marks the order paid after iyzico confirms and sends the customer to the confirmation page", async () => {
    const orderId = await started();
    const res = await callback(tokenOf(orderId));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`https://www.maxycell.com.tr/siparis/${orderId}?odeme=basarili`);
    // the receipt cookie is (re)issued on success, so the confirmation page opens even if the first one was lost
    expect(res.headers.get("set-cookie")).toMatch(new RegExp(`mxc_order_${orderId}=`));
    const order = orders.get(Number(orderId))!;
    expect(order.status).toBe("processing");
    expect(order.set_paid).toBe(true);
    expect(order.transaction_id).toBe("pay-9");
    // refunds in the iyzico panel can be matched to the order
    expect(metaOf(orderId, "_iyzico_payment_id")).toBe("pay-9");
    expect(Number(metaOf(orderId, "_iyzico_paid_price"))).toBeCloseTo(Number(order.total), 2);
    expect(orderNotes(orderId).join("\n")).toMatch(/pay-9/);
  });

  it("settling twice (double callback) changes nothing the second time", async () => {
    const orderId = await started();
    await callback(tokenOf(orderId));
    const notesAfterFirst = orderNotes(orderId).length;
    const res = await callback(tokenOf(orderId));
    expect(res.headers.get("location")).toBe(`https://www.maxycell.com.tr/siparis/${orderId}?odeme=basarili`);
    expect(orderNotes(orderId)).toHaveLength(notesAfterFirst);
  });

  it("a declined payment fails the order, keeps the customer's note and returns the customer to checkout", async () => {
    const orderId = await started();
    orders.set(Number(orderId), { ...orders.get(Number(orderId)), customer_note: "Kapıya bırakmayın" });
    paymentOutcome = { status: "success", paymentStatus: "FAILURE", errorMessage: "Yetersiz bakiye" };
    const res = await callback(tokenOf(orderId));
    expect(res.headers.get("location")).toMatch(new RegExp(`/odeme\\?hata=odeme&siparis=${orderId}$`));
    const order = orders.get(Number(orderId))!;
    expect(order.status).toBe("failed");
    expect(order.customer_note).toBe("Kapıya bırakmayın"); // the reason goes to a private note instead
    expect(orderNotes(orderId).join("\n")).toMatch(/Yetersiz bakiye/);
  });

  it("works for a basket with several different products", async () => {
    iyzicoCalls.length = 0;
    // the fake shop only knows CR2032; a second line of the same product stands in for "several lines"
    const res = await checkout([{ sku: "MXC-CR2032-6", quantity: 1 }, { sku: "MXC-CR2032-6", quantity: 3 }]);
    expect(res.status).toBe(200);
    const { orderId } = await res.json();
    const order = orders.get(Number(orderId))!;
    expect((order.line_items as { quantity: number }[])[0].quantity).toBe(4);
    const init = iyzicoCalls.find((c) => c.path.includes("initialize"))!.body;
    expect(Number(init.paidPrice)).toBeCloseTo(Number(order.total), 2);
  });

  it("answers a callback that carries no usable form without crashing", async () => {
    const res = await callbackRoute.POST(new Request("https://www.maxycell.com.tr/api/payments/iyzico/callback", { method: "POST", headers: { "Content-Type": "multipart/form-data; boundary=x" }, body: "garbage" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toMatch(/\/odeme\?hata=token$/);
  });
});

describe("a charged customer is never told the payment failed", () => {
  it("retries the store update and settles when the store recovers", async () => {
    const orderId = await started();
    flags.failPuts = 2; // fails twice, third attempt works
    silenceErrors();
    const res = await callback(tokenOf(orderId));
    expect(res.headers.get("location")).toBe(`https://www.maxycell.com.tr/siparis/${orderId}?odeme=basarili`);
    expect(orders.get(Number(orderId))!.status).toBe("processing");
  });

  it("sends the customer to the 'processing, do not pay again' page when the store stays down, and flags the order", async () => {
    const orderId = await started();
    flags.failPuts = 3;
    const log = silenceErrors();
    const res = await callback(tokenOf(orderId));
    expect(res.headers.get("location")).toBe(`https://www.maxycell.com.tr/siparis/${orderId}?odeme=beklemede`);
    expect(res.headers.get("location")).not.toMatch(/hata=odeme/);
    expect(orders.get(Number(orderId))!.status).toBe("pending"); // still unsettled in the store
    expect(log.mock.calls.flat().join(" ")).toMatch(/PAID AT IYZICO BUT ORDER NOT UPDATED/);
    // the flag attempt (4th write) went through once the store answered again
    expect(metaOf(orderId, "_iyzico_review")).toBe("store");
    expect(orderNotes(orderId).join("\n")).toMatch(/tekrar ödeme/i);
    // ...and the reconcile run finishes it later
    tokenOutcome.set(tokenOf(orderId), SUCCESS);
    const s = await settleLib.settleFromToken(tokenOf(orderId));
    expect(s.kind).toBe("paid");
    expect(orders.get(Number(orderId))!.status).toBe("processing");
  });

  it("treats an unreadable order as 'unknown, pending review', not as a failure", async () => {
    const orderId = await started();
    flags.failGets = true;
    silenceErrors();
    const res = await callback(tokenOf(orderId));
    expect(res.headers.get("location")).toMatch(/\?odeme=beklemede$/);
    flags.failGets = false;
    expect(orders.get(Number(orderId))!.status).toBe("pending");
  });

  it("does not claim a failed card when iyzico itself cannot be asked", async () => {
    const orderId = await started();
    flags.iyzicoDown = true;
    silenceErrors();
    const res = await callback(tokenOf(orderId));
    expect(res.headers.get("location")).toBe("https://www.maxycell.com.tr/odeme?hata=dogrulanamadi");
    expect(orders.get(Number(orderId))!.status).toBe("pending"); // untouched: the cron decides once iyzico answers
  });

  it("an unknown or expired token is not a verdict on any order", async () => {
    silenceErrors();
    const res = await callback("tok-not-known-anywhere");
    // iyzico answered with an error, which says nothing about a charge: never "nothing was charged"
    expect(res.headers.get("location")).toMatch(/\/odeme\?hata=dogrulanamadi$/);
  });

  it("a replayed callback does not revive an order that was paid and then cancelled by staff", async () => {
    silenceErrors();
    const orderId = await started();
    paymentOutcome = SUCCESS;
    await callback(tokenOf(orderId));
    expect(orders.get(Number(orderId))!.status).toBe("processing");
    // staff refunds in the iyzico panel and cancels the order in WooCommerce
    orders.set(Number(orderId), { ...orders.get(Number(orderId))!, status: "cancelled" });
    const again = await callback(tokenOf(orderId));
    expect(again.headers.get("location")).toMatch(/\/odeme\?hata=odeme$/);
    expect(orders.get(Number(orderId))!.status).toBe("cancelled");
  });

  it("holds the order while iyzico's fraud review is open (fraudStatus 0), and releases it later", async () => {
    const orderId = await started();
    paymentOutcome = { ...SUCCESS, fraudStatus: 0 };
    const res = await callback(tokenOf(orderId));
    expect(res.headers.get("location")).toBe(`https://www.maxycell.com.tr/siparis/${orderId}?odeme=inceleniyor`);
    const held = orders.get(Number(orderId))!;
    expect(held.status).toBe("on-hold");
    expect(held.set_paid).not.toBe(true);
    expect(metaOf(orderId, "_iyzico_review")).toBe("fraud");
    const notesAfterHold = orderNotes(orderId).length;
    // asked again while the review is still open: no second note
    await callback(tokenOf(orderId));
    expect(orderNotes(orderId)).toHaveLength(notesAfterHold);
    // approved later (missing fraudStatus counts as approved)
    paymentOutcome = SUCCESS;
    const again = await callback(tokenOf(orderId));
    expect(again.headers.get("location")).toMatch(/\?odeme=basarili$/);
    expect(orders.get(Number(orderId))!.status).toBe("processing");
  });

  it("fails the order when iyzico's risk check refuses the payment (fraudStatus -1)", async () => {
    const orderId = await started();
    paymentOutcome = { ...SUCCESS, fraudStatus: -1 };
    const res = await callback(tokenOf(orderId));
    expect(res.headers.get("location")).toMatch(/\/odeme\?hata=odeme&siparis=/);
    expect(orders.get(Number(orderId))!.status).toBe("failed");
    expect(orders.get(Number(orderId))!.set_paid).not.toBe(true);
  });

  it("never settles an order for less than its total: held for review, not released", async () => {
    const orderId = await started();
    paymentOutcome = { ...SUCCESS, paidPrice: "1.00" };
    silenceErrors();
    const res = await callback(tokenOf(orderId));
    expect(res.headers.get("location")).toMatch(/\?odeme=inceleniyor$/);
    const order = orders.get(Number(orderId))!;
    expect(order.status).toBe("on-hold");
    expect(order.set_paid).not.toBe(true);
    expect(metaOf(orderId, "_iyzico_review")).toBe("mismatch");
    expect(orderNotes(orderId).join("\n")).toMatch(/tutar/i);
  });

  it("requires TRY: another or a missing currency holds the order", async () => {
    for (const currency of ["USD", ""]) {
      const orderId = await started();
      paymentOutcome = { ...SUCCESS, currency };
      silenceErrors();
      // an empty currency is sent as-is by the fake: the check must not take it for TRY
      const res = await callback(tokenOf(orderId));
      expect(res.headers.get("location")).toMatch(/\?odeme=inceleniyor$/);
      expect(orders.get(Number(orderId))!.status).toBe("on-hold");
    }
  });

  it("fails closed in paymentCoversOrder: unreadable order, missing amount, wrong currency, wrong basket", async () => {
    const orderId = await started();
    const total = String(orders.get(Number(orderId))!.total);
    const ok = { basketId: orderId, paidPrice: total, currency: "TRY" };
    expect(await ordersLib.paymentCoversOrder(orderId, ok)).toBe(true);
    expect(await ordersLib.paymentCoversOrder(orderId, { ...ok, paidPrice: undefined })).toBe(false);
    expect(await ordersLib.paymentCoversOrder(orderId, { ...ok, currency: undefined })).toBe(false);
    expect(await ordersLib.paymentCoversOrder(orderId, { ...ok, currency: "EUR" })).toBe(false);
    expect(await ordersLib.paymentCoversOrder(orderId, { ...ok, basketId: "999" })).toBe(false);
    expect(await ordersLib.paymentCoversOrder(orderId, { ...ok, paidPrice: "abc" })).toBe(false);
    expect(await ordersLib.paymentCoversOrder("987654", ok)).toBe(false); // unknown order
    flags.failGets = true;
    expect(await ordersLib.paymentCoversOrder(orderId, ok)).toBe(false); // store unreachable
  });

  it("does not let a payment for one order settle another (3D Secure return with a foreign id)", async () => {
    const mine = await started();
    const victim = await started();
    silenceErrors();
    const s = await settleLib.settlePayment({ success: true, basketId: mine, paymentId: "p1", paidPrice: String(orders.get(Number(mine))!.total), currency: "TRY" }, { fallbackRef: "p1", expectOrderId: victim });
    expect(s.kind).toBe("rejected");
    expect(orders.get(Number(victim))!.status).toBe("pending");
    expect(orders.get(Number(mine))!.status).toBe("pending");
  });

  it("a failure result with a foreign id cannot fail somebody else's pending order", async () => {
    const victim = await started();
    silenceErrors();
    const s = await settleLib.settlePayment({ success: false, errorMessage: "x" }, { fallbackRef: "p", expectOrderId: victim });
    expect(s.kind).toBe("failed");
    expect(orders.get(Number(victim))!.status).toBe("pending"); // no basketId from iyzico, nothing is written
  });

  it("the on-site 3D Secure return is closed unless the on-site form is active", async () => {
    const form = new FormData();
    form.set("status", "success");
    form.set("mdStatus", "1");
    form.set("paymentId", "p");
    form.set("conversationId", "501");
    const res = await threeDsRoute.POST(new Request("https://www.maxycell.com.tr/api/payments/iyzico/3ds-callback", { method: "POST", body: form }));
    expect(res.headers.get("location")).toBe("https://www.maxycell.com.tr/odeme");
  });
});

describe("starting a payment", () => {
  it("refuses to open a payment page when the store's total differs from the quoted one", async () => {
    flags.priceSkew = 5; // the store prices the basket higher (cache window, tax rounding)
    silenceErrors();
    iyzicoCalls.length = 0;
    const res = await checkout();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/Fiyatlar güncellendi/);
    expect(iyzicoCalls.some((c) => c.path.includes("initialize"))).toBe(false);
    const created = [...orders.entries()].at(-1)!;
    expect(created[1].status).toBe("failed");
  });

  it("cancels the order it just opened when iyzico refuses, and shows a generic message", async () => {
    flags.iyzicoInit = "failure";
    silenceErrors();
    const before = nextOrderId;
    const res = await checkout();
    expect(res.status).toBe(502);
    const { error } = await res.json();
    expect(error).toBe(iyzicoLib.PAYMENT_START_ERROR);
    expect(error).not.toMatch(/Kart sahibi|iç ayrıntı/); // the provider's own wording stays in the log
    expect(orders.get(before)!.status).toBe("cancelled");
    expect(orderNotes(before).join("\n")).toMatch(/iptal/i);
  });

  it("cancels the order when iyzico errors out completely", async () => {
    flags.iyzicoInit = "error";
    silenceErrors();
    const before = nextOrderId;
    const res = await checkout();
    expect(res.status).toBe(502);
    expect(orders.get(before)!.status).toBe("cancelled");
  });

  it("the owner screen's order log records the status the order was left in (failed / cancelled), not 'pending'", async () => {
    const { readOrderLog } = await import("@/lib/orderLog");
    const logged = async (id: number) => {
      let rec: { status: string } | undefined;
      await vi.waitFor(async () => {
        rec = (await readOrderLog(dataDir)).find((r) => r.id === String(id));
        expect(rec).toBeDefined();
      });
      return rec!.status;
    };
    silenceErrors();
    flags.priceSkew = 5;
    let id = nextOrderId;
    expect((await checkout()).status).toBe(409);
    expect(await logged(id)).toBe("failed");
    flags.priceSkew = 0;
    flags.iyzicoInit = "failure";
    id = nextOrderId;
    expect((await checkout()).status).toBe(502);
    expect(await logged(id)).toBe("cancelled");
    flags.iyzicoInit = "error";
    id = nextOrderId;
    expect((await checkout()).status).toBe(502);
    expect(await logged(id)).toBe("cancelled");
    flags.iyzicoInit = "ok";
    id = nextOrderId;
    expect((await checkout()).status).toBe(200);
    expect(await logged(id)).toBe("pending");
  });

  it("stores the token, the init time and the consent record on the order", async () => {
    const t0 = Date.now();
    const res = await checkoutWith({ ip: "203.0.113.77" });
    const { orderId } = await res.json();
    expect(metaOf(orderId, "_iyzico_token")).toBe(tokenOf(orderId));
    expect(Number(metaOf(orderId, "_iyzico_init_at"))).toBeGreaterThanOrEqual(t0);
    const { CONSENT_VERSION } = await import("@/lib/legalCopy");
    expect(metaOf(orderId, "_maxycell_consent_version")).toBe(CONSENT_VERSION);
    expect(new Date(String(metaOf(orderId, "_maxycell_consent_at"))).getTime()).toBeGreaterThanOrEqual(t0 - 1000);
    expect(metaOf(orderId, "_maxycell_consent_ip")).toBe("203.0.113.77");
  });

  it("sends a real buyer address, a stable pseudonymous buyer id and no invented values", async () => {
    iyzicoCalls.length = 0;
    const who = email();
    await checkoutWith({ customer: { email: who }, ip: "203.0.113.50" });
    await checkoutWith({ customer: { email: who }, ip: "203.0.113.51", lines: [{ sku: "MXC-CR2032-6", quantity: 3 }] });
    const [a, b] = iyzicoCalls.filter((c) => c.path.includes("initialize")).map((c) => c.body.buyer as { id: string; ip: string; zipCode: string });
    expect(a.ip).toBe("203.0.113.50");
    expect(a.id).toBe(b.id); // same buyer, same id
    expect(a.id).not.toContain("@");
    expect(a.zipCode).toBe("54000"); // same default as the store uses for Sakarya
  });

  it("leaves the buyer ip out instead of inventing one when none is usable", async () => {
    iyzicoCalls.length = 0;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await checkoutWith({ ip: null });
    const buyer = iyzicoCalls.find((c) => c.path.includes("initialize"))!.body.buyer as Json;
    expect(buyer.ip).toBeUndefined();
    expect(JSON.stringify(buyer)).not.toContain("85.34.78.112");
    expect(warn.mock.calls.flat().join(" ")).toMatch(/no usable buyer ip/);
    expect(iyzicoLib.validBuyerIp("2001:db8::1")).toBe("2001:db8::1");
    expect(iyzicoLib.validBuyerIp("999.1.1.1")).toBeUndefined();
    expect(iyzicoLib.validBuyerIp("ua:abcdef")).toBeUndefined();
    expect(iyzicoLib.validBuyerIp("1.2.3.4".padEnd(60, "0"))).toBeUndefined();
  });

  it("truncates a very long street line instead of breaking the payment", async () => {
    iyzicoCalls.length = 0;
    await checkoutWith({ address: { line1: "Çok uzun bir sokak adı ".repeat(13) } });
    const req = iyzicoCalls.find((c) => c.path.includes("initialize"))!.body as { buyer: { registrationAddress: string }; billingAddress: { address: string } };
    expect(req.buyer.registrationAddress.length).toBeLessThanOrEqual(250);
    expect(req.billingAddress.address.length).toBeLessThanOrEqual(250);
  });

  it("needs a Turkish mobile number and an e-mail iyzico accepts", async () => {
    let res = await checkoutWith({ customer: { phone: "0264 123 45 67" } });
    expect(res.status).toBe(422);
    expect((await res.json()).errors.phone).toMatch(/cep telefonu/);
    res = await checkoutWith({ customer: { email: `${"a".repeat(95)}@example.com` } });
    expect(res.status).toBe(422);
    expect((await res.json()).errors.email).toMatch(/100/);
  });

  it("opens one order for the same basket pressed twice, and a second one for a different basket", async () => {
    const customer = { email: email(), phone: mobile() };
    const before = nextOrderId;
    const first = await (await checkoutWith({ customer })).json();
    const second = await (await checkoutWith({ customer })).json();
    expect(second.orderId).toBe(first.orderId);
    expect(second.paymentPageUrl).toBe(first.paymentPageUrl);
    expect(nextOrderId).toBe(before + 1);
    const other = await (await checkoutWith({ customer, lines: [{ sku: "MXC-CR2032-6", quantity: 5 }] })).json();
    expect(other.orderId).not.toBe(first.orderId);
    // once the first one is no longer pending (declined), the same basket opens a fresh order
    paymentOutcome = { status: "success", paymentStatus: "FAILURE" };
    await callback(tokenOf(first.orderId));
    const retry = await (await checkoutWith({ customer })).json();
    expect(retry.orderId).not.toBe(first.orderId);
  });

  it("gives card attempts their own, looser limits", async () => {
    const guard = await import("@/lib/orderGuard");
    const who = { firstName: "A", lastName: "B", email: email(), phone: mobile() };
    const results = Array.from({ length: 14 }, () => guard.orderAbuse(who, "card")?.status ?? 0);
    expect(results.slice(0, 12).every((r) => r === 0)).toBe(true);
    expect(results[12]).toBe(429);
    // cash on delivery keeps its stricter counters, untouched by the card attempts above
    const cod = Array.from({ length: 5 }, () => guard.orderAbuse(who)?.status ?? 0);
    expect(cod.slice(0, 4).every((r) => r === 0)).toBe(true);
    expect(cod[4]).toBe(429);
  });
});

describe("reconciliation of customers who paid and never came back", () => {
  const agedAgo = (orderId: string, ms: number) => {
    const o = orders.get(Number(orderId)) as { meta_data: { key: string; value: unknown }[] };
    orders.set(Number(orderId), { ...o, meta_data: o.meta_data.map((m) => (m.key === "_iyzico_init_at" ? { ...m, value: String(Date.now() - ms) } : m)) });
  };
  const call = (token: string | undefined, method: "POST" | "GET" = "POST") =>
    reconcileRoute[method](new Request("https://www.maxycell.com.tr/api/payments/iyzico/reconcile", { method, headers: token ? { Authorization: `Bearer ${token}` } : {} }));

  it("is protected by a bearer token (and also accepts the dedicated header)", async () => {
    expect((await call(undefined)).status).toBe(401);
    expect((await call("wrong-token-wrong-token-wrong-token")).status).toBe(401);
    const viaHeader = await reconcileRoute.POST(new Request("https://www.maxycell.com.tr/api/payments/iyzico/reconcile", { method: "POST", headers: { "x-reconcile-token": RECONCILE_TOKEN } }));
    expect(viaHeader.status).toBe(200);
    expect((await call(RECONCILE_TOKEN, "GET")).status).toBe(200);
  });

  it("settles a payment whose customer never came back, fails a refused one, cancels an abandoned one, leaves the rest", async () => {
    // fresh orders only for this test: ignore everything older
    for (const [id, o] of orders) if (["pending", "on-hold"].includes(String(o.status))) orders.set(id, { ...o, status: "cancelled" });
    const paidUnnoticed = await started();
    const refused = await started();
    const abandoned = await started();
    const tooFresh = await started();
    const old = await started();
    const cod = await started();
    orders.set(Number(cod), { ...orders.get(Number(cod)), payment_method: "cod" });
    agedAgo(paidUnnoticed, 20 * 60_000);
    agedAgo(refused, 20 * 60_000);
    agedAgo(abandoned, 3 * 3_600_000);
    agedAgo(tooFresh, 60_000);
    agedAgo(old, 72 * 3_600_000);
    agedAgo(cod, 20 * 60_000);
    tokenOutcome.set(tokenOf(paidUnnoticed), SUCCESS);
    tokenOutcome.set(tokenOf(refused), { status: "success", paymentStatus: "FAILURE", errorMessage: "declined" });
    tokenOutcome.set(tokenOf(abandoned), { status: "failure" });
    tokenOutcome.set(tokenOf(tooFresh), SUCCESS);
    tokenOutcome.set(tokenOf(old), SUCCESS);
    tokenOutcome.set(tokenOf(cod), SUCCESS);

    const res = await call(RECONCILE_TOKEN);
    expect(res.status).toBe(200);
    const report = await res.json();
    expect(report).toMatchObject({ ok: true, active: true, checked: 3, paid: 1, failed: 1, cancelled: 1 });
    expect(orders.get(Number(paidUnnoticed))!.status).toBe("processing");
    expect(orders.get(Number(refused))!.status).toBe("failed");
    expect(orders.get(Number(abandoned))!.status).toBe("cancelled");
    expect(orders.get(Number(tooFresh))!.status).toBe("pending"); // not old enough: the customer may still be paying
    expect(orders.get(Number(old))!.status).toBe("pending"); // beyond 48 h: left to a human
    expect(orders.get(Number(cod))!.status).toBe("pending"); // not an iyzico order
    expect(JSON.stringify(report)).not.toMatch(/@|Ada/); // counts only
  });

  it("keeps a young abandoned-looking order for later and releases a fraud-held one once approved", async () => {
    for (const [id, o] of orders) if (["pending", "on-hold"].includes(String(o.status))) orders.set(id, { ...o, status: "cancelled" });
    const young = await started();
    const held = await started();
    agedAgo(young, 20 * 60_000);
    agedAgo(held, 20 * 60_000);
    tokenOutcome.set(tokenOf(young), { status: "failure" });
    tokenOutcome.set(tokenOf(held), { ...SUCCESS, fraudStatus: 0 });
    let report = await (await call(RECONCILE_TOKEN)).json();
    expect(report).toMatchObject({ checked: 2, held: 1, skipped: 1, cancelled: 0 });
    expect(orders.get(Number(young))!.status).toBe("pending");
    expect(orders.get(Number(held))!.status).toBe("on-hold");
    tokenOutcome.set(tokenOf(held), SUCCESS); // iyzico approved the payment
    report = await (await call(RECONCILE_TOKEN)).json();
    expect(report).toMatchObject({ paid: 1 });
    expect(orders.get(Number(held))!.status).toBe("processing");
  });
});

describe("test keys on the live site", () => {
  const liveEnv = (extra: Record<string, string | undefined> = {}) => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");
    for (const [k, v] of Object.entries({ ...baseEnv, ...extra })) {
      if (v === undefined) vi.stubEnv(k, "");
      else vi.stubEnv(k, v);
    }
  };
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("treats sandbox keys as not configured, so card payment stays off", async () => {
    liveEnv();
    const { env } = await import("@/lib/env");
    expect(env.liveDeployment).toBe(true);
    expect(env.iyzicoSandboxBlocked).toBe(true);
    const iz = await import("@/lib/iyzico");
    expect(iz.iyzicoConfigured).toBe(false);
    expect(iz.cardMode()).toBe("off");
    const route = await import("@/app/api/payments/iyzico/init/route");
    const res = await route.POST(new Request("https://www.maxycell.com.tr/api/payments/iyzico/init", { method: "POST", body: "{}" }));
    expect(res.status).toBe(503);
  });

  it("with the explicit opt-in, a paid order is only held (TEST), never released for shipping", async () => {
    liveEnv({ IYZICO_ALLOW_SANDBOX_ON_LIVE: "1" });
    const { env } = await import("@/lib/env");
    expect(env.iyzicoSandboxOnLive).toBe(true);
    const iz = await import("@/lib/iyzico");
    expect(iz.cardMode()).toBe("hosted");
    const init = await import("@/app/api/payments/iyzico/init/route");
    const cb = await import("@/app/api/payments/iyzico/callback/route");
    const settle = await import("@/lib/settle");
    settle.settleTuning.retryDelaysMs = [0, 0];
    const res = await init.POST(
      new Request("https://www.maxycell.com.tr/api/payments/iyzico/init", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://www.maxycell.com.tr", host: "www.maxycell.com.tr", "x-forwarded-for": uniqueIp() },
        body: JSON.stringify({
          consent: true,
          payment: "card",
          customer: { firstName: "Ada", lastName: "Test", email: email(), phone: mobile() },
          address: { line1: "Test Mahallesi Test Sokak No 1", district: "Adapazarı", city: "Sakarya" },
          lines: [{ sku: "MXC-CR2032-6", quantity: 1 }],
        }),
      }),
    );
    expect(res.status).toBe(200);
    const { orderId } = await res.json();
    const form = new FormData();
    form.set("token", tokenOf(orderId));
    const back = await cb.POST(new Request("https://www.maxycell.com.tr/api/payments/iyzico/callback", { method: "POST", body: form }));
    expect(back.headers.get("location")).toBe(`https://www.maxycell.com.tr/siparis/${orderId}?odeme=test`);
    const order = orders.get(Number(orderId))!;
    expect(order.status).toBe("on-hold");
    expect(order.set_paid).not.toBe(true);
    expect(metaOf(orderId, "_iyzico_sandbox")).toBe("1");
    expect(orderNotes(orderId).join("\n")).toMatch(/SANDBOX ÖDEME - gönderme/);
    // reconcile never touches such an order again
    const { listReconcilable } = await import("@/lib/orders");
    expect((await listReconcilable({ minAgeMs: 0, maxAgeMs: 48 * 3_600_000 })).some((o) => o.id === String(orderId))).toBe(false);
  });

  it("never offers the on-site card form on the live site, and the card route refuses", async () => {
    liveEnv({ IYZICO_ALLOW_SANDBOX_ON_LIVE: "1", IYZICO_CHECKOUT: "onsite" });
    const iz = await import("@/lib/iyzico");
    expect(iz.cardMode()).toBe("hosted");
    const card = await import("@/app/api/payments/iyzico/card/route");
    const res = await card.POST(new Request("https://www.maxycell.com.tr/api/payments/iyzico/card", { method: "POST", body: "{}" }));
    expect(res.status).toBe(503);
  });

  it("the reconcile endpoint does not exist without a token", async () => {
    liveEnv({ RECONCILE_TOKEN: undefined, HEALTH_TOKEN: undefined, IYZICO_ALLOW_SANDBOX_ON_LIVE: "1" });
    const route = await import("@/app/api/payments/iyzico/reconcile/route");
    const res = await route.POST(new Request("https://www.maxycell.com.tr/api/payments/iyzico/reconcile", { method: "POST", headers: { Authorization: "Bearer anything" } }));
    expect(res.status).toBe(404);
  });
});
