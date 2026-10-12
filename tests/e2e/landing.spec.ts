import { expect, test } from "@playwright/test";

test.describe("luxe landing", () => {
  test("hero, showcase wheel, story, values, collection and membership render", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Maxycell/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("zarif");
    await expect(page.getByRole("link", { name: /Koleksiyonu Keşfet/ })).toBeVisible();

    const wheel = page.getByRole("listbox", { name: "Koleksiyon '26" });
    await expect(wheel).toBeVisible();
    await expect(wheel.getByRole("option")).toHaveCount(9);
    await expect(page.getByRole("heading", { name: /Koleksiyon/ })).toBeVisible();

    await expect(page.getByRole("heading", { name: /Küçük hücre/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /En çok tercih edilen/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Maxycell Privé/ })).toBeVisible();
  });

  test("wheel index buttons bring a product to the front and link to it", async ({ page }) => {
    await page.goto("/");
    const wheel = page.getByRole("listbox", { name: "Koleksiyon '26" });
    await wheel.scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "AG13 · 1.5V" }).click();
    await expect(wheel.getByRole("option", { name: "AG13 · 1.5V" })).toHaveAttribute("aria-selected", "true");
    await expect(wheel.getByRole("option", { name: "AG13 · 1.5V" })).toHaveAttribute("href", "/urunler/ag13");
  });

  test("collection cards add to cart", async ({ page }) => {
    await page.goto("/");
    const section = page.getByRole("region", { name: /Seçkin koleksiyon|En çok tercih edilen/ }).or(page.locator("section:has(#seckin)"));
    const add = section.getByRole("button", { name: "Sepete Ekle" }).first();
    await add.scrollIntoViewIfNeeded();
    await add.click();
    await expect(page.getByRole("button", { name: /Sepet, 1 ürün/ })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Sepet" })).toBeVisible({ timeout: 10_000 });
  });

  test("membership form accepts an invitation request", async ({ page }) => {
    await page.route("**/api/membership", (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 1}` } }));
    await page.goto("/#prive");
    await page.getByLabel("Ad Soyad").fill("Test Üye");
    await page.getByLabel("E-posta").fill("prive-test@example.com");
    await page.getByRole("button", { name: "Davet İste" }).click();
    await expect(page.getByText("Davetiniz alındı.")).toBeVisible();
  });
});

test.describe("security baseline", () => {
  test("security headers are present", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("cross-site order posts are refused", async ({ request }) => {
    const res = await request.post("/api/orders", { data: { payment: "cod", lines: [] }, headers: { origin: "https://evil.example" } });
    expect(res.status()).toBe(403);
  });

  test("honeypot submissions are dropped", async ({ request }) => {
    const res = await request.post("/api/orders", { data: { website: "spam", payment: "cod", lines: [] } });
    expect(res.status()).toBe(400);
    const m = await request.post("/api/membership", { data: { website: "spam", email: "x@y.z" } });
    expect(m.status()).toBe(200);
  });

  test("membership validates email and rate limits", async ({ request }, testInfo) => {
    // Distinct client IPs per project so the two Playwright projects don't share one quota.
    const ip = (n: number) => `203.0.113.${testInfo.project.name === "mobile" ? 100 + n : n}`;
    const bad = await request.post("/api/membership", { data: { email: "nope" }, headers: { "x-forwarded-for": ip(1) } });
    expect(bad.status()).toBe(422);
    let last = 0;
    for (let i = 0; i < 7; i++) {
      const r = await request.post("/api/membership", { data: { email: `rl${i}@example.com` }, headers: { "x-forwarded-for": ip(2) } });
      last = r.status();
    }
    expect(last).toBe(429);
  });
});
