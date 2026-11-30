import { expect, test, type Page } from "@playwright/test";

// Orders per phone number / e-mail are limited per hour, so every test brings its own contact details.
const freshPhone = () => `0555${Math.floor(Math.random() * 9e6 + 1e6)}`;
const freshEmail = () => `u${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`;

const CONTRACT = "Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi";
const PAY_COD = "Ödeme Yükümlülüğü ile Siparişi Onayla";

/** Puts one pack of a model in the cart through the product page and opens the checkout. */
const openCheckout = async (page: Page, slug = "ag6", url = "/odeme") => {
  await page.goto(`/urunler/${slug}`);
  // A click before React hydrates the button adds nothing: repeat until the cart counts the line.
  await expect(async () => {
    await page.getByRole("button", { name: "Sepete Ekle" }).first().click();
    await expect(page.getByRole("button", { name: /^Sepet, [1-9]/ })).toBeVisible({ timeout: 3000 });
  }).toPass();
  await page.keyboard.press("Escape");
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Siparişi tamamla" })).toBeVisible();
  await expect(page.getByLabel("Ad", { exact: true })).toBeVisible(); // the form, not the loading skeleton
};

const fillContact = async (page: Page, phone = freshPhone()) => {
  await page.getByLabel("Ad", { exact: true }).fill("Test");
  await page.getByLabel("Soyad").fill("Müşteri");
  await page.getByLabel("E-posta").fill(freshEmail());
  await page.getByLabel("Telefon").fill(phone);
  await page.getByLabel("Açık adres").fill("Deneme Mah. Pil Sok. No:5 D:3");
  await page.getByLabel("İlçe").fill("Çankaya");
  await page.getByLabel("İl", { exact: true }).selectOption("Ankara");
};

const consentBox = (page: Page) => page.getByRole("checkbox", { name: /Mesafeli Satış Sözleşmesi/ });
const cartSku = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("maxycell-cart")!).state.items[0].product.sku as string);

test.describe("payment step", () => {
  test("the iyzico logo band sits under the card option only", async ({ page }) => {
    await openCheckout(page);
    // The footer repeats the band on every page; inside the page body there is exactly one, under the card option.
    const logos = page.getByRole("main").getByTestId("payment-logos");
    await expect(logos).toHaveCount(1);
    await expect(page.locator('[data-method="card"]').getByTestId("payment-logos")).toBeVisible();
    for (const other of ["cod", "cod_card", "bacs"]) await expect(page.locator(`[data-method="${other}"]`).getByTestId("payment-logos")).toHaveCount(0);

    const img = logos.getByRole("img", { name: /iyzico ile Öde/ });
    await img.scrollIntoViewIfNeeded();
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(858);

    // Choosing cash or transfer does not move or add a band.
    await page.getByRole("radio", { name: /Havale/ }).click();
    await expect(page.getByRole("main").getByTestId("payment-logos")).toHaveCount(1);
    // "iyzico · 3D Secure" is for the hosted page only; the simulated card form never shows it.
    await page.getByRole("radio", { name: /Kredi \/ Banka Kartı/ }).click();
    await expect(page.getByText("iyzico · 3D Secure")).toHaveCount(0);
  });

  test("the card path asks for a mobile number, the others do not", async ({ page }) => {
    await openCheckout(page);
    await fillContact(page, "0312 123 45 67"); // a landline
    await consentBox(page).check();

    await page.getByRole("radio", { name: /Kredi \/ Banka Kartı/ }).click();
    await expect(page.getByText(/banka doğrulaması için cep telefonu gerekir/)).toBeVisible();
    await page.getByLabel("Card Number").fill("5528790000000008");
    await page.getByRole("button", { name: /^TEST · / }).click();
    await expect(page.getByText("Kartlı ödeme için geçerli bir cep telefonu girin (05XX XXX XX XX)")).toBeVisible();
    await expect(page.getByLabel("Telefon")).toBeFocused();

    // A landline is fine for cash on delivery: no phone error appears.
    await page.getByRole("radio", { name: /Kapıda Nakit/ }).click();
    await expect(page.getByText(/banka doğrulaması için cep telefonu gerekir/)).toHaveCount(0);
    await consentBox(page).uncheck();
    await page.getByRole("button", { name: PAY_COD }).click();
    await expect(page.getByText("Devam etmek için sözleşmeyi onaylayın.")).toBeVisible();
    await expect(page.getByText(/cep telefonu girin/)).toHaveCount(0);
  });

  test("an over-long e-mail and a bad postcode are caught before sending", async ({ page }) => {
    await openCheckout(page);
    await fillContact(page);
    await page.getByLabel("E-posta").fill(`${"a".repeat(95)}@example.com`);
    await page.getByLabel("Posta kodu (isteğe bağlı)").fill("123");
    await page.getByRole("button", { name: PAY_COD }).click();
    await expect(page.getByText("E-posta en fazla 100 karakter olabilir")).toBeVisible();
    await expect(page.getByText("Posta kodu 5 haneli olmalı")).toBeVisible();
    await expect(page.getByLabel("E-posta")).toBeFocused(); // the first wrong field gets the focus
  });
});

