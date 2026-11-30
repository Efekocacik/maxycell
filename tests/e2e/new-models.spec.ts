import { expect, test, type Page } from "@playwright/test";

// The models and mixed sets added on 27 Kasım 2026. The test server has no store (bundled catalog): what the store sells
// is on sale at the bundled prices; CR2016 and CR1225 (every pack) and the 27A + CR2430 set are "Yakında" (NOT_ON_STORE).
const SET = "CR2032 + CR2025 + CR2016";
const SET_URL = "/urunler/karisik-cr2032-cr2025-cr2016";
const SET27_URL = "/urunler/karisik-27a-cr2430";
const NEW_MODELS = ["cr1225", "cr2016", "cr927", "ag5", "ag4", "ag3", "ag1", "karisik-cr2032-cr2025-cr2016", "karisik-27a-cr2430"];

const freshPhone = () => `0555${Math.floor(Math.random() * 9e6 + 1e6)}`;
const freshEmail = () => `n${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`;

/**
 * Every visible element whose own text contains `text` must lie inside the viewport and show it whole: not pushed past
 * the right edge, not clipped or cut off with an ellipsis. Returns the offenders (empty when everything fits), plus a
 * check that the page itself does not scroll sideways.
 */
async function overflowOf(page: Page, text: string) {
  return page.evaluate((t) => {
    const vw = document.documentElement.clientWidth;
    const bad: string[] = [];
    if (document.documentElement.scrollWidth > vw + 1) bad.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${vw}`);
    let seen = 0;
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
      if (!Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.includes(t))) continue;
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || style.visibility === "hidden") continue;
      seen++;
      const label = `<${el.tagName.toLowerCase()} class="${el.className}">`;
      if (r.left < -1 || r.right > vw + 1) bad.push(`${label} outside the viewport (${Math.round(r.left)}–${Math.round(r.right)} of ${vw})`);
      if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) bad.push(`${label} clipped (${el.scrollWidth} > ${el.clientWidth})`);
      if (style.textOverflow === "ellipsis" && style.overflow === "hidden") bad.push(`${label} cut off with an ellipsis`);
    }
    if (!seen) bad.push(`no visible element shows "${t}"`);
    return bad;
  }, text);
}

test.describe("models added on 27 Kasım 2026", () => {
  test("their pages show the drawn stand-in with the 'Görsel temsilidir' note; real photos carry no note", async ({ page }) => {
    for (const slug of NEW_MODELS) {
      await page.goto(`/urunler/${slug}`);
      await expect(page.getByTestId("representative-image-note"), slug).toContainText("Görsel temsilidir");
    }
    await page.goto("/urunler/cr2032");
    await expect(page.getByRole("heading", { name: "CR2032", exact: true })).toBeVisible();
    await expect(page.getByTestId("representative-image-note")).toHaveCount(0);
  });

  test("listing cards flag the drawn stand-ins where the voltage chip cannot cover it", async ({ page }) => {
    await page.goto("/urunler");
    const list = page.getByRole("list", { name: "Ürünler" });
    const card = (model: string) => list.getByRole("listitem").filter({ has: page.getByRole("heading", { name: model, exact: true }) });
    for (const model of ["CR927", "AG3", SET, "27A + CR2430"]) await expect(card(model).getByTestId("representative-badge"), model).toHaveText("Temsili görsel");
    await expect(card("CR2032").getByTestId("representative-badge")).toHaveCount(0);
    // A set's subtitle names the set, never its first content as if it were an equivalent code.
    await expect(card(SET)).toContainText("Lityum · 6'lı set");
    await expect(card(SET)).not.toContainText("· CR2032");
    await expect(card("27A + CR2430")).toContainText("Karışık · karışık set");
  });

  test("set pages list their contents and per-model figures, never one invented spec", async ({ page }) => {
    await page.goto(SET_URL);
    const main = page.getByRole("main");
    await expect(page.getByTestId("set-contents")).toHaveText("İçerik: 2 × CR2032 · 2 × CR2025 · 2 × CR2016");
    await expect(main).not.toContainText("Eşdeğer kodlar");
    await expect(main).not.toContainText("Kapasite");
    await expect(main).toContainText("6 adet (2 × CR2032, 2 × CR2025, 2 × CR2016)");
    await expect(main).toContainText("90 mAh · 20 × 1.6 mm");
    await expect(page.getByTestId("representative-image-note")).toHaveText("Görsel temsilidir; ürün fotoğrafı yakında eklenecek.");
    // A drawn stand-in is not handed out as the product photo.
    expect(await page.locator('meta[property="og:image"]').first().getAttribute("content")).not.toContain("/products/");
    const lds = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t));
    const product = lds.find((d) => d["@type"] === "Product");
    expect(product).toBeDefined();
    expect(product.image).toBeUndefined();

    await page.goto(SET27_URL);
    await expect(page).toHaveTitle(/^27A \+ CR2430 12V \/ 3V Karışık Pil Seti/);
    expect(await page.title()).not.toMatch(/\d'l[ıiuü]/);
    await expect(page.getByTestId("set-contents")).toHaveText("İçerik: 27A · CR2430");
    await expect(main).not.toContainText("Alkalin Pil");
    await expect(main).not.toContainText("adet blister");
    await expect(main).not.toContainText("Çocuk güvenlikli blister");
    await expect(main).toContainText("Alkalin (27A) + Lityum (CR2430)");
    await expect(main).toContainText("12V alkalin · 22 mAh · 8 × 28.2 mm");
    await expect(main).toContainText("3V lityum · 290 mAh · 24.5 × 3 mm");
  });

  test("titles and chips promise only the packs the store sells", async ({ page }) => {
    await page.goto("/urunler/cr927"); // only the single card is on the store
    await expect(page).toHaveTitle(/^CR927 3V Lityum Pil · 6'lı/);
    expect(await page.title()).not.toContain("1–5");
    expect(await page.locator('meta[name="description"]').getAttribute("content")).not.toContain("kartlık paket");
    await expect(page.getByRole("main")).not.toContainText("1–5 kart");
    await page.goto("/urunler/ag5"); // 1, 2 and 3 cards on the store
    await expect(page).toHaveTitle(/AG5 1\.5V Alkalin Pil · 12'li kart, 1–3 kart paket/);
    await page.goto("/urunler/ag1"); // 1 and 3 cards on the store
    await expect(page).toHaveTitle(/AG1 1\.5V Alkalin Pil · 12'li kart, 1 veya 3 kart paket/);
  });

  test("the CR2032 + CR2025 + CR2016 set has no pack selector and goes into the cart as one product", async ({ page }) => {
    await page.goto(SET_URL);
    await expect(page.getByRole("heading", { level: 1, name: SET })).toBeVisible();
    await expect(page.getByRole("radiogroup", { name: "Paket seçimi" })).toHaveCount(0);
    const box = page.locator("#buy-box");
    await expect(box).toContainText("90,00");
    await expect(box).toContainText("6 adet pil / paket");
    await expect(page.getByRole("main")).toContainText("MXC-SET-CR2032-CR2025-CR2016-6");
    await box.getByRole("button", { name: "Sepete Ekle" }).click();
    await expect(page.getByRole("dialog", { name: "Sepet" })).toContainText(SET);
  });

  test("CR2016, CR1225 and the 27A + CR2430 set are Yakında: listed, not orderable, kept out of search", async ({ page }) => {
    for (const url of ["/urunler/cr2016", "/urunler/cr1225", SET27_URL]) {
      await page.goto(url);
      const box = page.locator("#buy-box");
      await expect(box, url).toContainText("Yakında");
      await expect(box.getByRole("button", { name: "Yakında" }), url).toBeDisabled();
      await expect(page.getByRole("radiogroup", { name: "Paket seçimi" }), url).toHaveCount(0);
      await expect(page.locator('meta[name="robots"]'), url).toHaveAttribute("content", /noindex/);
    }
    await page.goto("/urunler");
    const list = page.getByRole("list", { name: "Ürünler" });
    for (const model of ["CR2016", "CR1225", "27A + CR2430"]) {
      const card = list.getByRole("listitem").filter({ has: page.getByRole("heading", { name: model, exact: true }) });
      await expect(card, model).toContainText("Yakında");
      await expect(card.getByRole("button", { name: "Yakında" }), model).toBeDisabled();
    }
  });

  test("the API refuses CR2016, CR1225 and the 27A + CR2430 set like every other Yakında item", async ({ request }, info) => {
    for (const [sku, name] of [["MXC-CR2016-6", "CR2016 · 6'lı"], ["MXC-CR2016-30", "CR2016 · 5 kart (30 adet)"], ["MXC-CR1225-6", "CR1225 · 6'lı"], ["MXC-SET-27A-CR2430", "27A + CR2430 · karışık set"]]) {
      const quote = await request.post("/api/quote", { data: { lines: [{ sku, quantity: 1 }], payment: "cod" } });
      expect(quote.status(), sku).toBe(409);
      expect((await quote.json()).unavailable, sku).toEqual([{ sku, name, reason: "not_sold" }]);
    }
    const order = await request.post("/api/orders", {
      headers: { "x-forwarded-for": `10.33.${info.project.name === "mobile" ? 2 : 1}.${Math.floor(Math.random() * 200 + 1)}` },
      data: {
        customer: { firstName: "Set", lastName: "Alıcı", email: freshEmail(), phone: freshPhone() },
        address: { line1: "Deneme Mah. Pil Sok. No:5", district: "Çankaya", city: "Ankara" },
        payment: "cod",
        consent: true,
        lines: [{ sku: "MXC-SET-27A-CR2430", quantity: 1 }, { sku: "MXC-CR2032-6", quantity: 1 }],
      },
    });
    expect(order.status()).toBe(409);
    expect((await order.json()).unavailable).toEqual([{ sku: "MXC-SET-27A-CR2430", name: "27A + CR2430 · karışık set", reason: "not_sold" }]);
    // The CR set the store sells is priced like any single option.
    const ok = await request.post("/api/quote", { data: { lines: [{ sku: "MXC-SET-CR2032-CR2025-CR2016-6", quantity: 2 }], payment: "cod" } });
    expect(ok.status()).toBe(200);
    expect((await ok.json()).quote.subtotal).toBe(180);
  });

  test("the long set names fit everywhere they appear: card, page, buy bar, drawer, cart and checkout", async ({ page }) => {
    await page.goto("/urunler");
    await page.getByLabel("Ürün ara").fill("karışık");
    await expect(page.getByRole("list", { name: "Ürünler" }).getByRole("listitem")).toHaveCount(2);
    expect(await overflowOf(page, SET)).toEqual([]);
    expect(await overflowOf(page, "27A + CR2430")).toEqual([]);

    await page.goto("/kategori/ozel-alkalin");
    expect(await overflowOf(page, "27A + CR2430")).toEqual([]);

    await page.goto(SET_URL);
    await page.waitForLoadState("networkidle");
    expect(await overflowOf(page, SET)).toEqual([]); // breadcrumb and heading
    await page.evaluate(() => window.scrollTo({ top: document.getElementById("buy-box")!.getBoundingClientRect().bottom + window.scrollY + 300, behavior: "instant" }));
    const bar = page.locator("div.fixed.bottom-0").filter({ hasText: SET });
    await expect(bar.getByRole("button", { name: "Sepete Ekle" })).toBeVisible();
    await expect.poll(() => overflowOf(page, SET)).toEqual([]); // the bar slides up: measure once it has settled

    await bar.getByRole("button", { name: "Sepete Ekle" }).click();
    const drawer = page.getByRole("dialog", { name: "Sepet" });
    await expect(drawer).toContainText(SET);
    // The drawer slides in from the right: measure once it has settled, not mid-animation.
    await expect.poll(() => overflowOf(page, SET)).toEqual([]);
    await page.keyboard.press("Escape");

    await page.goto("/sepet");
    await expect(page.getByRole("link", { name: `${SET} · 6'lı` })).toBeVisible();
    expect(await overflowOf(page, `${SET} · 6'lı`)).toEqual([]);

    await page.goto("/odeme");
    await expect(page.getByText(`${SET} · 6'lı`)).toBeVisible();
    expect(await overflowOf(page, `${SET} · 6'lı`)).toEqual([]);
  });
});
