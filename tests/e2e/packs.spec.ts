import { expect, test } from "@playwright/test";
import { products, productsInCategory } from "../../src/data/products";

// The test server runs without a store (bundled catalog): packs with a hand-set store id are on sale at the ladder
// prices (1 kart 90, 2 kart 140, 3 kart 190, 4 kart 240, 5 kart 290), packs without one are "Yakında" (on the live site
// those bind through the store's KD-MAXY SKU once the store answers; the unit tests cover that).
const freshPhone = () => `0555${Math.floor(Math.random() * 9e6 + 1e6)}`;
const freshEmail = () => `p${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`;

test.describe("multi-card packs", () => {
  test("a model page offers 1–5 cards; the choice is in the URL and goes into the cart", async ({ page }) => {
    await page.goto("/urunler/cr2032");
    const group = page.getByRole("radiogroup", { name: "Paket seçimi" });
    await expect(group.getByRole("radio")).toHaveCount(5);
    await expect(group.getByRole("radio", { name: /^1 kart/ })).toHaveAttribute("aria-checked", "true");

    await group.getByRole("radio", { name: /^3 kart/ }).click();
    await expect(page).toHaveURL(/\/urunler\/cr2032\?kart=3$/);
    await expect(group.getByRole("radio", { name: /^3 kart/ })).toHaveAttribute("aria-checked", "true");
    const box = page.locator("#buy-box");
    await expect(box).toContainText("190,00");
    await expect(box).toContainText("3 kart, 18 adet pil");
    await expect(page.getByRole("main")).toContainText("MXC-CR2032-18"); // stock code in the spec table follows the choice

    await box.getByRole("button", { name: "Sepete Ekle" }).click();
    const drawer = page.getByRole("dialog", { name: "Sepet" });
    await expect(drawer).toContainText("3 kart (18 adet)");
    await expect(drawer).toContainText("190,00");
  });

  test("the sticky buy bar sells the selected pack", async ({ page }) => {
    await page.goto("/urunler/cr2032?kart=5");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo({ top: document.getElementById("buy-box")!.getBoundingClientRect().bottom + window.scrollY + 300, behavior: "instant" }));
    const bar = page.locator("div.fixed.bottom-0").filter({ hasText: "CR2032" });
    await expect(bar).toContainText("5 kart (30 adet)");
    await expect(bar).toContainText("290,00");
    await bar.getByRole("button", { name: "Sepete Ekle" }).click();
    await page.goto("/sepet");
    await expect(page.getByRole("link", { name: "CR2032 · 5 kart (30 adet)" })).toBeVisible();
  });

  test("a shared link preselects its pack; Yakında packs cannot be chosen or preselected", async ({ page }) => {
    await page.goto("/urunler/cr2025?kart=4");
    const group = page.getByRole("radiogroup", { name: "Paket seçimi" });
    await expect(group.getByRole("radio", { name: /^4 kart/ })).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("#buy-box")).toContainText("240,00");

    // CR1220 is sold in 1–3 cards; 4 and 5 are not on the store yet.
    await page.goto("/urunler/cr1220?kart=5");
    const cr1220 = page.getByRole("radiogroup", { name: "Paket seçimi" });
    await expect(cr1220.getByRole("radio", { name: /^1 kart/ })).toHaveAttribute("aria-checked", "true");
    for (const n of [4, 5]) {
      const radio = cr1220.getByRole("radio", { name: new RegExp(`^${n} kart`) });
      await expect(radio).toBeDisabled();
      await expect(radio).toContainText("Yakında");
      await expect(radio).toHaveAttribute("aria-checked", "false");
    }
    await expect(page.locator("#buy-box").getByRole("button", { name: "Sepete Ekle" })).toBeEnabled();
  });

  test("the selector is a keyboard radio group that skips Yakında packs", async ({ page }) => {
    await page.goto("/urunler/cr1220");
    const group = page.getByRole("radiogroup", { name: "Paket seçimi" });
    // A key pressed before React hydrates the selector does nothing: repeat until the page answers (1 → 2 either way).
    await expect(async () => {
      await group.getByRole("radio", { name: /^1 kart/ }).focus();
      await page.keyboard.press("ArrowDown");
      await expect(group.getByRole("radio", { name: /^2 kart/ })).toHaveAttribute("aria-checked", "true", { timeout: 1000 });
    }).toPass();
    await expect(group.getByRole("radio", { name: /^2 kart/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(group.getByRole("radio", { name: /^3 kart/ })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("ArrowDown"); // 4 and 5 are "Yakında": back to the first
    await expect(group.getByRole("radio", { name: /^1 kart/ })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("End");
    await expect(group.getByRole("radio", { name: /^3 kart/ })).toBeFocused();
    await expect(page).toHaveURL(/\?kart=3$/);
    // Only the selected option is in the tab order.
    await expect(group.locator('[role="radio"][tabindex="0"]')).toHaveCount(1);
  });

  test("a model without packs on the store shows them all as Yakında; special sizes offer 5-piece cards; sets have no selector", async ({ page }) => {
    await page.goto("/urunler/cr2450");
    const group = page.getByRole("radiogroup", { name: "Paket seçimi" });
    await expect(group.getByRole("radio", { disabled: true })).toHaveCount(4);
    // 23A: 5 pieces a card, packs of 10 / 15 / 20 / 25 ("Yakında" here: no store behind the test server).
    await page.goto("/urunler/23a");
    await expect(page.getByRole("heading", { name: "23A", exact: true })).toBeVisible();
    const special = page.getByRole("radiogroup", { name: "Paket seçimi" });
    await expect(special.getByRole("radio")).toHaveCount(5);
    await expect(special.getByRole("radio", { name: /^1 kart/ })).toHaveAttribute("aria-checked", "true");
    await expect(special.getByRole("radio", { name: /^2 kart/ })).toContainText("10 adet");
    await expect(special.getByRole("radio", { name: /^5 kart/ })).toContainText("25 adet");
    await expect(special.getByRole("radio", { disabled: true })).toHaveCount(4);
    await expect(page.locator("#buy-box")).toContainText("kart başına 5 adet");
    await expect(page.locator("#buy-box")).toContainText("1 kart, 5 adet pil");
    await page.goto("/urunler/karisik-cr2032-cr2025-cr2016");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("radiogroup", { name: "Paket seçimi" })).toHaveCount(0);
  });

  test("cart, cart page and checkout name the pack", async ({ page }) => {
    await page.goto("/urunler/ag13?kart=2");
    await page.locator("#buy-box").getByRole("button", { name: "Sepete Ekle" }).click();
    await expect(page.getByRole("dialog", { name: "Sepet" })).toContainText("2 kart (24 adet)");
    await page.keyboard.press("Escape");
    await page.goto("/sepet");
    await expect(page.getByRole("link", { name: "AG13 · 2 kart (24 adet)" })).toHaveAttribute("href", "/urunler/ag13?kart=2");
    await page.goto("/odeme");
    await expect(page.getByText("AG13 · 2 kart (24 adet)")).toBeVisible();
  });

  test("the shop lists one card per model, with the 'from' price", async ({ page }) => {
    await page.goto("/urunler");
    const list = page.getByRole("list", { name: "Ürünler" });
    await expect(list.getByRole("listitem")).toHaveCount(products.length);
    await expect(list.getByRole("heading", { name: "CR2032", exact: true })).toHaveCount(1);
    const card = list.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "CR2032", exact: true }) });
    await expect(card).toContainText("5 seçenek");
    await expect(card).toContainText("'den");
    await page.goto("/kategori/alkalin-dugme");
    await expect(page.getByRole("list", { name: "Ürünler" }).getByRole("listitem")).toHaveCount(productsInCategory("alkalin-dugme").length);
  });

  test("the product page offers every pack on sale in its structured data", async ({ page }) => {
    await page.goto("/urunler/cr1220");
    const blocks = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((b) => JSON.parse(b));
    const product = blocks.find((b) => b["@type"] === "Product");
    expect(product.offers["@type"]).toBe("AggregateOffer");
    expect(product.offers.offerCount).toBe(3); // 1–3 cards; 4 and 5 are "Yakında" and carry no offer
    expect(product.offers.lowPrice).toBe("90.00");
    expect(product.offers.highPrice).toBe("190.00");
    expect(product.offers.offers.map((o: { sku: string }) => o.sku)).toEqual(["MXC-CR1220-6", "MXC-CR1220-12", "MXC-CR1220-18"]);
  });

  test("an order for a pack is priced on the server and named on the confirmation", async ({ request }, info) => {
    const res = await request.post("/api/orders", {
      headers: { "x-forwarded-for": `10.32.${info.project.name === "mobile" ? 2 : 1}.${Math.floor(Math.random() * 200 + 1)}` },
      data: {
        customer: { firstName: "Paket", lastName: "Alıcı", email: freshEmail(), phone: freshPhone() },
        address: { line1: "Deneme Mah. Pil Sok. No:5", district: "Çankaya", city: "Ankara" },
        payment: "cod",
        consent: true,
        // A price sent by the client is ignored: the catalog decides.
        lines: [{ sku: "MXC-CR2032-18", quantity: 2, price: 1 }],
      },
    });
    expect(res.status()).toBe(201);
    const { order } = await res.json();
    expect(order.lines).toEqual([{ sku: "MXC-CR2032-18", name: "Maxycell CR2032 3V Lityum Pil · 3 kart (18 adet)", quantity: 2, unitPrice: 190 }]);
    expect(order.total).toBeGreaterThanOrEqual(380);
    const html = await (await request.get(`/siparis/${order.id}`)).text();
    expect(html).toContain("3 kart (18 adet)");

    const soon = await request.post("/api/quote", { data: { lines: [{ sku: "MXC-CR2450-30", quantity: 1 }], payment: "cod" } });
    expect(soon.status()).toBe(409);
    expect((await soon.json()).unavailable).toEqual([{ sku: "MXC-CR2450-30", name: "CR2450 · 5 kart (30 adet)", reason: "not_sold" }]);
  });
});
