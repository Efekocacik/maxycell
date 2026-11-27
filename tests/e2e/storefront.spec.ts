import { expect, test } from "@playwright/test";
import { products, productsInCategory } from "../../src/data/products";

/** One card per model or set (packs are options on the model page). */
const ALL = String(products.length);

test.describe("storefront", () => {
  test("home links to every product family", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Maxycell/);
    const nav = page.getByRole("navigation", { name: "Ana menü" }).or(page.getByRole("contentinfo"));
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Lityum Düğme Piller", exact: true })).toBeAttached();
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Alkalin Düğme Piller", exact: true })).toBeAttached();
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Özel Boy Alkalin Piller", exact: true })).toBeAttached();
    void nav;
  });

  test("shop filters: search by equivalent code, family, voltage, clear", async ({ page }) => {
    await page.goto("/urunler");
    const count = page.locator('[aria-live="polite"]').first();
    await expect(count).toContainText(ALL);
    await page.getByLabel("Ürün ara").fill("LR44");
    await expect(page.getByRole("heading", { name: "AG13", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "4LR44", exact: true })).toBeVisible();
    await expect(count).toContainText("2");
    await page.getByLabel("Ürün ara").fill("yok-böyle-bir-kod");
    await expect(page.getByText("Sonuç bulunamadı")).toBeVisible();
    await page.getByRole("button", { name: /Filtreleri temizle/ }).click();
    await expect(count).toContainText(ALL);

    await page.getByRole("button", { name: "Alkalin AG" }).click();
    await expect(page.getByRole("list", { name: "Ürünler" }).getByRole("listitem")).toHaveCount(productsInCategory("alkalin-dugme").length);
    await page.getByRole("button", { name: "12V" }).click();
    await expect(page.getByText("Sonuç bulunamadı")).toBeVisible();
    await page.getByRole("button", { name: /Filtreleri temizle/ }).click();
    await expect(page.getByRole("list", { name: "Ürünler" }).getByRole("listitem")).toHaveCount(products.length);
  });

  test("the filter bar stays pinned while the grid scrolls", async ({ page }) => {
    await page.goto("/urunler");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo({ top: 1400, behavior: "instant" }));
    await expect(page.getByLabel("Ürün ara")).toBeInViewport();
  });

  test("category page lists only its family", async ({ page }) => {
    await page.goto("/kategori/ozel-alkalin");
    await expect(page.getByRole("heading", { level: 1, name: "Özel Boy Alkalin Piller" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Ürünler" }).getByRole("listitem")).toHaveCount(productsInCategory("ozel-alkalin").length);
  });

  test("product page shows specs and schema", async ({ page }) => {
    await page.goto("/urunler/cr2032");
    await expect(page.getByRole("heading", { name: "CR2032", exact: true })).toBeVisible();
    await expect(page.getByText("DL2032")).toBeVisible();
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(blocks.map((b) => JSON.parse(b)["@type"])).toContain("Product");
    await page.getByRole("button", { name: "Arka yüz", exact: true }).click();
    await expect(page.getByRole("button", { name: "Ön yüz", exact: true })).toBeVisible();
  });

  test("product page: a sticky buy bar appears once the buy box scrolls away", async ({ page }) => {
    await page.goto("/urunler/cr2032");
    const bar = page.locator("div.fixed.bottom-0").filter({ hasText: "CR2032" });
    await expect(bar).toHaveCount(0);
    await page.waitForLoadState("networkidle"); // let images settle: an instant jump is clamped to the page height at that moment
    // Just past the buy box (its height depends on the pack selector and the screen).
    await page.evaluate(() => window.scrollTo({ top: document.getElementById("buy-box")!.getBoundingClientRect().bottom + window.scrollY + 300, behavior: "instant" }));
    await expect(bar.getByRole("button", { name: "Sepete Ekle" })).toBeVisible();
    await bar.getByRole("button", { name: "Sepete Ekle" }).click();
    await expect(page.getByRole("button", { name: /Sepet, 1 ürün/ })).toBeVisible();
  });

  test("sitemap and robots exist", async ({ request }) => {
    const sm = await request.get("/sitemap.xml");
    expect(sm.ok()).toBeTruthy();
    expect(await sm.text()).toContain("/urunler/cr2032");
    const rb = await request.get("/robots.txt");
    expect(await rb.text()).toContain("Disallow: /api/");
  });

  test("404 page", async ({ page }) => {
    const res = await page.goto("/urunler/yok");
    expect(res?.status()).toBe(404);
    await expect(page.getByText("Sayfa bulunamadı")).toBeVisible();
  });

  test("legal pages exist for the payment provider review", async ({ page }) => {
    for (const [path, title] of [
      ["/mesafeli-satis-sozlesmesi", "Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi"],
      ["/gizlilik-ve-kvkk", "Gizlilik ve KVKK Aydınlatma Metni"],
      ["/iade-ve-iptal", "İade ve İptal Koşulları"],
      ["/teslimat", "Teslimat Bilgileri"],
    ]) {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    }
  });

  test("health endpoint is closed to strangers and detailed for the token holder", async ({ request }) => {
    const token = process.env.E2E_HEALTH_TOKEN!;
    for (const headers of [{} as Record<string, string>, { Authorization: "Bearer wrong-token" }, { "X-Health-Token": "wrong-token" }]) {
      const res = await request.get("/api/health", { headers });
      expect(res.ok()).toBeTruthy();
      expect(await res.json()).toEqual({ ok: true });
    }
    // The token never works from the query string (URLs are logged).
    expect(await (await request.get(`/api/health?token=${token}`)).json()).toEqual({ ok: true });

    const res = await request.get("/api/health", { headers: { Authorization: `Bearer ${token}` } });
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(["local", "store-api", "woocommerce"]).toContain(body.orders);
    expect(JSON.stringify(body)).not.toContain(token);
    expect(JSON.stringify(body)).not.toMatch(/ck_|cs_|sandbox-|secretKey|api_key/i);
    expect(Array.isArray(body.warnings)).toBe(true);
    expect(res.headers()["cache-control"]).toContain("no-store");
  });

  test("security headers never mention the shop backend", async ({ request }) => {
    const res = await request.get("/");
    const csp = res.headers()["content-security-policy"];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toMatch(/connect-src 'self'( https:\/\/[^;\s]*vercel-insights\.com)*;/);
    expect(csp).not.toMatch(/woocommerce|wp-json|cdn|store/i);
    expect(res.headers()["x-powered-by"]).toBeUndefined();
  });

  test("orders require the contract consent", async ({ request }) => {
    const res = await request.post("/api/orders", {
      data: {
        customer: { firstName: "Test", lastName: "Müşteri", email: "t@example.com", phone: "05551112233" },
        address: { line1: "Deneme Mah. Pil Sok. No:5", district: "Çankaya", city: "Ankara" },
        payment: "cod",
        lines: [{ sku: "MXC-CR2032-6", quantity: 1 }],
      },
    });
    expect(res.status()).toBe(422);
    expect((await res.json()).errors.consent).toBeDefined();
  });
});
