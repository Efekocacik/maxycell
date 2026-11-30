import { expect, test } from "@playwright/test";
import { allProducts, products } from "../../src/data/products";

// Orders per phone number / e-mail are limited per hour, so every test brings its own contact details.
const freshPhone = () => `0555${Math.floor(Math.random() * 9e6 + 1e6)}`;
const freshEmail = () => `t${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`;

const fill = async (page: import("@playwright/test").Page) => {
  await page.getByLabel("Ad", { exact: true }).fill("Test");
  await page.getByLabel("Soyad").fill("Müşteri");
  await page.getByLabel("E-posta").fill(freshEmail());
  await page.getByLabel("Telefon").fill(freshPhone());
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
    await page.getByRole("button", { name: "Ödeme Yükümlülüğü ile Siparişi Onayla" }).click();
    await expect(page.getByText("Adınızı girin", { exact: true })).toBeVisible();

    await fill(page);
    await page.getByRole("radio", { name: /Kapıda Kredi Kartı/ }).click();
    await page.getByRole("button", { name: "Ödeme Yükümlülüğü ile Siparişi Onayla" }).click();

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
    await page.getByRole("button", { name: "Ödeme Yükümlülüğü ile Siparişi Onayla" }).click();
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

    await page.getByRole("button", { name: /^TEST · Ödeme Yükümlülüğü ile Siparişi Ver/ }).click();
    await expect(page).toHaveURL(/\/siparis\//);
    // A simulated card payment is a test order: the confirmation page says so instead of "alındı" for a real order.
    await expect(page.getByRole("heading", { name: "Test ödemesi alındı" })).toBeVisible();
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
    await page.getByRole("button", { name: /^TEST · Ödeme Yükümlülüğü ile Siparişi Ver/ }).click();
    await expect(page.getByText("Kart numarası geçersiz")).toBeVisible();
    await expect(page).toHaveURL(/\/odeme/);
  });
});

