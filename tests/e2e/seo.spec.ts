import { expect, test } from "@playwright/test";

const norm = (u: string) => u.replace(/\/$/, "");

test.describe("search visibility", () => {
  test("every page names its canonical address", async ({ page, baseURL }) => {
    for (const path of ["/", "/urunler", "/urunler/cr2032", "/kategori/lityum-dugme", "/sss", "/hakkimizda"]) {
      await page.goto(path);
      const href = await page.locator('link[rel="canonical"]').getAttribute("href");
      expect(norm(href ?? ""), path).toBe(norm(baseURL + path));
    }
  });

  test("home page describes the organisation and the website, with a share image", async ({ page, request }) => {
    await page.goto("/");
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const graph = blocks.map((b) => JSON.parse(b)).flatMap((b) => b["@graph"] ?? [b]);
    const types = graph.map((n: { "@type": string }) => n["@type"]);
    expect(types).toContain("Organization");
    expect(types).toContain("WebSite");
    const org = graph.find((n: { "@type": string }) => n["@type"] === "Organization");
    expect(org.name).toBe("Maxycell");
    expect(JSON.stringify(org)).not.toContain("["); // never publish placeholder contact details

    const og = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(og).toMatch(/\/og-image\.png$/);
    expect(await page.locator('meta[name="twitter:card"]').getAttribute("content")).toBe("summary_large_image");
    const img = await request.get("/og-image.png");
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toContain("image/png");
    expect((await img.body()).length).toBeGreaterThan(20_000);
  });

  test("product pages carry product and breadcrumb data", async ({ page }) => {
    await page.goto("/urunler/cr2032");
    const blocks = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((b) => JSON.parse(b));
    const product = blocks.find((b) => b["@type"] === "Product");
    const crumbs = blocks.find((b) => b["@type"] === "BreadcrumbList");
    expect(product.offers.priceCurrency).toBe("TRY");
    expect(product.offers.url).toContain("/urunler/cr2032");
    expect(crumbs.itemListElement.map((i: { name: string }) => i.name)).toEqual(["Ana sayfa", "Lityum CR", "CR2032"]);
  });

  test("robots keep private pages out and point at the sitemap; the sitemap lists every product", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    for (const rule of ["Disallow: /api/", "Disallow: /siparis/", "Disallow: /odeme", "Disallow: /sepet", "Sitemap:"]) expect(robots).toContain(rule);
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("<lastmod>");
    // Every model and set on sale (24 of 27): CR2016, CR1225 and the 27A + CR2430 set are "Yakında", so not in the sitemap.
    expect((sitemap.match(/\/urunler\/[a-z0-9-]+</g) ?? []).length).toBe(24);
    expect(sitemap).not.toContain("/urunler/cr2016<");
    expect(sitemap).not.toContain("/urunler/cr1225<");
    expect(sitemap).not.toContain("/urunler/karisik-27a-cr2430<");
    expect(sitemap).toContain("/urunler/karisik-cr2032-cr2025-cr2016<");
    // Packs are options of the model page, never URLs of their own.
    expect(sitemap).not.toContain("kart=");
    expect((sitemap.match(/\/urunler\/[^<]*</g) ?? []).length).toBe(24);
    expect(sitemap).not.toContain("/sepet");
    expect(sitemap).not.toContain("/odeme");
  });
});

test.describe("delivery promise", () => {
  test("the hero says next-day shipping with the truck", async ({ page }, testInfo) => {
    await page.goto("/");
    const el = page.getByTestId(testInfo.project.name === "mobile" ? "delivery-pill" : "delivery-card");
    await expect(el).toBeVisible();
    await expect(el).toContainText("Ertesi gün kargoda");
    expect(await el.locator("svg").count()).toBeGreaterThan(0);
  });

  test("cart, checkout and the footer repeat it", async ({ page }) => {
    await page.goto("/urunler/cr2032");
    await page.getByRole("button", { name: "Sepete Ekle" }).first().click();
    await expect(page.getByTestId("delivery-note").first()).toBeVisible(); // in the cart drawer
    await page.keyboard.press("Escape");
    await page.goto("/sepet");
    await expect(page.getByTestId("delivery-note")).toContainText("Ertesi gün kargoda");
    await page.goto("/odeme");
    await expect(page.getByTestId("delivery-note")).toContainText("Ertesi gün kargoda");
    // The footer states the conditional dispatch sentence (stock, weekday, 15:00), never an unconditional "ertesi gün".
    await expect(page.getByRole("contentinfo")).toContainText("Stoktaki siparişler, hafta içi 15:00'e kadar onaylanınca aynı gün, sonrasında ertesi iş günü kargoya verilir.");
  });
});
