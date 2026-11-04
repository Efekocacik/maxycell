import { expect, test, type Page } from "@playwright/test";

/** Scroll so that `f` (0..1) of a pinned scene's runway has passed. */
async function scrollScene(page: Page, label: string, f: number) {
  await page.getByRole("region", { name: label }).first().evaluate((el, frac) => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + ((el as HTMLElement).offsetHeight - window.innerHeight) * frac, behavior: "instant" });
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
    await page.waitForLoadState("networkidle");
    const line = page.getByRole("heading", { level: 1 }).locator("span").first();
    const wash = page.getByTestId("hero-wash");
    const lineX = async () => (await line.boundingBox())!.x;
    const washOpacity = async () => Number(await wash.evaluate((el) => getComputedStyle(el).opacity));
    const x0 = await lineX();
    expect(await washOpacity()).toBeLessThan(0.1);
    await scrollScene(page, "Maxycell", 0.6);
    await expect.poll(lineX, { timeout: 6000 }).toBeLessThan(x0 - 40);
    await expect.poll(washOpacity, { timeout: 6000 }).toBeGreaterThan(0.4);
  });

  test("the home page opens dark and turns white as you scroll, header included", async ({ page }) => {
    const rise = async () => {
      const clip = await page.getByTestId("hero-light").evaluate((el) => getComputedStyle(el).clipPath);
      return Number(/ellipse\([\d.]+%\s+([\d.]+)%/.exec(clip)?.[1] ?? NaN);
    };
    // the cart button sits in the header at every width; its colour follows the header's tone
    const navColor = () => page.locator("[data-cart-button]").evaluate((el) => getComputedStyle(el).color);
    const bright = (rgb: string) => {
      const [r, g, b] = rgb.match(/[\d.]+/g)!.map(Number);
      return (r + g + b) / 3;
    };

    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-tone", "dark");
    expect(await rise()).toBe(0); // no light page uncovered yet
    expect(bright(await navColor())).toBeGreaterThan(180); // white-ish links on the dark hero
    await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", "rgb(255, 255, 255)");

    await scrollScene(page, "Maxycell", 0.3);
    await expect.poll(rise, { timeout: 6000 }).toBeGreaterThan(20);
    expect(await rise()).toBeLessThan(120); // the curtain is partway up

    await scrollScene(page, "Maxycell", 0.7);
    await expect(page.locator("html")).toHaveAttribute("data-tone", "light");
    await expect.poll(rise, { timeout: 6000 }).toBeGreaterThan(120);
    await expect.poll(async () => bright(await navColor()), { timeout: 6000 }).toBeLessThan(140); // links turned dark on the white page
  });

  test("scrolling back up restores the dark opening", async ({ page }) => {
    await page.goto("/");
    await scrollScene(page, "Maxycell", 0.8);
    await expect(page.locator("html")).toHaveAttribute("data-tone", "light");
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(page.locator("html")).toHaveAttribute("data-tone", "dark");
  });

  test("families scene swaps chapter and tint while scrolling", async ({ page }) => {
    await page.goto("/");
    const region = page.getByRole("region", { name: "Pil aileleri" });
    const layers = region.locator("> div > div[aria-hidden]");
    const opacity = async (i: number) => Number(await layers.nth(i).evaluate((el) => getComputedStyle(el).opacity));
    const heading = (name: string) => page.getByRole("heading", { level: 2, name });

    await scrollScene(page, "Pil aileleri", 0.1);
    await expect(heading("Lityum Düğme Piller").locator("xpath=..")).toHaveCSS("opacity", "1");
    await expect.poll(() => opacity(0)).toBeLessThan(0.1);

    // the scene follows the scroll through a spring, so values settle a moment after the jump
    await scrollScene(page, "Pil aileleri", 0.5);
    await expect(heading("Alkalin Düğme Piller").locator("xpath=..")).toHaveCSS("opacity", "1");
    await expect(heading("Lityum Düğme Piller").locator("xpath=..")).toHaveCSS("opacity", "0");
    await expect.poll(() => opacity(0)).toBeGreaterThan(0.9);
    await expect.poll(() => opacity(1)).toBeLessThan(0.1);

    await scrollScene(page, "Pil aileleri", 0.92);
    await expect(heading("Özel Boy Alkalin Piller").locator("xpath=..")).toHaveCSS("opacity", "1");
    await expect.poll(() => opacity(1)).toBeGreaterThan(0.9);
    await expect(page.getByRole("link", { name: /4 modeli gör/ })).toBeVisible();
  });

  test("featured rail: the visitor slides it with the arrows and reaches every product", async ({ page }) => {
    await page.goto("/");
    const section = page.locator("section[aria-label='Seçilmiş modeller']");
    const rail = page.getByTestId("featured-rail");
    await rail.scrollIntoViewIfNeeded();
    const scrollLeft = () => rail.evaluate((el) => el.scrollLeft);
    // the page scroll no longer drives it: scrolling the page past it leaves it where it was
    expect(await scrollLeft()).toBe(0);
    const next = section.getByRole("button", { name: "Sonraki ürünler" });
    const prev = section.getByRole("button", { name: "Önceki ürünler" });
    await expect(prev).toBeDisabled();
    await next.click();
    await expect.poll(scrollLeft).toBeGreaterThan(150);
    await expect(prev).toBeEnabled();
    for (let i = 0; i < 12 && (await next.isEnabled()); i++) {
      await next.click();
      await page.waitForTimeout(350);
    }
    await expect(next).toBeDisabled();
    // the last card ("all models") sits fully inside the rail's visible width: every product has been passed
    const lastInside = () =>
      rail.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const last = el.lastElementChild!.getBoundingClientRect();
        return last.left >= r.left - 1 && last.right <= r.right + 1;
      });
    await expect.poll(lastInside).toBe(true);
    await prev.click();
    await expect(next).toBeEnabled();
    await expect(section.getByRole("link", { name: "CR2032" }).first()).toHaveAttribute("href", "/urunler/cr2032");
  });

  test("featured rail can be dragged with the mouse without opening a product", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "touch scrolls natively");
    await page.goto("/");
    const rail = page.getByTestId("featured-rail");
    await rail.scrollIntoViewIfNeeded();
    const box = (await rail.boundingBox())!;
    const y = box.y + 120;
    await page.mouse.move(box.x + box.width * 0.7, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.45, y, { steps: 8 });
    await page.mouse.move(box.x + box.width * 0.2, y, { steps: 8 });
    await page.mouse.up();
    await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
    await expect(page).toHaveURL(/\/$|\/\?/); // still on the home page
  });

  test("manifesto words light up as the paragraph crosses the screen", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle"); // fonts and images settle, so positions measured below stay true
    const last = page.getByText("zorundadır.", { exact: true });
    const colour = () => last.evaluate((el) => getComputedStyle(el).color);
    const to = (fraction: number) =>
      last.evaluate((el, f) => {
        const top = el.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: top - window.innerHeight * f, behavior: "instant" });
      }, fraction);
    await to(0.97);
    await expect.poll(colour).not.toBe("rgb(12, 16, 24)"); // the last word is still grey as the paragraph enters
    await to(0.3);
    await expect.poll(colour, { timeout: 8000 }).toBe("rgb(12, 16, 24)"); // and lit once the paragraph is mid-screen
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
    // The commercial-message consent is its own tick-box: without it nothing is sent.
    await page.getByRole("button", { name: "Davet İste" }).click();
    await expect(page.locator("#prive").getByRole("alert")).toContainText("ticari elektronik ileti onayını");
    await page.getByLabel(/ticari elektronik iletiler/).check();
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
    // A valid e-mail without the explicit consent is refused too (consent must be exactly true).
    for (const consent of [undefined, false, "true", 1]) {
      const noConsent = await request.post("/api/membership", { data: { email: "ok@example.com", consent }, headers: { "x-forwarded-for": ip(3) } });
      expect(noConsent.status()).toBe(422);
    }
    let last = 0;
    for (let i = 0; i < 7; i++) {
      const r = await request.post("/api/membership", { data: { email: `rl${i}@example.com`, consent: true }, headers: { "x-forwarded-for": ip(2) } });
      last = r.status();
    }
    expect(last).toBe(429);
  });
});