test.describe("API", () => {
  test("products endpoint exposes the shop window and nothing behind it", async ({ request }) => {
    const res = await request.get("/api/products");
    const body = await res.json();
    // Every SKU a cart can hold (single cards, sets and the 2–5 card packs of every model), one page per model
    // or set. The exact figures (127 SKUs on 27 pages) are pinned by the unit tests on the same data.
    expect(body.count).toBe(allProducts.length);
    expect(body.models).toBe(products.length);
    expect(body.source).toBeUndefined();
    expect(Object.keys(body.products[0]).sort()).toEqual(["cards", "comingSoon", "inStock", "maxQuantity", "name", "price", "sku", "slug"]);
    expect(body.products.find((p: { sku: string }) => p.sku === "MXC-CR2032-18")).toMatchObject({ slug: "cr2032", cards: 3, price: 190, comingSoon: false });
    expect(body.products.find((p: { sku: string }) => p.sku === "MXC-CR2450-12")).toMatchObject({ cards: 2, comingSoon: true, inStock: false });
    expect(body.products.find((p: { sku: string }) => p.sku === "MXC-23A-10")).toMatchObject({ slug: "23a", cards: 2, price: 175, comingSoon: true });
    // Not on the store: CR2016 and CR1225 in every pack and the 27A + CR2430 set. The CR2032 + CR2025 + CR2016 set is on sale.
    expect(body.products.find((p: { sku: string }) => p.sku === "MXC-CR1225-6")).toMatchObject({ cards: 1, comingSoon: true, inStock: false });
    expect(body.products.find((p: { sku: string }) => p.sku === "MXC-CR2016-6")).toMatchObject({ cards: 1, comingSoon: true, inStock: false });
    expect(body.products.find((p: { sku: string }) => p.sku === "MXC-SET-27A-CR2430")).toMatchObject({ cards: 1, comingSoon: true, inStock: false });
    expect(body.products.find((p: { sku: string }) => p.sku === "MXC-SET-CR2032-CR2025-CR2016-6")).toMatchObject({ cards: 1, comingSoon: false, inStock: true });
    expect(res.headers()["cache-control"]).toContain("s-maxage");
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

  test("lines that can't be bought are named in a 409, never dropped from the basket", async ({ request }) => {
    const lines = [{ sku: "MXC-CR2032-6", quantity: 1 }, { sku: "MXC-YOK-9", quantity: 2 }];
    const quote = await request.post("/api/quote", { data: { lines, payment: "cod", city: "İstanbul" } });
    expect(quote.status()).toBe(409);
    const qBody = await quote.json();
    expect(qBody.unavailable).toEqual([{ sku: "MXC-YOK-9", name: "MXC-YOK-9", reason: "not_sold" }]);
    expect(qBody.error).toContain("MXC-YOK-9");
    expect(qBody.error).not.toMatch(/Sepet boş/);

    const order = {
      customer: { firstName: "Eksik", lastName: "Ürün", email: freshEmail(), phone: freshPhone() },
      address: { line1: "Deneme Mah. Pil Sok. No:5", district: "Çankaya", city: "Ankara" },
      payment: "cod",
      consent: true,
      lines,
    };
    const placed = await request.post("/api/orders", { data: order, headers: { "x-forwarded-for": `10.30.${Math.floor(Math.random() * 200)}.1` } });
    expect(placed.status()).toBe(409);
    expect((await placed.json()).unavailable[0].sku).toBe("MXC-YOK-9");

    // An empty basket is still just empty.
    const empty = await request.post("/api/quote", { data: { lines: [], payment: "cod" } });
    expect(empty.status()).toBe(422);
  });

  test("iyzico init is closed without keys", async ({ request }) => {
    const res = await request.post("/api/payments/iyzico/init", { data: {} });
    expect(res.status()).toBe(503);
  });
});

test.describe("order confirmation privacy", () => {
  const mahremEmail = "mahrem@example.com";
  const makeOrder = (phone = freshPhone()) => ({
    customer: { firstName: "Mahrem", lastName: "Müşteri", email: `${Date.now()}${Math.floor(Math.random() * 1e6)}.${mahremEmail}`, phone },
    address: { line1: "Deneme Mah. Pil Sok. No:5", district: "Çankaya", city: "Ankara" },
    payment: "cod",
    consent: true,
    lines: [{ sku: "MXC-CR2032-6", quantity: 1 }],
  });
  // The rate limiter keys on the first x-forwarded-for entry; a private address per test keeps the shared bucket free.
  const place = (request: import("@playwright/test").APIRequestContext, ip: string, order = makeOrder()) =>
    request.post("/api/orders", { data: order, headers: { "x-forwarded-for": ip } });

  test("only the buyer's browser can open the confirmation page", async ({ request, playwright, baseURL }, info) => {
    const res = await place(request, `10.20.${info.project.name === "mobile" ? 2 : 1}.1`);
    expect(res.status()).toBe(201);
    const { order: placed } = await res.json();

    const own = await request.get(`/siparis/${placed.id}`);
    expect(own.status()).toBe(200);
    expect(await own.text()).toContain("Siparişiniz alındı");

    // Same id, no cookie (someone enumerating MXC1001, MXC1002…): indistinguishable from an unknown order.
    const stranger = await playwright.request.newContext({ baseURL });
    const denied = await stranger.get(`/siparis/${placed.id}`);
    expect(denied.status()).toBe(404);
    expect(await denied.text()).not.toContain("Mahrem");
    expect(await denied.text()).toContain("Bu sipariş burada açılamıyor");
    expect(await denied.text()).not.toContain("Deneme Mah");
    expect((await stranger.get("/siparis/MXC999999")).status()).toBe(404);
    await stranger.dispose();
  });

  test("forged, replayed and legacy unsigned cookies are rejected", async ({ request, playwright, baseURL }, info) => {
    const res = await place(request, `10.20.${info.project.name === "mobile" ? 2 : 1}.2`);
    const { order: placed } = await res.json();
    const cookie = res.headersArray().find((h) => h.name.toLowerCase() === "set-cookie" && h.value.startsWith(`mxc_order_${placed.id}=`))!.value.split(";")[0];
    const [name, value] = [cookie.slice(0, cookie.indexOf("=")), cookie.slice(cookie.indexOf("=") + 1)];
    const [body, tag] = value.split(".");
    expect(tag).toBeTruthy(); // signed: payload.signature

    const withCookie = async (cookieHeader: string, path: string) => {
      const ctx = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Cookie: cookieHeader } });
      const status = (await ctx.get(path)).status();
      await ctx.dispose();
      return status;
    };
    expect(await withCookie(cookie, `/siparis/${placed.id}`)).toBe(200); // control: the genuine cookie works
    const edited = Buffer.from(Buffer.from(body, "base64url").toString().replace(/"total":\d+(\.\d+)?/, '"total":1')).toString("base64url");
    expect(await withCookie(`${name}=${edited}.${tag}`, `/siparis/${placed.id}`)).toBe(404); // payload edited
    expect(await withCookie(`${name}=${body}.${tag[0] === "A" ? "B" : "A"}${tag.slice(1)}`, `/siparis/${placed.id}`)).toBe(404); // signature damaged
    expect(await withCookie(`${name}=${body}`, `/siparis/${placed.id}`)).toBe(404); // signature stripped
    // The genuine cookie of order A, replayed as the cookie of an existing order B, must not open B.
    const other = await place(request, `10.20.${info.project.name === "mobile" ? 2 : 1}.4`);
    const { order: second } = await other.json();
    expect(second.id).not.toBe(placed.id);
    expect(await withCookie(`mxc_order_${second.id}=${value}`, `/siparis/${second.id}`)).toBe(404);
    const legacy = Buffer.from(JSON.stringify({ id: placed.id, number: placed.number, status: "processing", total: 1, payment: "cod", lines: [], customer: {}, address: {}, createdAt: new Date().toISOString(), source: "local" })).toString("base64url");
    expect(await withCookie(`${name}=${legacy}`, `/siparis/${placed.id}`)).toBe(404); // old unsigned format
  });

  test("the receipt cookie carries no phone number and is httpOnly", async ({ request }, info) => {
    const order = makeOrder("05551112233");
    const res = await place(request, `10.20.${info.project.name === "mobile" ? 2 : 1}.3`, order);
    const header = res.headersArray().find((h) => h.name.toLowerCase() === "set-cookie" && h.value.startsWith("mxc_order_"))!.value;
    expect(header.toLowerCase()).toContain("httponly");
    expect(header.toLowerCase()).toContain("path=/siparis");
    const body = header.split("=")[1].split(";")[0].split(".")[0];
    const payload = Buffer.from(body, "base64url").toString();
    expect(payload).not.toContain("05551112233");
    expect(payload).toContain(order.customer.email); // the confirmation page shows it back to the buyer
  });
});
