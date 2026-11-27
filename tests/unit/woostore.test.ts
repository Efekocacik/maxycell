import { describe, expect, it } from "vitest";
import { afterEach, vi } from "vitest";
import { paymentGatewayFor, storeCardGateway, storePayUrl, withStoreSession } from "@/lib/woostore";

describe("store gateway selection", () => {
  it("uses whichever online gateway the store lists, whatever it is called", () => {
    expect(storeCardGateway(["iyzico", "cod", "bacs"])).toBe("iyzico");
    expect(storeCardGateway(["cod", "paytr", "bacs"])).toBe("paytr");
  });

  it("finds no card gateway when the store only offers offline methods", () => {
    expect(storeCardGateway(["cod", "bacs", "cheque"])).toBeUndefined();
  });

  it("routes each payment choice to the matching gateway", () => {
    const methods = ["iyzico", "cod", "bacs"];
    expect(paymentGatewayFor("card", methods)).toBe("iyzico");
    expect(paymentGatewayFor("bacs", methods)).toBe("bacs");
    expect(paymentGatewayFor("cod", methods)).toBe("cod");
    expect(paymentGatewayFor("cod_card", methods)).toBe("cod");
  });

  it("builds WooCommerce's pay-for-order link from order id and key", () => {
    expect(storePayUrl(42, "wc_order_a/b")).toMatch(/\/checkout\/order-pay\/42\/\?pay_for_order=true&key=wc_order_a%2Fb$/);
  });
});

describe("store pay link", () => {
  it("carries the prepared store cart as a session token, never an editable quantity", () => {
    const url = new URL(withStoreSession("https://shop.example/checkout-2/order-pay/9/?pay_for_order=true&key=wc_order_x&add-to-cart=77&quantity=3", "tok.en", "https://shop.example"));
    expect(url.searchParams.get("key")).toBe("wc_order_x");
    expect(url.searchParams.get("session")).toBe("tok.en");
    expect(url.searchParams.has("add-to-cart")).toBe(false);
    expect(url.searchParams.has("quantity")).toBe(false);
  });
  it("never hands the token to the payment provider's own page", () => {
    const iyzico = "https://sandbox-cpp.iyzipay.com/?token=abc&lang=tr";
    expect(withStoreSession(iyzico, "tok.en", "https://shop.example")).toBe(iyzico);
  });
});

/** A tiny in-memory Store API: one cart per Cart-Token, checkout turns a cart into an order. */
function fakeStore() {
  const carts = new Map<string, { id: number; quantity: number }[]>();
  const customers = new Map<string, unknown>();
  const calls: string[] = [];
  let next = 0;
  const cartBody = (items: { id: number; quantity: number }[]) => ({
    items: items.map((i) => ({ ...i, name: `p${i.id}` })),
    totals: { total_items: "18000", total_shipping: "12000", total_fees: "0", total_price: "30000", currency_minor_unit: 2 },
    needs_shipping: true,
    shipping_rates: [{ package_id: 0, shipping_rates: [{ rate_id: "flat:1", name: "DHL Kargo", price: "12000", selected: true }] }],
    payment_methods: ["iyzico", "bacs", "cod"],
    errors: [],
  });
  const fetchMock = vi.fn(async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const path = url.pathname.replace("/wp-json/wc/store/v1", "");
    const headers = new Headers(init.headers);
    let token = headers.get("cart-token") ?? "";
    if (!token) {
      token = `tok-${++next}`;
      carts.set(token, []);
    }
    const items = carts.get(token)!;
    calls.push(`${init.method ?? "GET"} ${path} ${token}`);
    let body: unknown = cartBody(items);
    if (path === "/cart/add-item") {
      const { id, quantity } = JSON.parse(String(init.body));
      items.push({ id, quantity });
      body = cartBody(items);
    } else if (path === "/cart/items" && init.method === "DELETE") {
      items.length = 0;
      body = [];
    } else if (path === "/cart/update-customer") {
      customers.set(token, JSON.parse(String(init.body)));
    } else if (path === "/checkout") {
      carts.set(token, []);
      body = { order_id: 501, order_key: "wc_order_k", status: "pending", payment_method: "iyzico", payment_result: { payment_status: "pending", payment_details: [], redirect_url: "" } };
    }
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json", "cart-token": token } });
  });
  return { carts, customers, calls, fetchMock };
}

describe("card order on the store (redirect mode)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  const payload = {
    customer: { firstName: "Ada", lastName: "Kaya", email: "ada@example.com", phone: "05551112233" },
    address: { line1: "Bir Sok. 1", district: "Çankaya", city: "Ankara", postcode: "", note: "" },
    payment: "card",
  } as never;
  const lines = [
    { product: { wooId: 8329, sku: "A", name: "A", price: 90 } as never, quantity: 2 },
    { product: { wooId: 8970, sku: "B", name: "B", price: 90 } as never, quantity: 1 },
  ];

  async function load(fetchMock: ReturnType<typeof fakeStore>["fetchMock"]) {
    vi.stubEnv("WOO_URL", "https://shop.example");
    vi.stubEnv("WOO_CHECKOUT_PATH", "checkout-2");
    vi.stubGlobal("fetch", fetchMock);
    vi.resetModules(); // env.ts reads WOO_URL at import time
    return import("@/lib/woostore");
  }

  it("takes several products by card and sends the buyer to a pay page that restores exactly the order's cart", async () => {
    const store = fakeStore();
    const { storeCheckout } = await load(store.fetchMock);
    const order = await storeCheckout(payload, lines);
    const url = new URL(order.redirectUrl!);
    expect(url.origin + url.pathname).toBe("https://shop.example/checkout-2/order-pay/501/");
    expect(url.searchParams.get("key")).toBe("wc_order_k");
    const token = url.searchParams.get("session")!;
    // The restored cart is a separate one (the checkout cart is emptied by the order) holding exactly the order's lines.
    const checkoutToken = store.calls.find((c) => c.startsWith("POST /checkout"))!.split(" ")[2];
    expect(token).not.toBe(checkoutToken);
    expect(store.carts.get(token)).toEqual([{ id: 8329, quantity: 2 }, { id: 8970, quantity: 1 }]);
    expect(url.searchParams.has("add-to-cart")).toBe(false);
    // The token is recorded by the store's analytics: the cart behind it holds no name, street, phone or e-mail.
    const behindToken = JSON.stringify(store.customers.get(token));
    expect(behindToken).toContain("TR06");
    for (const personal of ["Ada", "Kaya", "ada@example.com", "05551112233", "Bir Sok"]) expect(behindToken).not.toContain(personal);
    // The order itself still carries the full address.
    expect(JSON.stringify(store.customers.get(checkoutToken))).toContain("ada@example.com");
  });

  it("creates no order when the pay cart cannot be prepared", async () => {
    const store = fakeStore();
    const failing = vi.fn(async (input: string | URL, init: RequestInit = {}) => {
      if (String(input).includes("/cart/add-item")) return new Response(JSON.stringify({ message: "out of stock" }), { status: 400 });
      return store.fetchMock(input, init);
    });
    const { storeCheckout } = await load(failing as never);
    await expect(storeCheckout(payload, lines)).rejects.toThrow(/out of stock/);
    expect(store.calls.some((c) => c.startsWith("POST /checkout"))).toBe(false);
  });

  it("does not prepare a pay cart for cash on delivery", async () => {
    const store = fakeStore();
    const { storeCheckout } = await load(store.fetchMock);
    const order = await storeCheckout({ ...(payload as object), payment: "cod" } as never, lines);
    expect(order.redirectUrl).toBeUndefined();
    expect(store.carts.size).toBe(1);
  });
});