test.describe("opening animation", () => {
  test("does not play for automated browsers or on normal visits", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveAttribute("data-intro", /.*/);
    await expect(page.getByTestId("intro")).toBeHidden();
  });

  test("plays on request, can be skipped, and hands the page to the hero", async ({ page }) => {
    await page.goto("/?intro=1");
    const intro = page.getByTestId("intro");
    await expect(intro).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-intro", "1");
    // the page is locked while it plays
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");

    await page.getByRole("button", { name: "Geç" }).click();
    await expect(intro).toBeHidden();
    await expect(page.locator("html")).not.toHaveAttribute("data-intro", /.*/);
    expect(await page.evaluate(() => sessionStorage.getItem("mxc_intro"))).toBe("1");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe("hidden");
    // the hero's own entrance starts once the intro is gone
    await expect(page.getByRole("heading", { level: 1 }).locator("span").first()).toHaveCSS("opacity", "1", { timeout: 4000 });
  });

  test("Escape skips it too, and it finishes on its own", async ({ page }) => {
    await page.goto("/?intro=1");
    await expect(page.getByTestId("intro")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("intro")).toBeHidden();

    await page.goto("/?intro=1");
    await expect(page.getByTestId("intro")).toBeVisible();
    await expect(page.getByTestId("intro")).toBeHidden({ timeout: 6000 }); // about 2.7 s of animation
    expect(await page.evaluate(() => sessionStorage.getItem("mxc_intro"))).toBe("1");
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the home page is a static light page and the intro never covers it", async ({ page }) => {
    await page.goto("/?intro=1");
    await expect(page.getByTestId("intro")).toBeHidden();
    await expect(page.locator("html")).not.toHaveAttribute("data-intro", /.*/);
    await expect(page.locator("html")).toHaveAttribute("data-tone", "light");
    await expect(page.getByTestId("hero-light")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Büyük güç");
    await expect(page.getByRole("link", { name: /Koleksiyonu Keşfet/ })).toBeVisible();
  });
});

