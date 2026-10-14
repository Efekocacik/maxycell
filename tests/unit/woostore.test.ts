import { describe, expect, it } from "vitest";
import { paymentGatewayFor, storeCardGateway, storePayUrl, withStoreCart } from "@/lib/woostore";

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
  const one = { product: { wooId: 77 } as never, quantity: 3 };
  it("puts a single product line into the store cart through the pay link", () => {
    const url = new URL(withStoreCart("https://shop.example/checkout-2/order-pay/9/?key=wc_order_x", [one]));
    expect(url.searchParams.get("key")).toBe("wc_order_x");
    expect(url.searchParams.get("add-to-cart")).toBe("77");
    expect(url.searchParams.get("quantity")).toBe("3");
  });
  it("leaves the link alone for several lines (needs the store snippet)", () => {
    const link = "https://shop.example/checkout-2/order-pay/9/?key=wc_order_x";
    expect(withStoreCart(link, [one, one])).toBe(link);
  });
});
