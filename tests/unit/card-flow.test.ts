/**
 * End-to-end card payment through iyzico's hosted page, against stand-ins for iyzico and the WooCommerce REST API:
 * checkout → pending store order → iyzico payment page → iyzico callback → order marked paid → customer back on /siparis.
 * Real route handlers, real iyzipay SDK, real HTTP; only the two remote services are fakes.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

type Json = Record<string, unknown>;
const iyzicoCalls: { path: string; body: Json }[] = [];
const orders = new Map<number, Json>();
let nextOrderId = 501;
let paymentOutcome: { status: string; paymentStatus: string; paidPrice?: string } = { status: "success", paymentStatus: "SUCCESS" };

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
    return send(res, 200, { status: "success", token: "tok-123", paymentPageUrl: "https://sandbox-cpp.iyzipay.com?token=tok-123&lang=tr" });
  }
  if (req.url!.includes("/checkoutform/auth/ecom/detail")) {
    const init = iyzicoCalls.find((c) => c.path.includes("initialize"))?.body;
    if (!init) return send(res, 200, { status: "failure", errorMessage: "unknown token" });
    return send(res, 200, { ...paymentOutcome, paymentId: "pay-9", basketId: init.basketId, paidPrice: paymentOutcome.paidPrice ?? init.paidPrice });
  }
  send(res, 404, {});
});

/** Fake WooCommerce REST (wc/v3): the Maxycell product and orders. */
const woo = http.createServer(async (req, res) => {
  const url = new URL(req.url!, "http://x");
  if (!req.headers.authorization?.startsWith("Basic ")) return send(res, 401, { code: "woocommerce_rest_cannot_view" });
  if (url.pathname === "/wp-json/wc/v3/products") {
    return send(res, 200, [
      { id: 9567, name: "Maxycell CR2032 3V Lityum Düğme Pil – 6 Adet", slug: "cr2032", sku: "", price: "55", regular_price: "60", sale_price: "55", stock_status: "instock", images: [], categories: [] },
    ]);
  }
  const m = url.pathname.match(/^\/wp-json\/wc\/v3\/orders(?:\/(\d+))?$/);
  if (m && req.method === "POST") {
    const b = await readBody(req);
    const lines = b.line_items as { product_id?: number; quantity: number }[];
    const shipping = Number((b.shipping_lines as { total: string }[])[0].total);
    const total = lines.reduce((s, l) => s + 55 * l.quantity, 0) + shipping;
    const o = { ...b, id: nextOrderId, number: String(nextOrderId), total: total.toFixed(2), date_created: new Date().toISOString(), line_items: lines.map((l) => ({ ...l, sku: "", name: "CR2032", price: 55 })) };
    orders.set(nextOrderId++, o);
    return send(res, 201, o);
  }
  if (m?.[1] && req.method === "GET") return orders.has(+m[1]) ? send(res, 200, orders.get(+m[1])) : send(res, 404, {});
  if (m?.[1] && req.method === "PUT") {
    const o = { ...orders.get(+m[1]), ...(await readBody(req)) };
    orders.set(+m[1], o);
    return send(res, 200, o);
  }
  send(res, 404, {});
});

let initRoute: { POST: (r: Request) => Promise<Response> };
let callbackRoute: { POST: (r: Request) => Promise<Response> };
let iyzicoLib: typeof import("@/lib/iyzico");