test.describe("closing panels", () => {
  test("trust section answers the payment question and shows the card", async ({ page }) => {
    await page.goto("/");
    const heading = page.getByRole("heading", { level: 2, name: "Ödemeniz bankanızda onaylanır." });
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeVisible();
    await expect(page.getByRole("list", { name: "Ödeme yöntemleri" }).getByText("3D Secure")).toBeVisible();
    await expect(page.getByText("Kapıda ödeme", { exact: true }).first()).toBeVisible();
    await expect(page.getByTestId("card-visual")).toBeVisible();
  });

  test("footer keeps every link and prints the brand in halftone dots", async ({ page }) => {
    await page.goto("/");
    const slot = page.getByTestId("halftone-slot");
    await slot.scrollIntoViewIfNeeded(); // the page keeps growing while it loads; scroll to the element, not to a number
    await expect(slot).toBeInViewport();
    const canvas = slot.locator("canvas");
    await expect(canvas).toBeVisible({ timeout: 8000 });

    // the canvas has really been painted: many pixels differ from the navy background
    await expect
      .poll(async () =>
        canvas.evaluate((el: HTMLCanvasElement) => {
          const c = el.getContext("2d")!;
          const { data } = c.getImageData(0, 0, el.width, el.height);
          let lit = 0;
          for (let i = 0; i < data.length; i += 16) if (data[i] > 150 && data[i + 1] > 150) lit++;
          return lit;
        }),
      )
      .toBeGreaterThan(800);

    const footer = page.getByRole("contentinfo");
    for (const name of ["Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi", "Gizlilik ve KVKK", "İade ve İptal", "Teslimat", "Hakkımızda", "İletişim", "Sık Sorulan Sorular", "Tüm ürünler"]) {
      await expect(footer.getByRole("link", { name, exact: true })).toBeVisible();
    }
    await footer.getByRole("button", { name: /Başa dön/ }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(50);
  });

  test("dots part around the pointer", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "needs a hovering pointer");
    await page.goto("/");
    await page.getByTestId("halftone-slot").scrollIntoViewIfNeeded();
    const canvas = page.getByTestId("halftone-slot").locator("canvas");
    await expect(canvas).toBeVisible({ timeout: 8000 });
    await expect(canvas).toBeInViewport();
    await page.waitForTimeout(800);
    const lit = () =>
      canvas.evaluate((el: HTMLCanvasElement) => {
        const c = el.getContext("2d")!;
        const { data } = c.getImageData(0, 0, el.width, el.height);
        let n = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i + 1] > 170 && data[i] < 150) n++; // warm green dots
        return n;
      });
    expect(await lit()).toBe(0); // everything at rest is blue-white
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.8);
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.8, { steps: 12 });
    await expect.poll(lit).toBeGreaterThan(20); // pushed dots warm to green
  });
});