test.describe("consent, seller line and order button", () => {
  test("a required checkbox for the pre-information form and contract; the KVKK text is a plain notice", async ({ page }) => {
    await openCheckout(page);
    const box = consentBox(page);
    await expect(box).toBeVisible();
    await expect(box).not.toBeChecked();
    await expect(box).toHaveAttribute("required", "");
    await expect(page.getByRole("checkbox")).toHaveCount(1); // the KVKK line has no tick-box of its own
    await expect(page.getByRole("checkbox", { name: /KVKK/ })).toHaveCount(0);

    const label = page.locator("label", { has: box });
    await expect(label).toContainText(`${CONTRACT}'ni okudum ve kabul ediyorum.`);
    await expect(label.getByRole("link", { name: CONTRACT })).toHaveAttribute("href", "/mesafeli-satis-sozlesmesi");
    const notice = page.getByTestId("kvkk-notice");
    await expect(notice).toContainText("Kişisel verileriniz");
    await expect(notice.getByRole("link", { name: /KVKK Aydınlatma Metni/ })).toHaveAttribute("href", "/gizlilik-ve-kvkk");

    // Without the tick the order is refused and the checkbox gets the focus.
    await fillContact(page);
    await page.getByRole("button", { name: PAY_COD }).click();
    await expect(page.getByText("Devam etmek için sözleşmeyi onaylayın.")).toBeVisible();
    await expect(box).toBeFocused();
    await expect(box).toHaveAttribute("aria-invalid", "true");
    await box.check();
    await expect(page.getByText("Devam etmek için sözleşmeyi onaylayın.")).toHaveCount(0);
  });

  test("the seller line appears with the company data and never as a placeholder", async ({ page, request }) => {
    const health = await (await request.get("/api/health", { headers: { Authorization: `Bearer ${process.env.E2E_HEALTH_TOKEN}` } })).json();
    await openCheckout(page);
    const line = page.getByTestId("seller-line");
    if (health.legalInfoComplete) {
      await expect(line).toBeVisible();
      await expect(line).toContainText(/^Satıcı: .+, VKN /);
      expect(await line.innerText()).not.toContain("[");
    } else {
      await expect(line).toHaveCount(0);
    }
  });

  test("the button names the payment obligation in every variant; the total carries the KDV note", async ({ page }) => {
    await openCheckout(page);
    const submit = page.locator("form button[type=submit]");
    await expect(page.getByText("Siparişi vermekle ödeme yükümlülüğü altına girersiniz.")).toBeVisible();
    await expect(submit).toHaveAccessibleDescription(/ödeme yükümlülüğü altına girersiniz/);

    for (const method of [/Kapıda Nakit/, /Kapıda Kredi Kartı/, /Havale/]) {
      await page.getByRole("radio", { name: method }).click();
      await expect(submit).toHaveText(PAY_COD);
    }
    await page.getByRole("radio", { name: /Kredi \/ Banka Kartı/ }).click();
    await expect(submit).toHaveText(/^TEST · Ödeme Yükümlülüğü ile Siparişi Ver · ₺\s?[\d.,]+$/);

    await expect(page.locator("aside")).toContainText("Ürün fiyatlarına KDV dahildir.");
  });

  test("on a phone nothing overflows and the main controls are comfortable to tap", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await openCheckout(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const submit = page.locator("form button[type=submit]");
    await submit.scrollIntoViewIfNeeded();
    const box = (await submit.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    // The long label wraps inside the button instead of being cut off.
    expect(await submit.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const row = (await page.locator("label", { has: consentBox(page) }).boundingBox())!;
    expect(row.height).toBeGreaterThanOrEqual(44);
    for (const radio of await page.getByRole("radio").all()) expect((await radio.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
});

test.describe("the shop says a line cannot be bought (409)", () => {
  const placeOrderRoute = "**/api/orders";

  test("a sold-out line is named in a banner; Sepeti güncelle removes it and the totals are asked again", async ({ page }) => {
    await openCheckout(page);
    const sku = await cartSku(page);
    await page.route(placeOrderRoute, (route) =>
      route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({ error: "AG6 · 10'lu stokta yok. Sepeti güncelleyip tekrar deneyin.", unavailable: [{ sku, name: "AG6 · 10'lu", reason: "out_of_stock" }] }),
      }),
    );
    await fillContact(page);
    await consentBox(page).check();
    await page.getByRole("button", { name: PAY_COD }).click();

    const banner = page.getByTestId("checkout-conflict");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("AG6 · 10'lu");
    await expect(banner).toContainText("stokta yok");
    await expect(banner).toBeFocused();
    await expect(page.locator("form button[type=submit]")).toBeDisabled();
    await expect(page.getByText("Sipariş için önce sepetinizi güncelleyin.")).toBeVisible();

    await banner.getByRole("button", { name: "Sepeti güncelle" }).click();
    // Nothing sellable is left, so the checkout hands over to the empty cart.
    await expect(page).toHaveURL(/\/sepet/);
    await expect(page.getByRole("main").getByText("Sepetiniz boş")).toBeVisible();
  });

  test("a limited line is lowered to what is left, the order button wakes up and a new quote is requested", async ({ page }) => {
    await page.goto("/urunler/ag6");
    await page.getByRole("button", { name: "Sepete Ekle" }).first().click();
    await page.keyboard.press("Escape");
    await page.goto("/sepet");
    await page.getByRole("main").getByLabel("Artır").click();
    await page.getByRole("main").getByLabel("Artır").click();
    await page.goto("/odeme");
    await expect(page.getByLabel("Ad", { exact: true })).toBeVisible();
    const sku = await cartSku(page);
    await expect(page.getByText(/3 × /)).toBeVisible();

    await page.route(placeOrderRoute, (route) =>
      route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({ error: "x", unavailable: [{ sku, name: "AG6 · 10'lu", reason: "limited", available: 1 }] }),
      }),
    );
    await fillContact(page);
    await consentBox(page).check();
    await page.getByRole("button", { name: PAY_COD }).click();
    const banner = page.getByTestId("checkout-conflict");
    await expect(banner).toContainText("en fazla 1 adet sipariş verilebilir");

    const requote = page.waitForRequest((r) => r.url().endsWith("/api/quote") && r.method() === "POST");
    await banner.getByRole("button", { name: "Sepeti güncelle" }).click();
    await requote;
    await expect(banner).toHaveCount(0);
    await expect(page.getByText(/1 × /)).toBeVisible();
    await expect(page.locator("form button[type=submit]")).toBeEnabled();
    await expect(page).toHaveURL(/\/odeme/);
  });

  test("a price change asks for a refresh and never loses what was typed", async ({ page }) => {
    await openCheckout(page);
    await page.route(placeOrderRoute, (route) =>
      route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "Fiyatlar güncellendi, lütfen sepeti yenileyip tekrar deneyin." }) }),
    );
    await fillContact(page);
    await consentBox(page).check();
    await page.getByRole("button", { name: PAY_COD }).click();
    const banner = page.getByTestId("checkout-conflict");
    await expect(banner).toContainText("Fiyatlar güncellendi, lütfen sepeti yenileyip tekrar deneyin.");
    const requote = page.waitForRequest((r) => r.url().endsWith("/api/quote") && r.method() === "POST");
    await banner.getByRole("button", { name: "Fiyatları yenile" }).click();
    await requote;
    await expect(banner).toHaveCount(0);
    await expect(page.getByLabel("Soyad")).toHaveValue("Müşteri");
    await expect(page.locator("form button[type=submit]")).toBeEnabled();
  });

  test("the quote answering 409 shows the banner before anything is typed", async ({ page }) => {
    await page.route("**/api/quote", async (route) => {
      const sku = JSON.parse(route.request().postData()!).lines[0].sku as string;
      await route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "x", unavailable: [{ sku, name: "AG6 · 10'lu", reason: "not_sold" }] }) });
    });
    await openCheckout(page);
    const banner = page.getByTestId("checkout-conflict");
    await expect(banner).toContainText("AG6 · 10'lu");
    await expect(banner).toContainText("şu an satışta değil");
    await expect(page.locator("form button[type=submit]")).toBeDisabled();
  });
});

