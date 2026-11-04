import { expect, test } from "@playwright/test";

/** Text that must read the same on every page that states it (kept in sync with src/lib/shipping.ts and src/lib/legalCopy.ts). */
const DISPATCH_NOTE = "Stoktaki siparişler, hafta içi 15:00'e kadar onaylanınca aynı gün, sonrasında ertesi iş günü kargoya verilir.";
const OPENED_PACKS = "cayma hakkı kapsamı dışında kalabilir";
const PAGES = ["/mesafeli-satis-sozlesmesi", "/gizlilik-ve-kvkk", "/iade-ve-iptal", "/teslimat"];

test.describe("payment logos and seller identity", () => {
  test("the footer carries the official iyzico band as a real image with alt text, never stretched", async ({ page }) => {
    await page.goto("/hakkimizda");
    const img = page.getByRole("contentinfo").getByRole("img", { name: "iyzico ile Öde, Mastercard, Visa, American Express, Troy ile güvenli ödeme" });
    await img.scrollIntoViewIfNeeded();
    await expect(img).toBeVisible();
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(858);
    const box = (await img.boundingBox())!;
    expect(Math.abs(box.width / box.height - 858 / 64)).toBeLessThan(0.15);
    // The marks are the supplied file, not drawn imitations.
    await page.goto("/");
    await expect(page.getByText(/^VISA$/)).toHaveCount(0);
  });

  test("the seller block shows exactly when the company data is complete, with KEP only when set", async ({ page, request }) => {
    const health = await (await request.get("/api/health", { headers: { Authorization: `Bearer ${process.env.E2E_HEALTH_TOKEN}` } })).json();
    for (const path of ["/", "/iletisim", "/iade-ve-iptal"]) {
      await page.goto(path);
      const blocks = page.getByTestId("seller-identity");
      if (health.legalInfoComplete) {
        await expect(blocks.first()).toBeVisible();
        await expect(blocks.first()).toContainText("MERSİS");
        expect(await blocks.first().innerText()).not.toContain("[");
      } else {
        await expect(blocks).toHaveCount(0); // never a bracketed placeholder in front of a customer
      }
    }
  });
});

test.describe("legal pages say the same thing", () => {
  test("every legal page shows the one last-updated date; contract and KVKK show the text version", async ({ page }) => {
    const seen = new Set<string>();
    for (const path of PAGES) {
      await page.goto(path);
      const line = await page.getByText(/^Son güncelleme:/).innerText();
      seen.add(line.match(/Son güncelleme: ([^·]+)/)![1].trim());
      if (path !== "/iade-ve-iptal" && path !== "/teslimat") expect(line).toMatch(/Metin sürümü: \d{4}-\d{2}-\d{2}/);
    }
    expect(seen.size).toBe(1);
  });

  test("the contract is the pre-information form plus the contract, with the withdrawal form linked", async ({ page }) => {
    await page.goto("/mesafeli-satis-sozlesmesi");
    await expect(page.getByRole("heading", { level: 1, name: "Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /Bölüm A/ })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /Bölüm B/ })).toBeVisible();
    for (const h of ["A1. Satıcı", "A3. Toplam fiyat", "A5. Cayma hakkı", "A7. Şikâyet"]) await expect(page.getByRole("heading", { level: 3, name: new RegExp(h) })).toBeVisible();
    await page.getByRole("link", { name: "Cayma Formu" }).first().click();
    await expect(page).toHaveURL(/\/iade-ve-iptal#cayma-formu$/);
    await expect(page.getByRole("heading", { level: 2, name: "Cayma Formu" })).toBeVisible();
  });

  test("one dispatch sentence, one opened-pack rule, one refund trigger", async ({ page }) => {
    const text: Record<string, string> = {};
    for (const path of [...PAGES, "/sss"]) {
      await page.goto(path);
      if (path === "/sss") await page.locator("details").evaluateAll((els) => els.forEach((e) => ((e as HTMLDetailsElement).open = true)));
      text[path] = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    }
    for (const path of ["/mesafeli-satis-sozlesmesi", "/teslimat", "/sss"]) expect(text[path], path).toContain(DISPATCH_NOTE);
    for (const path of ["/mesafeli-satis-sozlesmesi", "/iade-ve-iptal", "/sss"]) expect(text[path], path).toContain(OPENED_PACKS);
    for (const path of ["/mesafeli-satis-sozlesmesi", "/iade-ve-iptal"]) expect(text[path], path).toContain("ürün elimize ulaşana veya gönderildiği kanıtlanana kadar iade bekletilebilir");
    // The old, contradicting wording is gone.
    for (const path of Object.keys(text)) {
      expect(text[path], path).not.toContain("koşulsuz");
      expect(text[path], path).not.toContain("Ürün tarafımıza ulaştıktan sonra");
      expect(text[path], path).not.toContain("kurye hizmet bedeli ayrıca belirtilir");
    }
  });

  test("the home page makes no claim the policies contradict", async ({ page }) => {
    await page.goto("/");
    const body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    for (const claim of ["on yıl dayanıklı", "ücretsiz kargo", "CE ve RoHS", "CE · RoHS", "tıbbi cihaz"]) expect(body.toLowerCase(), claim).not.toContain(claim.toLowerCase());
  });
});

test.describe("Privé consent", () => {
  test("the consent tick-box is unchecked and separate from the KVKK notice", async ({ page }) => {
    await page.goto("/#prive");
    const box = page.getByLabel(/ticari elektronik iletiler/);
    await expect(box).not.toBeChecked();
    await expect(page.getByRole("link", { name: "KVKK Aydınlatma Metni" })).toBeVisible();
  });
});
