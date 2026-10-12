import { expect, test } from "@playwright/test";

test.describe("luxe landing", () => {
  test("hero, collection explorer, story, values and membership render", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Maxycell/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("zarif");
    await expect(page.getByRole("link", { name: /Koleksiyonu Keşfet/ })).toBeVisible();

    await expect(page.getByRole("heading", { name: /Pilinizi/ })).toBeVisible();
    await expect(page.getByRole("tablist", { name: "Model seçimi" }).getByRole("tab")).toHaveCount(18);
    await expect(page.getByRole("button", { name: /ayrıntıları aç/ })).toHaveCount(18);
    await expect(page.getByRole("list", { name: "Katalog" }).getByRole("listitem")).toHaveCount(18);

    await expect(page.getByRole("heading", { name: /Küçük hücre/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Maxycell Privé/ })).toBeVisible();
  });

  test("filters narrow the carousel and selector; picking a model marks its face", async ({ page }) => {
    await page.goto("/#koleksiyon");
    await page.getByRole("button", { name: "Alkalin AG" }).click();
    await expect(page.getByRole("tablist", { name: "Model seçimi" }).getByRole("tab")).toHaveCount(6);
    await expect(page.getByRole("button", { name: /ayrıntıları aç/ })).toHaveCount(6);
    await page.getByRole("tab", { name: "AG13" }).click();
    await expect(page.getByRole("tab", { name: "AG13" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("button", { name: "AG13 – ayrıntıları aç" })).toHaveAttribute("aria-current", "true");
    await expect(page.getByText(/LR44 · 357/)).toBeVisible();
    await page.getByRole("button", { name: "12V" }).click();
    await expect(page.getByText("Bu filtreyle eşleşen model yok.")).toBeVisible();
    await page.getByRole("button", { name: "Temizle" }).click();
    await expect(page.getByRole("tablist", { name: "Model seçimi" }).getByRole("tab")).toHaveCount(18);
  });

  test("carousel face opens the detail overlay", async ({ page }) => {
    await page.goto("/#koleksiyon");
    await page.getByRole("button", { name: "CR2032 – ayrıntıları aç" }).click({ force: true });
    const dialog = page.getByRole("dialog", { name: "CR2032" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Ürün sayfası" })).toHaveAttribute("href", "/urunler/cr2032");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("compact catalogue adds to cart", async ({ page }) => {
    await page.goto("/#koleksiyon");
    const list = page.getByRole("list", { name: "Katalog" });
    const add = list.getByRole("button", { name: "Sepete Ekle" }).first();
    await add.scrollIntoViewIfNeeded();
    await add.click();
    await expect(page.getByRole("button", { name: /Sepet, 1 ürün/ })).toBeVisible();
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
