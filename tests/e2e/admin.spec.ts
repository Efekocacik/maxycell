import { expect, test, type Page } from "@playwright/test";
import { seedOverviewLog } from "./overviewSeed";

/**
 * Owner screen (/yonetim). The main test server has a throw-away account and a seeded order log (playwright.config.ts:
 * 30 orders from October 2026, ids 90001–90030) and no store key; a second server on port+1 runs the same build with
 * ADMIN_USERS empty; a third on port+2 has the owner screen on with a small log dated relative to now (the overview).
 */
const email = process.env.E2E_ADMIN_EMAIL!;
const password = process.env.E2E_ADMIN_PASSWORD!;
const port = Number(process.env.E2E_PORT ?? 3117);
const offBase = `http://localhost:${port + 1}`;
const ozetBase = `http://localhost:${port + 2}`;

/** Signs in and lands on the overview (Özet). */
async function login(page: Page, base = "") {
  await page.goto(`${base}/yonetim/giris`);
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre").fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page).toHaveURL(/\/yonetim$/);
  await expect(page.getByRole("heading", { level: 1, name: "Özet" })).toBeVisible();
}

/** None of the storefront's chrome: header (menu, cart), footer, cart drawer, intro, organisation JSON-LD. */
async function expectNoStoreChrome(page: Page) {
  await expect(page.locator("header.vt-header")).toHaveCount(0);
  await expect(page.locator("footer")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Tüm Ürünler" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Sepet, / })).toHaveCount(0);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-intro", /.*/);
}

