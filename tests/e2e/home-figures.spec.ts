import { expect, test } from "@playwright/test";
import { NOT_ON_STORE, products } from "../../src/data/products";
import { countModels } from "../../src/lib/packs";

// The model figure is counted from the catalogue (packs and mixed sets are not models), never typed into the copy, and
// counts what can be ordered: the test server has no store, so the models in NOT_ON_STORE (CR2016, CR1225) are "Yakında".
const MODELS = countModels(products.filter((p) => !NOT_ON_STORE.has(p.sku)));
const figures = ["10 yıl", "14 gün", String(MODELS), "81 il"];

test.describe("home figures and shop panel", () => {
  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });
    test("the figures are in the server HTML, not zeros", async ({ page }) => {
      await page.goto("/");
      const stats = page.getByRole("region", { name: "Rakamlarla Maxycell" });
      for (const f of figures) await expect(stats).toContainText(f);
      await expect(stats).not.toContainText("%0");
    });
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("shows the final figures at once and leaves the shop panel unclipped", async ({ page }) => {
      await page.goto("/");
      await page.waitForLoadState("networkidle"); // a hydration retry elsewhere on the page replaces the DOM once; let it settle
      const stats = page.getByRole("region", { name: "Rakamlarla Maxycell" });
      await stats.scrollIntoViewIfNeeded();
      await page.waitForTimeout(2200); // longer than the 1.4 s count-up that normal motion would play
      for (const f of figures) await expect(stats).toContainText(f);
      const panel = page.getByRole("region", { name: "Koleksiyon", exact: true }).locator("> div").first();
      expect((await panel.getAttribute("style")) ?? "").not.toContain("clip-path");
    });
  });

  test("normal motion counts up and ends on the final figures", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const stats = page.getByRole("region", { name: "Rakamlarla Maxycell" });
    await stats.scrollIntoViewIfNeeded();
    for (const f of figures) await expect(stats).toContainText(f, { timeout: 5000 });
  });

  test("the hero names the same model count as the figures, as a digit", async ({ page }) => {
    await page.goto("/");
    const hero = page.getByRole("region", { name: "Maxycell", exact: true });
    await expect(hero).toContainText(`${MODELS} model, üç kimya`);
    expect(await hero.innerText()).not.toMatch(/on sekiz/i);
    await expect(page.locator("main")).toContainText(`Tüm ${MODELS} model`);
  });

  test("the shop panel states the conditional dispatch promise, never 'en geç ertesi gün'", async ({ page }) => {
    await page.goto("/");
    const panel = page.getByRole("region", { name: "Koleksiyon", exact: true });
    await expect(panel).toContainText("Stoktaki ürünlerde aynı gün veya ertesi iş günü kargo");
    await expect(panel).toContainText(`${MODELS} model · 3 aile`);
    expect((await panel.innerText()).toLowerCase()).not.toContain("en geç ertesi gün");
  });
});
