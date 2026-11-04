import { afterEach, describe, expect, it, vi } from "vitest";
import { CONSENT_VERSION, LEGAL_LAST_UPDATED, OPENED_PACK_RULE, REFUND_RULE, COMPLAINT_ROUTE } from "@/lib/legalCopy";
import { COD_FEE, COD_FEE_NOTE, DISPATCH_LIMIT, DISPATCH_NOTE, FREE_SHIPPING_THRESHOLD, PAYMENT_METHODS, SHIPPING_FEE, SHIPPING_FEE_NOTE } from "@/lib/shipping";
import { formatPrice } from "@/lib/format";
import { isLiveBuild, missingCompanyVars } from "@/data/company";

describe("legal text constants", () => {
  it("the last-updated date and the consent version are the same day", () => {
    const [y, m, d] = CONSENT_VERSION.split("-").map(Number);
    const months = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
    expect(LEGAL_LAST_UPDATED).toBe(`${d} ${months[m - 1]} ${y}`);
  });

  it("the shared rules carry no threshold, no 'koşulsuz', and the refund trigger waits for the goods", () => {
    expect(COMPLAINT_ROUTE).not.toMatch(/\d{2,}\s*(TL|₺)|₺/);
    // the exclusion is tied to the regulation and hedged ("kalabilir"); used packs are a value-loss matter, never a flat refusal
    expect(OPENED_PACK_RULE).toContain("cayma hakkı kapsamı dışında kalabilir");
    expect(OPENED_PACK_RULE).toContain("değer kaybından");
    expect(OPENED_PACK_RULE).not.toMatch(/koşulsuz|iade alınmaz/);
    expect(REFUND_RULE).toContain("14 gün");
    expect(REFUND_RULE).toContain("ürün elimize ulaşana veya gönderildiği kanıtlanana kadar iade bekletilebilir");
  });

  it("the dispatch promise is conditional and keeps 3 working days as the outer limit", () => {
    expect(DISPATCH_NOTE).toMatch(/Stoktaki/);
    expect(DISPATCH_NOTE).toMatch(/15:00/);
    expect(DISPATCH_NOTE).not.toMatch(/en geç ertesi gün/i);
    expect(DISPATCH_LIMIT).toContain("en geç 3 iş günü");
  });

  it("the fee sentences follow the numbers", () => {
    expect(COD_FEE_NOTE).toBe(COD_FEE > 0 ? `Kapıda ödemede ${formatPrice(COD_FEE)} kurye hizmet bedeli eklenir.` : "Kapıda ödemede ek hizmet bedeli alınmaz.");
    expect(SHIPPING_FEE_NOTE).toContain(formatPrice(SHIPPING_FEE));
    if (FREE_SHIPPING_THRESHOLD > 0) expect(SHIPPING_FEE_NOTE).toContain(formatPrice(FREE_SHIPPING_THRESHOLD));
  });

  it("the card option promises neither installments nor a payment brand", () => {
    const card = PAYMENT_METHODS.find((m) => m.id === "card")!;
    expect(card.description).not.toMatch(/taksit|iyzico/i);
  });
});

describe("company data on a live build", () => {
  const complete = { COMPANY_LEGAL_NAME: "x", COMPANY_TAX_OFFICE: "x", COMPANY_TAX_NO: "x", COMPANY_MERSIS: "x", COMPANY_ADDRESS: "x", COMPANY_EMAIL: "x", COMPANY_PHONE: "x" };
  const build = { NEXT_PHASE: "phase-production-build" };

  it("is live only for a production build with a real https host", () => {
    expect(isLiveBuild(build, "https://www.maxycell.com.tr")).toBe(true);
    expect(isLiveBuild({}, "https://www.maxycell.com.tr")).toBe(false); // dev server / unit tests / running server
    expect(isLiveBuild({ NEXT_PHASE: "phase-production-server" }, "https://www.maxycell.com.tr")).toBe(false);
    expect(isLiveBuild(build, undefined)).toBe(false);
    for (const local of ["http://localhost:3117", "https://localhost", "http://127.0.0.1:3000", "http://www.maxycell.com.tr", "https://shop.localhost", "https://x.test", "not a url"]) expect(isLiveBuild(build, local), local).toBe(false);
  });

  it("names every required company variable that is missing (KEP and WhatsApp stay optional)", () => {
    expect(missingCompanyVars(complete)).toEqual([]);
    expect(missingCompanyVars({})).toEqual(["COMPANY_LEGAL_NAME", "COMPANY_TAX_OFFICE", "COMPANY_TAX_NO", "COMPANY_MERSIS", "COMPANY_ADDRESS", "COMPANY_EMAIL", "COMPANY_PHONE"]);
    expect(missingCompanyVars({ ...complete, COMPANY_EMAIL: "  " })).toEqual(["COMPANY_EMAIL"]);
  });

  describe("module load", () => {
    const saved = { ...process.env };
    afterEach(() => {
      process.env = { ...saved };
      vi.resetModules();
    });
    const load = async (env: Record<string, string | undefined>) => {
      vi.resetModules();
      for (const k of Object.keys(process.env)) if (k.startsWith("COMPANY_")) delete process.env[k];
      Object.assign(process.env, env);
      for (const [k, v] of Object.entries(env)) if (v === undefined) delete process.env[k];
      return import("@/data/company");
    };

    it("stops a live build that lacks company data, and says which variables", async () => {
      await expect(load({ NEXT_PHASE: "phase-production-build", NEXT_PUBLIC_SITE_URL: "https://www.maxycell.com.tr", COMPANY_LEGAL_NAME: "Örnek Ltd.", COMPANY_PHONE: "0 555 000 00 00" })).rejects.toThrow(/COMPANY_TAX_OFFICE, COMPANY_TAX_NO, COMPANY_MERSIS, COMPANY_ADDRESS, COMPANY_EMAIL/);
    });

    it("builds a live site with complete data, and keeps placeholders for localhost builds and dev", async () => {
      const live = await load({ NEXT_PHASE: "phase-production-build", NEXT_PUBLIC_SITE_URL: "https://www.maxycell.com.tr", ...complete });
      expect(live.companyIsPlaceholder).toBe(false);
      expect(live.company.email).toBe("x");
      expect(live.company.kep).toBe("");
      expect(live.sellerRows.map((r) => r.label)).not.toContain("KEP adresi");
      expect(live.sellerLine).toBe("x, VKN x");

      const local = await load({ NEXT_PHASE: "phase-production-build", NEXT_PUBLIC_SITE_URL: "http://localhost:3117" });
      expect(local.companyIsPlaceholder).toBe(true);
      expect(local.sellerLine).toBeNull();
      expect(local.company.email.startsWith("[")).toBe(true); // no invented address
      expect(local.isRealValue(local.company.email)).toBe(false);
    });

    it("lists KEP only when the company has one", async () => {
      const withKep = await load({ NEXT_PUBLIC_SITE_URL: "https://www.maxycell.com.tr", ...complete, COMPANY_KEP: "firma@hs01.kep.tr" });
      expect(withKep.sellerRows.at(-1)).toEqual({ label: "KEP adresi", value: "firma@hs01.kep.tr" });
    });
  });
});
