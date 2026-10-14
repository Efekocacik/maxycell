import { expect, test } from "@playwright/test";

const order = (phone: string, email: string) => ({
  customer: { firstName: "Test", lastName: "Kullanıcı", email, phone },
  address: { line1: "Test Mahallesi Test Sokak No 1", district: "Adapazarı", city: "Sakarya" },
  payment: "cod",
  consent: true,
  lines: [{ sku: "MXC-CR2032-6", quantity: 1 }],
});

test.describe("hardening", () => {
  test("every page carries the isolation and framing headers", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["cross-origin-opener-policy"]).toBe("same-origin");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).toContain("object-src 'none'");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("a forged X-Forwarded-For prefix cannot dodge the rate limit", async ({ request }, testInfo) => {
    const real = `203.0.113.${100 + testInfo.workerIndex}`;
    const statuses: number[] = [];
    for (let i = 0; i < 8; i++) {
      const res = await request.post("/api/bayilik", { data: { name: "x" }, headers: { "x-forwarded-for": `10.20.${i}.${i + 1}, ${real}` } });
      statuses.push(res.status());
    }
    // 5 allowed per minute (they fail validation with 422), the rest are throttled although every forged prefix differs.
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(3);
  });

  test("one phone number cannot flood the shop with orders", async ({ request }) => {
    const phone = `05${Math.floor(100000000 + Math.random() * 899999999)}`;
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request.post("/api/orders", {
        data: order(phone, `spam${Date.now()}${i}@example.com`),
        headers: { "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 1}` },
      });
      statuses.push(res.status());
    }
    expect(statuses.slice(0, 4).every((s) => s === 201)).toBe(true);
    expect(statuses.slice(4)).toEqual([429, 429]);
  });

  test("an order needs a real province and clean text", async ({ request }) => {
    const bad = await request.post("/api/orders", {
      data: { ...order("05321234567", "x@example.com"), address: { line1: "Test Mahallesi Test Sokak No 1", district: "Merkez", city: "Atlantis" } },
      headers: { "x-forwarded-for": "198.51.100.250" },
    });
    expect(bad.status()).toBe(422);
    expect((await bad.json()).errors.city).toBeTruthy();
  });

  test("the quote endpoint ignores free-text junk instead of fanning it out", async ({ request }) => {
    const res = await request.post("/api/quote", {
      data: { lines: [{ sku: "MXC-CR2032-6", quantity: 2 }], payment: "<script>", city: "x".repeat(1500), district: "y".repeat(1500), postcode: "abc" },
      headers: { "x-forwarded-for": "198.51.100.251" },
    });
    expect(res.status()).toBe(200);
    expect((await res.json()).quote.subtotal).toBeGreaterThan(0);
  });
});