test.describe("owner screen switched off", () => {
  test("every page and API under /yonetim is a 404 without ADMIN_USERS", async ({ request }) => {
    for (const path of ["/yonetim", "/yonetim/giris", "/yonetim/siparisler", "/yonetim/fiyat", "/yonetim/siparis/90001"]) {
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

    for (const path of ["/yonetim/siparisler", "/yonetim/fiyat", "/yonetim/siparis/90001"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/yonetim\/giris$/);
    }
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

  test("the login page is a plain card, without the store's header, footer or cart", async ({ page }) => {
    await page.goto("/yonetim/giris");
    await expect(page).toHaveTitle("Giriş · Maxycell Yönetim");
    await expect(page.getByRole("heading", { level: 1, name: "Giriş" })).toBeVisible();
    await expectNoStoreChrome(page);
    // ...while the storefront keeps all of it
    await page.goto("/urunler");
    await expect(page.locator("header.vt-header")).toHaveCount(1);
    await expect(page.locator("footer")).toHaveCount(1);
    await expect(page.getByRole("button", { name: /^Sepet, / })).toBeVisible();
    await expect(page.locator('script[type="application/ld+json"]').first()).toBeAttached();
  });

  test("lists the logged orders with filters, totals and paging; detail shows the address; logout ends the session", async ({ page }) => {
    await login(page);
    await expect(page.getByTestId("no-key-banner")).toBeVisible();
    await expect(page).toHaveTitle("Özet · Maxycell Yönetim");
    await expect(page.getByTestId("admin-shell")).toBeVisible();
    await expectNoStoreChrome(page);

    // the panel's own navigation leads to the list
    await page.getByRole("navigation", { name: "Yönetim" }).getByRole("link", { name: "Siparişler" }).click();
    await expect(page).toHaveURL(/\/yonetim\/siparisler$/);
    await expect(page.getByRole("heading", { level: 1, name: "Siparişler" })).toBeVisible();
    await expect(page).toHaveTitle("Siparişler · Maxycell Yönetim");
    await expectNoStoreChrome(page);

    // an old bookmark of the list (/yonetim?filters) goes on to /yonetim/siparisler with the same filters
    await page.goto("/yonetim?odeme=bacs&from=2026-10-01");
    await expect(page).toHaveURL(/\/yonetim\/siparisler\?odeme=bacs&from=2026-10-01$/);

    await page.goto("/yonetim/siparisler?from=2026-10-01&to=2026-10-31");
    await expect(page.getByTestId("totals")).toContainText("30 sipariş");
    await expect(page.getByText("Sayfa 1 / 2")).toBeVisible();
    // newest first
    const first = page.locator('a[href^="/yonetim/siparis/"]').filter({ visible: true }).first();
    await expect(first).toContainText("#90030");
    // the seeded card orders are "pending" with no store key: highlighted as payment not confirmed
    await expect(page.locator('[data-attention="payment"]').filter({ visible: true }).first()).toContainText("#90027");
    await expect(page.locator('.status-badge[data-tone="processing"]').filter({ visible: true }).first()).toHaveText("Hazırlanıyor");
    await page.getByRole("link", { name: "Sonraki →" }).click();
    await expect(page.getByText("Sayfa 2 / 2")).toBeVisible();


    await page.goto("/yonetim/siparisler?from=2026-10-01&to=2026-10-31&odeme=bacs");
    await expect(page.getByTestId("totals")).toContainText("7 sipariş");
    await expect(page.locator('.status-badge[data-tone="hold"]').filter({ visible: true })).toHaveCount(7);

    await page.goto("/yonetim/siparisler?q=Seda");
    await expect(page.getByTestId("totals")).toContainText("1 sipariş");
    await page.locator('a[href="/yonetim/siparis/90001"]').filter({ visible: true }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Sipariş #90001" })).toBeVisible();
    await expect(page).toHaveTitle("Sipariş #90001 · Maxycell Yönetim");
    await expectNoStoreChrome(page);
    await expect(page.getByText("Zile basmayın")).toBeVisible();
    await expect(page.getByText("Seda Örnek")).toBeVisible();
    // no store key: no buttons
    await expect(page.getByRole("button", { name: "İptal et" })).toHaveCount(0);

    await page.goto("/yonetim/fiyat");
    await expect(page.getByRole("heading", { level: 1, name: "Fiyat kontrol" })).toBeVisible();
    await expect(page.getByTestId("price-table")).toContainText("MXC-CR2032-6");
    await expect(page.getByTestId("sentos-slot")).toBeVisible();
    await expectNoStoreChrome(page);
    // an order that is not in the log: the panel's own 404, still inside the panel
    await page.goto("/yonetim/siparis/123456");
    await expect(page.getByRole("heading", { level: 1, name: "Bulunamadı" })).toBeVisible();
    await expect(page.getByTestId("admin-shell")).toBeVisible();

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

test.describe("owner overview (Özet)", () => {
  test("shows today, 7 and 30 days, the to-do figures and the newest orders from the log", async ({ page }) => {
    // The config seeded this log minutes ago (before the build); seed it again now, so "today" is the day of this run.
    seedOverviewLog();
    await login(page, ozetBase);
    await expect(page.getByTestId("no-key-banner")).toBeVisible();
    await expectNoStoreChrome(page);

    // seeded relative to now (tests/e2e/overviewSeed.ts): today cod 300 processing + card 450 pending,
    // 3 days ago bacs 200 on-hold, 20 days ago cod_card 500 completed
    await expect(page.getByTestId("stat-today-count")).toHaveText("2 sipariş");
    await expect(page.getByTestId("stat-today-revenue")).toContainText("300");
    await expect(page.getByTestId("stat-week-count")).toHaveText("3 sipariş");
    await expect(page.getByTestId("stat-week-revenue")).toContainText("300");
    await expect(page.getByTestId("stat-month-count")).toHaveText("4 sipariş");
    await expect(page.getByTestId("stat-month-revenue")).toContainText("800");
    await expect(page.getByTestId("stat-to-ship-value")).toHaveText("1");
    await expect(page.getByTestId("stat-on-hold-value")).toHaveText("1");
    await expect(page.getByTestId("stat-card-unconfirmed-value")).toHaveText("1");
    await expect(page.getByTestId("stat-catalog")).toBeVisible();

    const latest = page.getByTestId("latest-orders").locator("a");
    await expect(latest).toHaveCount(4);
    await expect(latest.first()).toContainText("#7004");
    await expect(page.getByTestId("latest-orders").locator('[data-attention="payment"]')).toContainText("#7003");

    // a figure opens the matching list
    await page.getByTestId("stat-on-hold").click();
    await expect(page).toHaveURL(/\/yonetim\/siparisler\?durum=on-hold$/);
    await expect(page.getByTestId("totals")).toContainText("1 sipariş");
    await page.goto(`${ozetBase}/yonetim`);
    await page.getByTestId("stat-week").click();
    await expect(page.getByTestId("totals")).toContainText("3 sipariş");

    await page.goto(`${ozetBase}/yonetim`);
    await latest.first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Sipariş #7004" })).toBeVisible();
  });
});
