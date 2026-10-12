import { expect, test } from "@playwright/test";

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

  test("catalog search finds equivalents", async ({ page }) => {
    await page.goto("/urunler");
    await page.getByLabel("Ürün ara").fill("LR44");
    // AG13 (= LR44) and 4LR44 both match the code
    await expect(page.getByRole("heading", { name: "AG13", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "4LR44", exact: true })).toBeVisible();
    await expect(page.getByText(/^2 ürün$/)).toBeVisible();
    await page.getByLabel("Ürün ara").fill("DL2032");
    await expect(page.getByText(/^1 ürün$/)).toBeVisible();
    await page.getByLabel("Ürün ara").fill("yok-böyle-bir-kod");
    await expect(page.getByText("Sonuç bulunamadı")).toBeVisible();
  });

  test("category page lists only its family", async ({ page }) => {
    await page.goto("/kategori/ozel-alkalin");
    await expect(page.getByRole("heading", { name: "Özel Boy Alkalin Piller" })).toBeVisible();
    await expect(page.getByText(/4 ürün/)).toBeVisible();
  });

  test("product page shows specs and schema", async ({ page }) => {
    await page.goto("/urunler/cr2032");
    await expect(page.getByRole("heading", { name: "CR2032", exact: true })).toBeVisible();
    await expect(page.getByText("DL2032")).toBeVisible();
    const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(JSON.parse(ld!)["@type"]).toBe("Product");
    await page.getByRole("button", { name: "Arka yüz", exact: true }).click();
    await expect(page.getByRole("button", { name: "Ön yüz", exact: true })).toBeVisible();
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
});
