import { expect, test } from "@playwright/test";

const fill = async (page: import("@playwright/test").Page) => {
  await page.getByLabel("Ad", { exact: true }).fill("Test");
  await page.getByLabel("Soyad").fill("Müşteri");
  await page.getByLabel("E-posta").fill("test@example.com");
  await page.getByLabel("Telefon").fill("05551112233");
  await page.getByLabel("Açık adres").fill("Deneme Mah. Pil Sok. No:5 D:3");
  await page.getByLabel("İlçe").fill("Çankaya");
  await page.getByLabel("İl", { exact: true }).selectOption("Ankara");
  await page.getByRole("checkbox", { name: /Mesafeli Satış Sözleşmesi/ }).check();
};

test.describe("cart and checkout", () => {
  test("add to cart, drawer, cart page, cash-on-delivery order", async ({ page }) => {
    await page.goto("/urunler/cr2032");
    await page.getByRole("main").getByLabel("Artır").click();
    await page.getByRole("button", { name: "Sepete Ekle" }).first().click();
    const drawer = page.getByRole("dialog", { name: "Sepet" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText("CR2032")).toBeVisible();
    await expect(page.getByRole("button", { name: /Sepet, 2 ürün/ })).toBeVisible();

    await drawer.getByRole("link", { name: "Ödemeye Geç" }).click();
    await expect(page).toHaveURL(/\/odeme/);
    await expect(page.getByRole("heading", { name: "Siparişi tamamla" })).toBeVisible();

    // Validation first
    await page.getByRole("button", { name: "Siparişi Onayla" }).click();
    await expect(page.getByText("Adınızı girin", { exact: true })).toBeVisible();

    await fill(page);
    await page.getByRole("radio", { name: /Kapıda Kredi Kartı/ }).click();
    await page.getByRole("button", { name: "Siparişi Onayla" }).click();

    await expect(page).toHaveURL(/\/siparis\//);
    await expect(page.getByRole("heading", { name: "Siparişiniz alındı" })).toBeVisible();
    await expect(page.getByText("Kapıda Kredi Kartı")).toBeVisible();
    await expect(page.getByText("Çankaya / Ankara")).toBeVisible();
    await expect(page.getByText(/2 × Maxycell CR2032/)).toBeVisible();
    // cart is cleared
    await page.goto("/sepet");
    await expect(page.getByRole("main").getByText("Sepetiniz boş")).toBeVisible();
  });

  test("persisted cart survives reload and quantity edits", async ({ page }) => {
    await page.goto("/urunler");
    await page.getByRole("button", { name: "Sepete Ekle" }).first().click();
    await page.keyboard.press("Escape");
    await page.reload();
    await expect(page.getByRole("button", { name: /Sepet, 1 ürün/ })).toBeVisible();
    await page.goto("/sepet");
    const main = page.getByRole("main");
    await main.getByLabel("Artır").click();
    await expect(page.getByRole("button", { name: /Sepet, 2 ürün/ })).toBeVisible();
    await main.getByLabel("Kaldır").click();
    await expect(main.getByText("Sepetiniz boş")).toBeVisible();
  });

  test("checkout redirects to cart when empty", async ({ page }) => {
    await page.goto("/odeme");
    await expect(page).toHaveURL(/\/sepet/);
  });
});

test.describe("cart drawer", () => {
  test("quantity, removal, escape and scroll lock behave", async ({ page }) => {
    await page.goto("/urunler/cr2032");
    await page.getByRole("button", { name: "Sepete Ekle" }).first().click();
    const drawer = page.getByRole("dialog", { name: "Sepet" });
    await expect(drawer).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");

    await drawer.getByRole("button", { name: "Artır" }).click();
    await expect(page.getByRole("button", { name: /Sepet, 2 ürün/ })).toBeVisible();
    await drawer.getByRole("button", { name: "Azalt" }).click();
    await expect(page.getByRole("button", { name: /Sepet, 1 ürün/ })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");

    await page.getByRole("button", { name: /^Sepet, 1 ürün/ }).click();
    await page.getByRole("dialog", { name: "Sepet" }).getByRole("button", { name: /kaldır/ }).click();
    await expect(page.getByText("Sepetiniz boş")).toBeVisible();
  });

  test("consent is required before an order is placed", async ({ page }) => {
    await page.goto("/urunler/ag6");
    await page.getByRole("button", { name: "Sepete Ekle" }).first().click();
    await page.keyboard.press("Escape");
    await page.goto("/odeme");
    await fill(page);
    await page.getByRole("checkbox", { name: /Mesafeli Satış Sözleşmesi/ }).uncheck();
    await page.getByRole("button", { name: "Siparişi Onayla" }).click();
    await expect(page.getByText("Devam etmek için sözleşmeyi onaylayın.")).toBeVisible();
    await expect(page).toHaveURL(/\/odeme/);
  });
});

test.describe("card payment (simulated)", () => {
  test("preview updates while typing and the simulated payment completes", async ({ page }) => {
    await page.goto("/urunler/ag6");
    await page.getByRole("button", { name: "Sepete Ekle" }).first().click();
    await page.keyboard.press("Escape");
    await page.goto("/odeme");
    await fill(page);
    const cardOption = page.getByRole("radio", { name: /Kredi \/ Banka Kartı/ });
    await expect(cardOption).toBeEnabled();
    await cardOption.click();

    const number = page.getByLabel("Card Number");
    await number.fill("552879");
    await expect(page.getByText("5528 79## #### ####")).toBeVisible();
    await number.fill("5528790000000008");
    await expect(page.getByText("5528 7900 0000 0008", { exact: true })).toBeVisible();
    await page.getByLabel("Card Holder").fill("Test Müşteri");
    await expect(page.getByText("TEST MÜŞTERİ")).toBeVisible();
    await page.getByLabel("Expiration Date").selectOption("06");
    await page.getByLabel("Yıl").selectOption(String(new Date().getFullYear() + 2));
    await expect(page.getByText(`06/${String(new Date().getFullYear() + 2).slice(-2)}`)).toBeVisible();
    await page.getByLabel("CVV").fill("123");

    await page.getByRole("button", { name: /TEST Öde/ }).click();
    await expect(page).toHaveURL(/\/siparis\//);
    await expect(page.getByRole("heading", { name: "Siparişiniz alındı" })).toBeVisible();
    await expect(page.getByText(/TEST ÖDEMESİ/)).toBeVisible();
  });

  test("invalid card numbers are rejected before submission", async ({ page }) => {
    await page.goto("/urunler/ag6");
    await page.getByRole("button", { name: "Sepete Ekle" }).first().click();
    await page.keyboard.press("Escape");
    await page.goto("/odeme");
    await fill(page);
    await page.getByRole("radio", { name: /Kredi \/ Banka Kartı/ }).click();
    await page.getByLabel("Card Number").fill("4111111111111112");
    await page.getByLabel("Card Holder").fill("Test Müşteri");
    await page.getByLabel("Expiration Date").selectOption("06");
    await page.getByLabel("Yıl").selectOption(String(new Date().getFullYear() + 2));
    await page.getByLabel("CVV").fill("123");
    await page.getByRole("button", { name: /TEST Öde/ }).click();
    await expect(page.getByText("Kart numarası geçersiz")).toBeVisible();
    await expect(page).toHaveURL(/\/odeme/);
  });
});

test.describe("API", () => {
  test("products endpoint", async ({ request }) => {
    const res = await request.get("/api/products");
    const body = await res.json();
    expect(body.count).toBe(18);
    expect(["local", "store-api", "woocommerce"]).toContain(body.source);
  });

  test("order validation", async ({ request }) => {
    const res = await request.post("/api/orders", { data: { payment: "cod", lines: [] } });
    expect(res.status()).toBe(422);
    const body = await res.json();
    expect(body.errors.email).toBeDefined();
    const bad = await request.post("/api/orders", { data: Buffer.from("{not json"), headers: { "Content-Type": "application/json" } });
    expect(bad.status()).toBe(400);
  });

  test("quote endpoint", async ({ request }) => {
    const res = await request.post("/api/quote", { data: { lines: [{ sku: "MXC-CR2032-6", quantity: 1 }], payment: "cod", city: "İstanbul" } });
    expect(res.ok()).toBeTruthy();
    const { quote } = await res.json();
    expect(quote.total).toBeGreaterThan(quote.subtotal);
  });

  test("iyzico init is closed without keys", async ({ request }) => {
    const res = await request.post("/api/payments/iyzico/init", { data: {} });
    expect(res.status()).toBe(503);
  });
});