test.describe("back from the payment page", () => {
  const typeSome = async (page: Page) => {
    await fillContact(page, "05551234567");
    await page.getByLabel("E-posta").fill("geri@example.com");
    await page.getByLabel("Sipariş notu (isteğe bağlı)").fill("Zili çalmayın");
    await consentBox(page).check();
    await page.getByRole("radio", { name: /Havale/ }).click();
  };

  test("a failed payment brings back the form (not the card, not the consent) and says nothing was charged", async ({ page }) => {
    await openCheckout(page);
    await typeSome(page);
    await page.getByRole("radio", { name: /Kredi \/ Banka Kartı/ }).click();
    await page.getByLabel("Card Number").fill("5528790000000008");
    await page.getByLabel("CVV").fill("123");
    await page.getByLabel("Card Holder").fill("Test Musteri");

    // What the browser keeps is the plain checkout data and nothing of the card.
    const stored = await page.evaluate(() => sessionStorage.getItem("maxycell-checkout"));
    expect(stored).toContain("geri@example.com");
    expect(stored).not.toContain("5528");
    expect(stored).not.toContain("123\"");
    expect(stored).not.toContain("Musteri");
    expect(JSON.parse(stored!).form.consent).toBeUndefined();

    await page.goto("/odeme?hata=odeme");
    const banner = page.getByTestId("payment-failed-notice");
    await expect(banner).toContainText("Ödeme alınamadı, kartınızdan çekim yapılmadı.");
    await expect(banner).toContainText("Bilgileriniz aşağıda korundu");
    await expect(page.getByLabel("Ad", { exact: true })).toHaveValue("Test");
    await expect(page.getByLabel("E-posta")).toHaveValue("geri@example.com");
    await expect(page.getByLabel("Telefon")).toHaveValue("05551234567");
    await expect(page.getByLabel("İl", { exact: true })).toHaveValue("Ankara");
    await expect(page.getByLabel("Sipariş notu (isteğe bağlı)")).toHaveValue("Zili çalmayın");
    await expect(page.getByRole("radio", { name: /Kredi \/ Banka Kartı/ })).toHaveAttribute("aria-checked", "true");
    await expect(consentBox(page)).not.toBeChecked(); // consent is given again for every attempt
    await expect(page.getByLabel("Card Number")).toHaveValue("");
  });

  test("an unverifiable payment says: do not pay again, the order is checked automatically", async ({ page }) => {
    await openCheckout(page);
    await typeSome(page);
    await page.goto("/odeme?hata=dogrulanamadi");
    await expect(page.getByTestId("payment-unverified-notice")).toContainText("Ödeme sonucu doğrulanamadı. Ödeme yaptıysanız tekrar ödeme yapmayın; siparişiniz otomatik kontrol edilir.");
    await expect(page.getByLabel("E-posta")).toHaveValue("geri@example.com");
  });

  test("an ordinary visit starts empty and drops what an earlier attempt left", async ({ page }) => {
    await openCheckout(page);
    await typeSome(page);
    await page.goto("/odeme");
    await expect(page.getByLabel("E-posta")).toHaveValue("");
    await expect(page.getByTestId("payment-failed-notice")).toHaveCount(0);
    await page.goto("/odeme?hata=odeme");
    await expect(page.getByLabel("E-posta")).toHaveValue(""); // nothing was kept
    await expect(page.getByTestId("payment-failed-notice")).not.toContainText("Bilgileriniz aşağıda korundu");
  });

  test("a placed order clears the saved form", async ({ page }, info) => {
    // A private address keeps this order out of the shared per-address limit of the other specs.
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.33.${info.project.name === "mobile" ? 2 : 1}.${Math.floor(Math.random() * 200 + 1)}` });
    await openCheckout(page);
    await fillContact(page);
    await consentBox(page).check();
    expect(await page.evaluate(() => sessionStorage.getItem("maxycell-checkout"))).not.toBeNull();
    await page.getByRole("button", { name: PAY_COD }).click();
    await expect(page).toHaveURL(/\/siparis\//);
    await expect(page.getByRole("heading", { name: "Siparişiniz alındı" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("maxycell-checkout"))).toBeNull();
  });
});

test.describe("private pages stay out of search results", () => {

  test("cart and checkout say noindex, nofollow, and robots.txt still keeps crawlers away", async ({ page, request }) => {
    for (const path of ["/sepet", "/odeme"]) {
      await page.goto(path);
      // /odeme with an empty cart hands over to /sepet client-side: wait for whichever page settles, both are private
      // during that hand-over the old and the new page's tag can briefly both be in the head: every tag present must say it
      await expect
        .poll(async () => {
          const tags = await page.locator('meta[name="robots"]').evaluateAll((els) => els.map((e) => (e as HTMLMetaElement).content));
          return tags.length > 0 && tags.every((c) => c.includes("noindex") && c.includes("nofollow"));
        })
        .toBe(true);
    }
    const robots = await (await request.get("/robots.txt")).text();
    for (const rule of ["Disallow: /siparis/", "Disallow: /odeme", "Disallow: /sepet"]) expect(robots).toContain(rule);
  });

  test("the order confirmation page says noindex, nofollow", async ({ request }, info) => {
    const res = await request.post("/api/orders", {
      headers: { "x-forwarded-for": `10.31.${info.project.name === "mobile" ? 2 : 1}.${Math.floor(Math.random() * 200 + 1)}` },
      data: {
        customer: { firstName: "Gizli", lastName: "Sayfa", email: freshEmail(), phone: freshPhone() },
        address: { line1: "Deneme Mah. Pil Sok. No:5", district: "Çankaya", city: "Ankara" },
        payment: "cod",
        consent: true,
        lines: [{ sku: "MXC-CR2032-6", quantity: 1 }],
      },
    });
    expect(res.status()).toBe(201);
    const { order } = await res.json();
    const html = await (await request.get(`/siparis/${order.id}`)).text();
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  });
});