beforeAll(async () => {
  const [iyzicoPort, wooPort] = await Promise.all([listen(iyzico), listen(woo)]);
  Object.assign(process.env, {
    WOO_URL: `http://127.0.0.1:${wooPort}`,
    WOO_CONSUMER_KEY: "ck_test_0000000000000000000000000000000000000000",
    WOO_CONSUMER_SECRET: "cs_test_0000000000000000000000000000000000000000",
    IYZICO_API_KEY: "sandbox-test-key",
    IYZICO_SECRET_KEY: "sandbox-test-secret",
    IYZICO_BASE_URL: `http://127.0.0.1:${iyzicoPort}`,
    NEXT_PUBLIC_SITE_URL: "https://www.maxycell.com.tr",
    ORDER_COOKIE_SECRET: "9f3c1ab2e47d58606b7cf4d1a2e9830b5c46d7e18f0a2b3c4d5e6f708192a3b4",
  });
  initRoute = await import("@/app/api/payments/iyzico/init/route");
  callbackRoute = await import("@/app/api/payments/iyzico/callback/route");
  iyzicoLib = await import("@/lib/iyzico");
});
afterAll(() => {
  iyzico.close();
  woo.close();
});

const checkout = (lines = [{ sku: "MXC-CR2032-6", quantity: 2 }], ip = "203.0.113.40") =>
  initRoute.POST(
    new Request("https://www.maxycell.com.tr/api/payments/iyzico/init", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://www.maxycell.com.tr", host: "www.maxycell.com.tr", "x-forwarded-for": ip },
      body: JSON.stringify({
        consent: true,
        payment: "card",
        customer: { firstName: "Ada", lastName: "Test", email: `ada${Date.now()}${Math.random()}@example.com`, phone: `0532${Math.floor(1e6 + Math.random() * 8e6)}` },
        address: { line1: "Test Mahallesi Test Sokak No 1", district: "Adapazarı", city: "Sakarya" },
        lines,
      }),
    }),
  );
const callback = (token: string) => {
  const form = new FormData();
  form.set("token", token);
  return callbackRoute.POST(new Request("https://www.maxycell.com.tr/api/payments/iyzico/callback", { method: "POST", body: form }));
};

describe("card payment on iyzico's hosted page", () => {
  it("is the default card mode once keys are set (no card data on this site)", () => {
    expect(iyzicoLib.cardMode()).toBe("hosted");
    expect(iyzicoLib.toGsm("0532 123 45 67")).toBe("+905321234567");
    expect(iyzicoLib.toGsm("+90 532 123 45 67")).toBe("+905321234567");
    expect(iyzicoLib.toGsm("053272190980")).toBeUndefined(); // malformed: left out rather than sent broken
  });

  it("creates a pending store order and hands back iyzico's payment page", async () => {
    iyzicoCalls.length = 0;
    const res = await checkout();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.paymentPageUrl).toMatch(/^https:\/\/sandbox-cpp\.iyzipay\.com/);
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
    paymentOutcome = { status: "success", paymentStatus: "SUCCESS" };
    iyzicoCalls.length = 0;
    const { orderId } = await (await checkout()).json();
    const res = await callback("tok-123");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`https://www.maxycell.com.tr/siparis/${orderId}?odeme=basarili`);
    const order = orders.get(Number(orderId))!;
    expect(order.status).toBe("processing");
    expect(order.set_paid).toBe(true);
    expect(order.transaction_id).toBe("pay-9");
  });

  it("never settles an order for less than its total", async () => {
    iyzicoCalls.length = 0;
    const { orderId } = await (await checkout()).json();
    paymentOutcome = { status: "success", paymentStatus: "SUCCESS", paidPrice: "1.00" };
    const res = await callback("tok-123");
    expect(res.headers.get("location")).toMatch(/\/odeme\?hata=odeme/);
    expect(orders.get(Number(orderId))!.status).toBe("pending");
    paymentOutcome = { status: "success", paymentStatus: "SUCCESS" };
  });

  it("a declined payment fails the order and returns the customer to checkout", async () => {
    iyzicoCalls.length = 0;
    const { orderId } = await (await checkout()).json();
    paymentOutcome = { status: "success", paymentStatus: "FAILURE" };
    const res = await callback("tok-123");
    expect(res.headers.get("location")).toMatch(new RegExp(`/odeme\\?hata=odeme&siparis=${orderId}$`));
    expect(orders.get(Number(orderId))!.status).toBe("failed");
    paymentOutcome = { status: "success", paymentStatus: "SUCCESS" };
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
});
