import { expect, test } from "@playwright/test";

const application = {
  name: "Ayşe Yılmaz",
  company: "Yılmaz Saatçilik",
  phone: "0532 123 45 67",
  email: "ayse@example.com",
  city: "Sakarya",
  business: "Saatçi / saat tamircisi",
  volume: "100 – 500 paket",
  note: "CR2032 ve AG13 ile ilgileniyorum.",
  consent: true,
};

test.describe("bayilik page", () => {
  test("is reachable from the menu, the footer and the home page, and listed in the sitemap", async ({ page, request }, testInfo) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Bayilik başvurusu/ })).toBeVisible();
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Bayilik ve toptan" })).toBeVisible();
    if (testInfo.project.name !== "mobile") {
      await page.getByRole("navigation", { name: "Ana menü" }).getByRole("link", { name: "Bayilik" }).click();
      await expect(page).toHaveURL(/\/bayilik$/);
    } else {
      await page.goto("/bayilik");
    }
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Maxycell");
    await expect(page.getByTestId("dealer-form")).toBeVisible();
    await expect(page.getByText("Ertesi gün kargoda").first()).toBeVisible();
    // The headline always comes with its condition (stock, weekday, 15:00), the same sentence as everywhere else.
    await expect(page.getByText("Stoktaki siparişler, hafta içi 15:00'e kadar onaylanınca aynı gün, sonrasında ertesi iş günü kargoya verilir.").first()).toBeVisible();
    expect(await (await request.get("/sitemap.xml")).text()).toContain("/bayilik");
  });

  test("makes no conformity claim and no unconditional dispatch promise", async ({ page }) => {
    await page.goto("/bayilik");
    const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    // CE / RoHS / mercury-free claims stay out until the owner supplies the declarations and test reports (same rule as /hakkimizda).
    for (const claim of ["RoHS", "CE /", "CE ·", "cıvasız", "en geç ertesi gün"]) expect(text.toLowerCase(), claim).not.toContain(claim.toLowerCase());
    await expect(page.getByText("Çocuk güvenlikli blister ambalaj.")).toBeVisible();
  });

  test("shows what is missing, then accepts a complete application", async ({ page }) => {
    await page.goto("/bayilik");
    const form = page.getByTestId("dealer-form");
    await form.getByRole("button", { name: "Başvuruyu Gönder" }).click();
    for (const message of ["Ad ve soyadınızı yazın", "Firma ya da işletme adını yazın", "Geçerli bir telefon girin", "Geçerli bir e-posta girin", "İşletme türünü seçin", "Tahmini alımı seçin", "aydınlatma metnini onaylayın"]) {
      await expect(form.getByText(message, { exact: false })).toBeVisible();
    }
    await expect(page.locator("#dealer-name")).toBeFocused(); // the first problem gets the cursor

    await form.getByLabel("Ad Soyad").fill(application.name);
    await form.getByLabel("Firma / işletme adı").fill(application.company);
    await form.getByLabel("Telefon").fill("12345");
    await form.getByLabel("E-posta").fill(application.email);
    await form.getByLabel("Şehir").fill(application.city);
    await form.getByLabel("İşletme türü").selectOption(application.business);
    await form.getByLabel("Aylık tahmini alım").selectOption(application.volume);
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Başvuruyu Gönder" }).click();
    await expect(form.getByText("Geçerli bir telefon girin")).toBeVisible(); // a bad number still blocks it

    await form.getByLabel("Telefon").fill(application.phone);
    await form.getByRole("button", { name: "Başvuruyu Gönder" }).click();
    await expect(page.getByText("Başvurunuz alındı.")).toBeVisible();
    await expect(page.getByRole("link", { name: /WhatsApp'tan yaz/ })).toHaveAttribute("href", /wa\.me\/905000000000\?text=.*Y%C4%B1lmaz/);
  });

  test("the page fits the screen without sideways scrolling", async ({ page }) => {
    await page.goto("/bayilik");
    await page.waitForLoadState("networkidle");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over).toBeLessThanOrEqual(1);
  });
});

test.describe("bayilik API", () => {
  const post = (request: import("@playwright/test").APIRequestContext, data: unknown, ip: string, headers: Record<string, string> = {}) =>
    request.post("/api/bayilik", { data, headers: { "x-forwarded-for": ip, ...headers } });

  test("stores a valid application and refuses bad ones", async ({ request }, info) => {
    const ip = `10.30.${info.project.name === "mobile" ? 2 : 1}`;
    expect((await post(request, application, `${ip}.1`)).status()).toBe(201);

    const bad = await post(request, { ...application, email: "x", consent: false }, `${ip}.2`);
    expect(bad.status()).toBe(422);
    expect(Object.keys((await bad.json()).errors).sort()).toEqual(["consent", "email"]);

    const notJson = await request.post("/api/bayilik", { data: Buffer.from("{nope"), headers: { "Content-Type": "application/json", "x-forwarded-for": `${ip}.3` } });
    expect(notJson.status()).toBe(400);
  });

  test("drops bots, foreign origins and oversized bodies", async ({ request }, info) => {
    const ip = `10.31.${info.project.name === "mobile" ? 2 : 1}`;
    const bot = await post(request, { ...application, website: "http://spam.example" }, `${ip}.1`);
    expect(bot.status()).toBe(200); // quietly swallowed, nothing stored
    expect((await post(request, application, `${ip}.2`, { origin: "https://evil.example" })).status()).toBe(403);
    expect((await post(request, { ...application, note: "x".repeat(9000) }, `${ip}.3`, { "content-length": "99999" })).status()).toBe(413);
  });
});
