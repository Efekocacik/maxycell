import { describe, expect, it } from "vitest";
import { paymentGatewayFor, storeCardGateway, storePayUrl } from "@/lib/woostore";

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
