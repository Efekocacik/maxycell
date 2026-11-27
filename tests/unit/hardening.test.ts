import { describe, expect, it } from "vitest";
import { BodyError, clientIp, globalLimited, rateLimited, readForm, readJson } from "@/lib/security";
import { env } from "@/lib/env";
import { plain, plainMultiline, sheetSafe, sheetSafeRecord } from "@/lib/text";
import { MAX_LINES, mergeLines, safeOrderId, toGsm, validateCheckout } from "@/lib/validate";
import { allProducts } from "@/data/products";
import { validateDealer, DEALER_BUSINESS, DEALER_VOLUME } from "@/lib/dealer";
import { jsonLd } from "@/lib/jsonld";
import { checkEnv, weakSecret } from "@/lib/envRules";
import { isTrustedPayUrl } from "@/lib/woostore";

const req = (headers: Record<string, string>) => new Request("https://www.maxycell.com.tr/api/x", { headers });

describe("client address behind a proxy", () => {
  it("trusts the entry the proxy appended, not what the visitor sent first", () => {
    expect(clientIp(req({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" }))).toBe("203.0.113.9");
    expect(clientIp(req({ "x-forwarded-for": "203.0.113.9" }))).toBe("203.0.113.9");
  });
  it("spoofed prefixes cannot dodge a limit", () => {
    const key = (spoof: string) => clientIp(req({ "x-forwarded-for": `${spoof}, 198.51.100.200` }));
    const results = Array.from({ length: 8 }, (_, i) => rateLimited(`t:${key(`9.9.9.${i}`)}`, 5, 60_000));
    expect(results.filter(Boolean)).toHaveLength(3);
  });
  it("treats the proxy's own address as 'no information' and separates visitors by browser instead", () => {
    const a = clientIp(req({ "x-forwarded-for": "127.0.0.1", "user-agent": "Mozilla A" }));
    const b = clientIp(req({ "x-forwarded-for": "::ffff:127.0.0.1", "user-agent": "Mozilla B" }));
    expect(a.startsWith("ua:")).toBe(true);
    expect(a).not.toBe(b);
    expect(clientIp(req({ "user-agent": "Mozilla A" }))).toBe(a);
    // X-Real-IP is whatever the client wrote unless our own proxy sets it: ignored unless TRUST_X_REAL_IP=1.
    expect(clientIp(req({ "x-real-ip": "198.51.100.7" })).startsWith("ua:")).toBe(true);
    const mutable = env as { trustXRealIp: boolean };
    mutable.trustXRealIp = true;
    try {
      expect(clientIp(req({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    } finally {
      mutable.trustXRealIp = false;
    }
  });
  it("a crowd of new visitors cannot evict the shop-wide fuse", () => {
    expect(globalLimited("fuse-test", 2, 60_000)).toBe(false);
    expect(globalLimited("fuse-test", 2, 60_000)).toBe(false);
    for (let i = 0; i < 6000; i++) rateLimited(`visitor-${i}`, 5, 60_000);
    expect(globalLimited("fuse-test", 2, 60_000)).toBe(true);
  });
  it("keeps an active visitor's counter when idle ones are evicted", () => {
    for (let i = 0; i < 3; i++) rateLimited("busy", 3, 60_000);
    for (let i = 0; i < 6000; i++) {
      rateLimited(`idle-${i}`, 5, 60_000);
      if (i % 1000 === 0) rateLimited("busy", 3, 60_000);
    }
    expect(rateLimited("busy", 3, 60_000)).toBe(true);
  });
  it("a flood does not keep growing the bucket", () => {
    for (let i = 0; i < 500; i++) rateLimited("flood", 3, 60_000);
    expect(globalLimited("never-used", 1, 1000)).toBe(false);
  });
});

describe("visitor text", () => {
  it("drops invisible characters and angle brackets", () => {
    expect(plain("Ali​ <script>x</script>‮ Veli", 80)).toBe("Ali scriptx/script Veli");
    expect(plain("a\u0000b\nc", 10)).toBe("ab c");
  });
  it("keeps line breaks in notes but collapses runs", () => {
    expect(plainMultiline("satır 1\n\n\n\nsatır 2 <b>", 100)).toBe("satır 1\n\nsatır 2 b");
  });
  it("neutralises spreadsheet formulas", () => {
    expect(sheetSafe("=IMPORTXML(\"http://evil\")")).toBe("'=IMPORTXML(\"http://evil\")");
    expect(sheetSafe("+905321234567")).toBe("'+905321234567");
    expect(sheetSafe("Ayşe")).toBe("Ayşe");
    expect(sheetSafeRecord({ a: "@SUM(1)", b: 3 })).toEqual({ a: "'@SUM(1)", b: 3 });
  });
});

describe("checkout input", () => {
  const base = {
    customer: { firstName: "Ada", lastName: "Test", email: "a@b.co", phone: "0532 123 45 67" },
    address: { line1: "Test Mahallesi Test Sokak 1", district: "Adapazarı", city: "Sakarya" },
    payment: "cod",
    consent: true,
    lines: [{ sku: "MXC-CR2032-6", quantity: 1 }],
  };
  it("accepts a normal order", () => {
    expect(validateCheckout(base).ok).toBe(true);
  });
  it("requires a Turkish mobile number for card payments only", () => {
    const landline = { ...base.customer, phone: "0264 123 45 67" };
    expect(validateCheckout({ ...base, customer: landline }).ok).toBe(true); // cash on delivery: any phone will do
    const card = validateCheckout({ ...base, payment: "card", customer: landline });
    expect(card.ok).toBe(false);
    if (!card.ok) expect(card.errors.phone).toMatch(/cep telefonu/);
    expect(validateCheckout({ ...base, payment: "card" }).ok).toBe(true);
    expect(toGsm("+90 532 123 45 67")).toBe("+905321234567");
    expect(toGsm("0264 123 45 67")).toBeUndefined();
  });
  it("rejects e-mail addresses iyzico would refuse (over 100 characters) instead of cutting them", () => {
    const long = `${"a".repeat(95)}@example.com`;
    const r = validateCheckout({ ...base, customer: { ...base.customer, email: long } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.email).toMatch(/100/);
    expect(validateCheckout({ ...base, customer: { ...base.customer, email: `${"a".repeat(80)}@example.com` } }).ok).toBe(true);
  });
  it("requires a real province and a 5-digit postcode", () => {
    const bad = validateCheckout({ ...base, address: { ...base.address, city: "Atlantis", postcode: "12" } });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(Object.keys(bad.errors)).toEqual(expect.arrayContaining(["city", "postcode"]));
  });
  it("merges repeated products and never drops a line", () => {
    expect(mergeLines([{ sku: "A", quantity: 60 }, { sku: "A", quantity: 60 }])).toEqual([{ sku: "A", quantity: 99 }]);
    const many = Array.from({ length: 500 }, (_, i) => ({ sku: `S${i}`, quantity: 1 }));
    expect(mergeLines(many)).toHaveLength(500);
  });
  it("lets a basket of every product in every pack through: the line limit is above the whole catalogue", () => {
    expect(MAX_LINES).toBeGreaterThanOrEqual(allProducts.length);
    const everything = allProducts.map((p) => ({ sku: p.sku, quantity: 1 }));
    const r = validateCheckout({ ...base, lines: everything });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.payload.lines).toHaveLength(allProducts.length);
  });
  it("accepts a 31-line basket in full (packs made 30 a real basket size)", () => {
    const lines = allProducts.slice(0, 31).map((p) => ({ sku: p.sku, quantity: 2 }));
    const r = validateCheckout({ ...base, lines });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.payload.lines.map((l) => l.sku)).toEqual(lines.map((l) => l.sku));
  });
  it("refuses a basket over the line limit instead of trimming it", () => {
    const lines = Array.from({ length: MAX_LINES + 1 }, (_, i) => ({ sku: `S${i}`, quantity: 1 }));
    const r = validateCheckout({ ...base, lines });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.lines).toMatch(String(MAX_LINES));
  });
  it("only lets plain ids into redirects", () => {
    expect(safeOrderId("10238")).toBe("10238");
    expect(safeOrderId("MXC1001")).toBe("MXC1001");
    expect(safeOrderId("../../x")).toBe("");
    expect(safeOrderId("a b")).toBe("");
    expect(safeOrderId(null)).toBe("");
  });
  it("cleans dealer applications the same way", () => {
    const r = validateDealer({ name: "Ayşe <b>Yılmaz", company: "=HYPERLINK(1)", phone: "0532 123 45 67", email: "A@b.co", city: "Sakarya", business: DEALER_BUSINESS[0], volume: DEALER_VOLUME[0], note: "x​y", consent: true });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.record.name).toBe("Ayşe bYılmaz");
      expect(r.record.note).toBe("xy");
    }
  });
});

describe("script-safe JSON", () => {
  it("cannot close its own script tag", () => {
    const out = jsonLd({ name: "</script><script>alert(1)</script>", sep: " " });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain("<");
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script>");
  });
});

describe("payment redirect allow-list", () => {
  const shop = "https://shop.example";
  it("accepts the shop and the payment provider", () => {
    expect(isTrustedPayUrl("https://shop.example/checkout-2/order-pay/9/?key=k", shop)).toBe(true);
    expect(isTrustedPayUrl("https://sandbox-merchant.iyzipay.com/pay", shop)).toBe(true);
  });
  it("rejects look-alikes, other hosts and non-https", () => {
    for (const bad of ["https://shop.example.evil.com/x", "https://evil.com/?https://shop.example", "http://shop.example/x", "javascript:alert(1)", "https://notiyzipay.com/x", "//evil.com", ""]) {
      expect(isTrustedPayUrl(bad, shop)).toBe(false);
    }
  });
});

describe("secret strength", () => {
  it("flags guessable secrets and accepts random ones", () => {
    for (const weak of ["a".repeat(40), "abababababababababababababababababab", "my-secret-password-for-maxycell-site!!", "1234567890123456789012345678901234567890"]) expect(weakSecret(weak)).toBe(true);
    expect(weakSecret("9f3c1ab2e47d58606b7cf4d1a2e9830b5c46d7e18f0a2b3c4d5e6f708192a3b4")).toBe(false);
  });
  it("blocks live configs with weak or shared secrets", () => {
    const strong = "9f3c1ab2e47d58606b7cf4d1a2e9830b5c46d7e18f0a2b3c4d5e6f708192a3b4";
    const company = { COMPANY_LEGAL_NAME: "x", COMPANY_TAX_OFFICE: "x", COMPANY_TAX_NO: "x", COMPANY_MERSIS: "x", COMPANY_ADDRESS: "x", COMPANY_EMAIL: "info@example.com", COMPANY_PHONE: "x" };
    const keys = (e: Record<string, string>) => checkEnv({ NEXT_PUBLIC_SITE_URL: "https://www.maxycell.com.tr", WOO_URL: "https://shop.example", ...company, ...e }, { production: true }).filter((i) => i.level === "error").map((i) => i.key);
    expect(keys({ ORDER_COOKIE_SECRET: "a".repeat(40) })).toContain("ORDER_COOKIE_SECRET");
    expect(keys({ ORDER_COOKIE_SECRET: strong, HEALTH_TOKEN: strong })).toContain("HEALTH_TOKEN");
    expect(keys({ ORDER_COOKIE_SECRET: strong, HEALTH_TOKEN: "0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f6071" })).toEqual([]);
  });
});

describe("request bodies", () => {
  const streamed = (text: string, type = "application/json") =>
    new Request("http://localhost/api/x", {
      method: "POST",
      headers: { "content-type": type },
      body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(text)); c.close(); } }),
      duplex: "half",
    } as RequestInit);
  it("reads JSON within the cap", async () => {
    expect(await readJson(streamed('{"a":1}'), 100)).toEqual({ a: 1 });
  });
  it("refuses a body over the cap even without Content-Length (chunked)", async () => {
    await expect(readJson(streamed("x".repeat(5000)), 100)).rejects.toMatchObject({ status: 413 });
  });
  it("answers 400 for a body that isn't a JSON object", async () => {
    await expect(readJson(streamed("not json"), 100)).rejects.toBeInstanceOf(BodyError);
    await expect(readJson(streamed("null"), 100)).rejects.toMatchObject({ status: 400 });
  });
  it("reads a payment provider's form post", async () => {
    expect((await readForm(streamed("token=abc123&x=1", "application/x-www-form-urlencoded"), 1000)).get("token")).toBe("abc123");
  });
});
