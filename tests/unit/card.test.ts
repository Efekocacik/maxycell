import { describe, expect, it } from "vitest";
import { detectBrand, expiryValid, formatCardNumber, luhnValid, maskPan, previewNumber, validateCard } from "@/lib/card";

describe("card helpers", () => {
  it("detects brands", () => {
    expect(detectBrand("4111 1111")).toBe("visa");
    expect(detectBrand("5528790000000008")).toBe("mastercard");
    expect(detectBrand("2223000048400011")).toBe("mastercard");
    expect(detectBrand("9792030394440796")).toBe("troy");
    expect(detectBrand("378282246310005")).toBe("amex");
    expect(detectBrand("1234")).toBe("unknown");
  });
  it("formats and previews as you type", () => {
    expect(formatCardNumber("12345")).toBe("1234 5");
    expect(previewNumber("")).toBe("#### #### #### ####");
    expect(previewNumber("123456")).toBe("1234 56## #### ####");
    expect(previewNumber("5528790000000008")).toBe("5528 7900 0000 0008");
    expect(previewNumber("37828224631")).toBe("3782 822463 1####");
  });
  it("validates with Luhn", () => {
    expect(luhnValid("5528790000000008")).toBe(true);
    expect(luhnValid("4111111111111111")).toBe(true);
    expect(luhnValid("4111111111111112")).toBe(false);
    expect(luhnValid("1234")).toBe(false);
  });
  it("validates expiry against today", () => {
    const y = new Date().getFullYear();
    expect(expiryValid("12", String(y + 1))).toBe(true);
    expect(expiryValid("01", String(y - 1))).toBe(false);
    expect(expiryValid("13", String(y + 1))).toBe(false);
  });
  it("collects field errors", () => {
    const y = String(new Date().getFullYear() + 2);
    expect(validateCard({ number: "5528790000000008", holder: "Ayşe Yılmaz", month: "06", year: y, cvv: "123" })).toEqual({});
    const e = validateCard({ number: "1111", holder: "A", month: "00", year: y, cvv: "12" });
    expect(Object.keys(e).sort()).toEqual(["cvv", "holder", "month", "number"]);
  });
  it("masks PANs for logs", () => {
    expect(maskPan("5528790000000008")).toBe("552879******0008");
    expect(maskPan("1234")).toBe("****");
  });
});
