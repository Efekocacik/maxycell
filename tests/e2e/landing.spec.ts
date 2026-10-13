import { expect, test, type Page } from "@playwright/test";

/** Scroll so that `f` (0..1) of a pinned scene's runway has passed. */
async function scrollScene(page: Page, label: string, f: number) {
  await page.getByRole("region", { name: label }).first().evaluate((el, frac) => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top + ((el as HTMLElement).offsetHeight - window.innerHeight) * frac);
  }, f);
  await page.waitForTimeout(450);
}

test.describe("home scenes", () => {
  test("hero: headline, product and calls to action render", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Maxycell/);
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toContainText("Küçük hücre");
    await expect(h1).toContainText("Büyük güç");
    await expect(page.getByRole("link", { name: /Koleksiyonu Keşfet/ })).toBeVisible();
    await expect(page.getByAltText(/CR2032 lityum düğme pil/)).toBeVisible();
  });

  test("hero is scroll-driven: the headline lines slide apart and the blue wash fades in", async ({ page }) => {
    await page.goto("/");
    const line = page.getByText("Küçük hücre.", { exact: true });
    const wash = page.getByRole("region", { name: "Maxycell" }).locator("> div > div[aria-hidden]").first();
    const x0 = (await line.boundingBox())!.x;
    expect(Number(await wash.evaluate((el) => getComputedStyle(el).opacity))).toBeLessThan(0.1);
    await scrollScene(page, "Maxycell", 0.6);
    const x1 = (await line.boundingBox())!.x;
    expect(x1).toBeLessThan(x0 - 40);
    expect(Number(await wash.evaluate((el) => getComputedStyle(el).opacity))).toBeGreaterThan(0.4);
  });

  test("families scene swaps chapter and tint while scrolling", async ({ page }) => {
    await page.goto("/");
    const region = page.getByRole("region", { name: "Pil aileleri" });
    const layers = region.locator("> div > div[aria-hidden]");
    const opacity = async (i: number) => Number(await layers.nth(i).evaluate((el) => getComputedStyle(el).opacity));
    const heading = (name: string) => page.getByRole("heading", { level: 2, name });

    await scrollScene(page, "Pil aileleri", 0.1);
    await expect(heading("Lityum Düğme Piller").locator("xpath=..")).toHaveCSS("opacity", "1");
    expect(await opacity(0)).toBeLessThan(0.1);

    await scrollScene(page, "Pil aileleri", 0.5);
    await expect(heading("Alkalin Düğme Piller").locator("xpath=..")).toHaveCSS("opacity", "1");
    await expect(heading("Lityum Düğme Piller").locator("xpath=..")).toHaveCSS("opacity", "0");
    expect(await opacity(0)).toBeGreaterThan(0.9);
    expect(await opacity(1)).toBeLessThan(0.1);

    await scrollScene(page, "Pil aileleri", 0.92);
    await expect(heading("Özel Boy Alkalin Piller").locator("xpath=..")).toHaveCSS("opacity", "1");
    expect(await opacity(1)).toBeGreaterThan(0.9);
    await expect(page.getByRole("link", { name: /4 modeli gör/ })).toBeVisible();
  });

  test("featured rail moves sideways with the page scroll (desktop) and links to the products", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "phones use a native snap scroller");
    await page.goto("/");
    const section = page.locator("section[aria-label='Seçilmiş modeller']").filter({ has: page.locator("article") }).and(page.locator(":visible"));
    const firstCard = section.locator("article").first();
    await section.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + 40));
    await page.waitForTimeout(400);
    const x0 = (await firstCard.boundingBox())!.x;
    await section.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + ((el as HTMLElement).offsetHeight - window.innerHeight) * 0.6));
    await page.waitForTimeout(500);
    const x1 = (await firstCard.boundingBox())!.x;
    expect(x1).toBeLessThan(x0 - 150);
    await expect(section.getByRole("link", { name: "CR2032" }).first()).toHaveAttribute("href", "/urunler/cr2032");
  });

  test("manifesto words light up as the paragraph crosses the screen", async ({ page }) => {
    await page.goto("/");
    const last = page.getByText("zorundadır.", { exact: true });
    const top = await last.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    await page.evaluate((y) => window.scrollTo(0, y - window.innerHeight * 0.97), top);
    await page.waitForTimeout(500);
    const dim = await last.evaluate((el) => getComputedStyle(el).color);
    await page.evaluate((y) => window.scrollTo(0, y - window.innerHeight * 0.3), top);
    await page.waitForTimeout(600);
    const lit = await last.evaluate((el) => getComputedStyle(el).color);
    expect(dim).not.toBe("rgb(12, 16, 24)");
    expect(lit).toBe("rgb(12, 16, 24)");
  });

  test("shop call-to-action opens the shop", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /Mağazaya geç/ }).click();
    await expect(page).toHaveURL(/\/urunler$/);
    await expect(page.getByRole("heading", { level: 1, name: "Tüm ürünler." })).toBeVisible();
  });

  test("membership form accepts an invitation request", async ({ page }) => {
    await page.route("**/api/membership", (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 1}` } }));
    await page.goto("/#prive");
    await page.getByLabel("Ad Soyad").fill("Test Üye");
    await page.getByLabel("E-posta").fill("prive-test@example.com");
    await page.getByRole("button", { name: "Davet İste" }).click();
    await expect(page.getByText("Davetiniz alındı.")).toBeVisible();
  });
});

test.describe("home to shop transition", () => {
  test("a product card click runs a shared-image view transition into the product page", async ({ page }) => {
    await page.goto("/urunler");
    await page.evaluate(() => {
      const w = window as unknown as { __vt: { calls: number; names: string[] } };
      w.__vt = { calls: 0, names: [] };
      const orig = document.startViewTransition.bind(document);
      document.startViewTransition = (cb) => {
        w.__vt.calls++;
        w.__vt.names.push([...document.querySelectorAll<HTMLElement>("*")].map((e) => e.style.viewTransitionName).filter((n) => n && n !== "none").join(","));
        return orig(cb);
      };
    });
    const link = page.locator("[data-vt-product] a").first();
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await expect(page).toHaveURL(/\/urunler\/cr2032$/);
    await expect(page.getByRole("heading", { level: 1, name: "CR2032" })).toBeVisible();
    const vt = await page.evaluate(() => (window as unknown as { __vt: { calls: number; names: string[] } }).__vt);
    expect(vt.calls).toBe(1);
    expect(vt.names[0]).toContain("product-image");
  });
});

test.describe("security baseline", () => {
  test("security headers are present", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("cross-site order posts are refused", async ({ request }) => {
    const res = await request.post("/api/orders", { data: { payment: "cod", lines: [] }, headers: { origin: "https://evil.example" } });
    expect(res.status()).toBe(403);
  });

  test("honeypot submissions are dropped", async ({ request }) => {
    const res = await request.post("/api/orders", { data: { website: "spam", payment: "cod", lines: [] } });
    expect(res.status()).toBe(400);
    const m = await request.post("/api/membership", { data: { website: "spam", email: "x@y.z" } });
    expect(m.status()).toBe(200);
  });

  test("membership validates email and rate limits", async ({ request }, testInfo) => {
    // Distinct client IPs per project so the two Playwright projects don't share one quota.
    const ip = (n: number) => `203.0.113.${testInfo.project.name === "mobile" ? 100 + n : n}`;
    const bad = await request.post("/api/membership", { data: { email: "nope" }, headers: { "x-forwarded-for": ip(1) } });
    expect(bad.status()).toBe(422);
    let last = 0;
    for (let i = 0; i < 7; i++) {
      const r = await request.post("/api/membership", { data: { email: `rl${i}@example.com` }, headers: { "x-forwarded-for": ip(2) } });
      last = r.status();
    }
    expect(last).toBe(429);
  });
});
