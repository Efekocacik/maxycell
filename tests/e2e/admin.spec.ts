import { expect, test, type Page } from "@playwright/test";

/**
 * Owner screen (/yonetim). The main test server has a throw-away account and a seeded order log (playwright.config.ts:
 * 30 orders from October 2026, ids 90001–90030) and no store key; a second server on port+1 runs the same build with
 * ADMIN_USERS empty.
 */
const email = process.env.E2E_ADMIN_EMAIL!;
const password = process.env.E2E_ADMIN_PASSWORD!;
const offBase = `http://localhost:${Number(process.env.E2E_PORT ?? 3117) + 1}`;

async function login(page: Page) {
  await page.goto("/yonetim/giris");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre").fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page).toHaveURL(/\/yonetim$/);
  await expect(page.getByRole("heading", { level: 1, name: "Siparişler" })).toBeVisible();
}

test.describe("owner screen switched off", () => {
  test("every page and API under /yonetim is a 404 without ADMIN_USERS", async ({ request }) => {
    for (const path of ["/yonetim", "/yonetim/giris", "/yonetim/fiyat", "/yonetim/siparis/90001"]) {
      expect((await request.get(`${offBase}${path}`, { maxRedirects: 0 })).status(), path).toBe(404);
    }
    const res = await request.post(`${offBase}/yonetim/api/giris`, { data: { email, password }, headers: { origin: offBase } });
    expect(res.status()).toBe(404);
    // the POST-only APIs too, for every method (Next's automatic 405 / OPTIONS 204 would give the area away)
    for (const api of ["giris", "islem", "cikis"]) {
      for (const method of ["GET", "HEAD", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
        const r = await request.fetch(`${offBase}/yonetim/api/${api}`, { method, maxRedirects: 0 });
        expect(r.status(), `${method} ${api}`).toBe(404);
        expect(r.headers()["allow"], `${method} ${api}`).toBeUndefined();
      }
    }
  });
});

test.describe("owner screen", () => {
  test("is kept out of search and caches, and needs a login", async ({ page, request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /yonetim");
    expect(await (await request.get("/sitemap.xml")).text()).not.toContain("yonetim");

    const res = await page.goto("/yonetim");
    await expect(page).toHaveURL(/\/yonetim\/giris$/);
    expect(res?.headers()["x-robots-tag"]).toContain("noindex");
    expect(res?.headers()["cache-control"]).toMatch(/no-store/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("a wrong password gets a generic error", async ({ page }) => {
    await page.goto("/yonetim/giris");
    await page.getByLabel("E-posta").fill(email);
    await page.getByLabel("Şifre").fill("definitely-wrong-123");
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await expect(page.locator("form [role=alert]")).toHaveText("E-posta ya da şifre hatalı.");
  });

  test("lists the logged orders with filters, totals and paging; detail shows the address; logout ends the session", async ({ page }) => {
    await login(page);
    await expect(page.getByTestId("no-key-banner")).toBeVisible();

    await page.goto("/yonetim?from=2026-10-01&to=2026-10-31");
    await expect(page.getByTestId("totals")).toContainText("30 sipariş");
    await expect(page.getByText("Sayfa 1 / 2")).toBeVisible();
    // newest first
    const first = page.locator('a[href^="/yonetim/siparis/"]').filter({ visible: true }).first();
    await expect(first).toContainText("#90030");
    await page.getByRole("link", { name: "Sonraki →" }).click();
    await expect(page.getByText("Sayfa 2 / 2")).toBeVisible();

    await page.goto("/yonetim?from=2026-10-01&to=2026-10-31&odeme=bacs");
    await expect(page.getByTestId("totals")).toContainText("7 sipariş");

    await page.goto("/yonetim?q=Seda");
    await expect(page.getByTestId("totals")).toContainText("1 sipariş");
    await page.locator('a[href="/yonetim/siparis/90001"]').filter({ visible: true }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Sipariş #90001" })).toBeVisible();
    await expect(page.getByText("Zile basmayın")).toBeVisible();
    await expect(page.getByText("Seda Örnek")).toBeVisible();
    // no store key: no buttons
    await expect(page.getByRole("button", { name: "İptal et" })).toHaveCount(0);

    await page.goto("/yonetim/fiyat");
    await expect(page.getByRole("heading", { level: 1, name: "Fiyat kontrol" })).toBeVisible();
    await expect(page.getByTestId("price-table")).toContainText("MXC-CR2032-6");
    await expect(page.getByTestId("sentos-slot")).toBeVisible();

    await page.getByRole("button", { name: "Çıkış" }).click();
    await expect(page).toHaveURL(/\/yonetim\/giris$/);
    await page.goto("/yonetim");
    await expect(page).toHaveURL(/\/yonetim\/giris$/);
  });

  test("actions need a session and the CSRF token", async ({ page, request, baseURL }) => {
    const body = { action: "cancel", orderId: "90001", expectedStatus: "processing", requestId: "e2e-request-1", reason: "deneme" };
    expect((await request.post("/yonetim/api/islem", { data: body, headers: { origin: baseURL! } })).status()).toBe(401);
    await login(page);
    const status = await page.evaluate(async (b) => (await fetch("/yonetim/api/islem", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })).status, body);
    expect(status).toBe(403);
  });
});
