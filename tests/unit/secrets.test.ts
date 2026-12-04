import { describe, expect, it } from "vitest";
import { safeEqual, signToken, verifyToken } from "@/lib/signed";
import { COMPANY_REQUIRED, checkEnv, hasErrors } from "@/lib/envRules";
import { missingCompanyVars } from "@/data/company";

const SECRET = "9f3c1ab2e47d58606b7cf4d1a2e9830b5c46d7e18f0a2b3c4d5e6f708192a3b4";

describe("signed tokens (order confirmation cookie)", () => {
  it("round-trips a payload for the id it was minted for", () => {
    const token = signToken({ id: "MXC1001", total: 129.9 }, SECRET, "MXC1001", 60);
    expect(verifyToken<{ id: string }>(token, SECRET, "MXC1001")?.id).toBe("MXC1001");
  });

  it("rejects a token replayed for another order id", () => {
    const token = signToken({ id: "MXC1001" }, SECRET, "MXC1001", 60);
    expect(verifyToken(token, SECRET, "MXC1002")).toBeUndefined();
  });

  it("rejects a token signed with a different secret", () => {
    const token = signToken({ id: "MXC1001" }, "another-secret-another-secret-123456", "MXC1001", 60);
    expect(verifyToken(token, SECRET, "MXC1001")).toBeUndefined();
  });

  it("rejects an edited payload, even with the original signature", () => {
    const token = signToken({ id: "MXC1001", total: 500 }, SECRET, "MXC1001", 60);
    const [body, tag] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ p: { id: "MXC1001", total: 1 }, exp: JSON.parse(Buffer.from(body, "base64url").toString()).exp })).toString("base64url");
    expect(verifyToken(`${forged}.${tag}`, SECRET, "MXC1001")).toBeUndefined();
  });

  it("rejects expired, malformed and legacy unsigned values", () => {
    const now = Date.now();
    const token = signToken({ id: "MXC1001" }, SECRET, "MXC1001", 10, now);
    expect(verifyToken(token, SECRET, "MXC1001", now + 5_000)).toBeDefined();
    expect(verifyToken(token, SECRET, "MXC1001", now + 11_000)).toBeUndefined();
    expect(verifyToken("", SECRET, "MXC1001")).toBeUndefined();
    expect(verifyToken(undefined, SECRET, "MXC1001")).toBeUndefined();
    expect(verifyToken("a.b.c", SECRET, "MXC1001")).toBeUndefined();
    // the old cookie format: base64url(JSON order) with no signature
    expect(verifyToken(Buffer.from(JSON.stringify({ id: "MXC1001" })).toString("base64url"), SECRET, "MXC1001")).toBeUndefined();
  });

  it("compares bearer tokens in constant time and never matches empty values", () => {
    expect(safeEqual("abc123", "abc123")).toBe(true);
    expect(safeEqual("abc123", "abc124")).toBe(false);
    expect(safeEqual("", "")).toBe(false);
    expect(safeEqual(null, "x")).toBe(false);
    expect(safeEqual("short", "a-much-longer-token")).toBe(false);
  });
});

describe("environment rules", () => {
  const good = {
    WOO_URL: "https://shop.example",
    NEXT_PUBLIC_SITE_URL: "https://www.maxycell.com.tr",
    ORDER_COOKIE_SECRET: SECRET,
    HEALTH_TOKEN: "7a1c9e03b5d24f68a0c3e5719b2d4f60a8c1e3b5d7f92046",
    MEMBERSHIP_WEBHOOK_URL: "https://hooks.example.com/abc",
    COMPANY_LEGAL_NAME: "x", COMPANY_TAX_OFFICE: "x", COMPANY_TAX_NO: "x", COMPANY_MERSIS: "x", COMPANY_ADDRESS: "x", COMPANY_EMAIL: "info@example.com", COMPANY_PHONE: "x",
  };
  const keysOf = (issues: ReturnType<typeof checkEnv>, level?: "error" | "warn") => issues.filter((i) => !level || i.level === level).map((i) => i.key);

  it("accepts a complete live configuration", () => {
    expect(checkEnv(good, { production: true })).toEqual([]);
  });

  it("requires a cookie secret on the live site but not locally", () => {
    const { ORDER_COOKIE_SECRET: _omit, ...rest } = good;
    void _omit;
    expect(keysOf(checkEnv(rest, { production: true }), "error")).toContain("ORDER_COOKIE_SECRET");
    expect(keysOf(checkEnv(rest, { production: false }))).not.toContain("ORDER_COOKIE_SECRET");
    expect(keysOf(checkEnv({ ...good, ORDER_COOKIE_SECRET: "short" }, { production: true }), "error")).toContain("ORDER_COOKIE_SECRET");
  });

  it("flags secrets exposed through NEXT_PUBLIC_ names", () => {
    const issues = checkEnv({ ...good, NEXT_PUBLIC_IYZICO_SECRET_KEY: "sandbox-abc" }, { production: false });
    expect(keysOf(issues, "error")).toContain("NEXT_PUBLIC_IYZICO_SECRET_KEY");
  });

  it("catches half-configured integrations", () => {
    expect(keysOf(checkEnv({ ...good, WOO_URL: "https://shop.example.com", WOO_CONSUMER_KEY: "ck_x" }, { production: true }), "error")).toContain("WOO_CONSUMER_KEY");
    expect(keysOf(checkEnv({ ...good, IYZICO_API_KEY: "k" }, { production: true }), "error")).toContain("IYZICO_API_KEY");
    expect(keysOf(checkEnv({ ...good, WOO_URL: "http://shop.example.com" }, { production: true }), "error")).toContain("WOO_URL");
  });

  it("requires REST keys when iyzico settles orders in a remote store", () => {
    const issues = checkEnv({ ...good, WOO_URL: "https://shop.example.com", IYZICO_API_KEY: "sandbox-a", IYZICO_SECRET_KEY: "sandbox-b" }, { production: false });
    expect(hasErrors(issues)).toBe(true);
    expect(keysOf(issues, "error")).toContain("WOO_CONSUMER_KEY");
  });

  it("refuses to mix sandbox keys with the live host, and live keys with the sandbox host", () => {
    const sandboxOnLive = checkEnv({ ...good, IYZICO_API_KEY: "sandbox-a", IYZICO_SECRET_KEY: "sandbox-b", IYZICO_BASE_URL: "https://api.iyzipay.com" }, { production: true });
    expect(keysOf(sandboxOnLive, "error")).toContain("IYZICO_API_KEY");
    const liveOnSandbox = checkEnv({ ...good, IYZICO_API_KEY: "abc", IYZICO_SECRET_KEY: "def" }, { production: true });
    expect(keysOf(liveOnSandbox, "error")).toContain("IYZICO_BASE_URL");
  });

  it("makes a sandbox key on the live site an error unless the owner opts in knowingly", () => {
    const sandboxOnLive = { ...good, IYZICO_API_KEY: "sandbox-a", IYZICO_SECRET_KEY: "sandbox-b" };
    expect(keysOf(checkEnv(sandboxOnLive, { production: true }), "error")).toContain("IYZICO_BASE_URL");
    const optedIn = checkEnv({ ...sandboxOnLive, IYZICO_ALLOW_SANDBOX_ON_LIVE: "1" }, { production: true });
    expect(keysOf(optedIn, "error")).not.toContain("IYZICO_BASE_URL");
    expect(keysOf(optedIn, "warn")).toContain("IYZICO_ALLOW_SANDBOX_ON_LIVE");
    // locally a sandbox key is simply normal
    expect(keysOf(checkEnv({ ...sandboxOnLive, WOO_CONSUMER_KEY: "ck_a", WOO_CONSUMER_SECRET: "cs_b" }, { production: false }), "error")).not.toContain("IYZICO_BASE_URL");
    expect(keysOf(checkEnv({ ...good, IYZICO_ALLOW_SANDBOX_ON_LIVE: "yes" }, { production: false }), "error")).toContain("IYZICO_ALLOW_SANDBOX_ON_LIVE");
  });

  it("closes the on-site card form on the live site", () => {
    expect(keysOf(checkEnv({ ...good, IYZICO_CHECKOUT: "onsite" }, { production: true }), "error")).toContain("IYZICO_CHECKOUT");
    expect(keysOf(checkEnv({ ...good, IYZICO_CHECKOUT: "onsite" }, { production: false }), "warn")).toContain("IYZICO_CHECKOUT");
  });

  it("checks the reconcile token and reminds live card shops to set one", () => {
    const keys = { ...good, WOO_CONSUMER_KEY: "ck_a", WOO_CONSUMER_SECRET: "cs_b", IYZICO_API_KEY: "live-a", IYZICO_SECRET_KEY: "live-b", IYZICO_BASE_URL: "https://api.iyzipay.com" };
    const { HEALTH_TOKEN: _omit, ...noHealth } = keys;
    void _omit;
    expect(keysOf(checkEnv(noHealth, { production: true }), "warn")).toContain("RECONCILE_TOKEN");
    expect(keysOf(checkEnv(keys, { production: true }), "warn")).not.toContain("RECONCILE_TOKEN"); // HEALTH_TOKEN covers it
    expect(keysOf(checkEnv({ ...keys, RECONCILE_TOKEN: "short" }, { production: true }), "warn")).toContain("RECONCILE_TOKEN");
    expect(keysOf(checkEnv({ ...keys, RECONCILE_TOKEN: "a".repeat(40) }, { production: true }), "error")).toContain("RECONCILE_TOKEN");
    expect(keysOf(checkEnv({ ...keys, RECONCILE_TOKEN: SECRET }, { production: true }), "error")).toContain("RECONCILE_TOKEN");
    expect(keysOf(checkEnv({ ...keys, RECONCILE_TOKEN: "4d1e8b7c0a9f3256e7d1c4b8a0f93e62d5c7b1a4" }, { production: true }))).not.toContain("RECONCILE_TOKEN");
  });

  it("treats the card simulation switch as an error on the live site", () => {
    expect(keysOf(checkEnv({ ...good, IYZICO_SIMULATE: "1" }, { production: true }), "error")).toContain("IYZICO_SIMULATE");
    expect(keysOf(checkEnv({ ...good, IYZICO_SIMULATE: "1" }, { production: false }), "error")).not.toContain("IYZICO_SIMULATE");
  });

  it("checks the data folder and only warns about lost Privé leads when nothing durable is configured", () => {
    const { MEMBERSHIP_WEBHOOK_URL: _hook, ...noHook } = good;
    void _hook;
    expect(keysOf(checkEnv({ ...noHook, DATA_DIR: "relative/dir" }, { production: true }), "error")).toContain("DATA_DIR");
    expect(keysOf(checkEnv(noHook, { production: true }), "warn")).toContain("MEMBERSHIP_WEBHOOK_URL");
    expect(keysOf(checkEnv({ ...noHook, DATA_DIR: "/home/user/maxycell-data" }, { production: true }))).not.toContain("MEMBERSHIP_WEBHOOK_URL");
  });

  it("requires a data folder outside the app on the live site once the owner screen or the Sentos push keeps files", () => {
    // Without DATA_DIR the order log, audit trail and Sentos record go to <cwd>/.data = runtime/.data on cPanel, which every update deletes.
    const owner = {
      ADMIN_USERS: "baba@example.com:scrypt.16384.8.1.AAAAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
      ADMIN_SESSION_SECRET: "e2b7c4a91f0d3856b2a7e4c1d9f03b6a8c5e2d7f1a4b9c06",
    };
    const dataDirErrors = (e: Record<string, string>, production = true) => checkEnv({ ...good, ...e }, { production }).filter((i) => i.key === "DATA_DIR");

    const ownerOnly = dataDirErrors(owner);
    expect(ownerOnly.map((i) => i.level)).toEqual(["error"]);
    expect(ownerOnly[0].message).toMatch(/^Yönetim ekranı \(ADMIN_USERS\) açık/);
    expect(ownerOnly[0].message).toMatch(/DIŞINDA.*DATA_DIR=\/home\/<kullanıcı>\/maxycell-data/);
    expect(JSON.stringify(ownerOnly)).not.toContain("scrypt"); // names, never values
    expect(dataDirErrors({ SENTOS_ORDER_PUSH: "1" })[0]?.message).toMatch(/^Sentos gönderimi \(SENTOS_ORDER_PUSH=1\) açık/);
    expect(dataDirErrors({ ...owner, SENTOS_ORDER_PUSH: "1" }).map((i) => i.message.split(" açık")[0])).toEqual(["Yönetim ekranı (ADMIN_USERS) ve Sentos gönderimi (SENTOS_ORDER_PUSH=1)"]);
    expect(dataDirErrors({ ...owner, DATA_DIR: "   " }).map((i) => i.level)).toEqual(["error"]); // blank counts as unset, like env.ts

    // Satisfied by an absolute folder; a relative one gets the existing message only, not a second one.
    expect(checkEnv({ ...good, ...owner, SENTOS_ORDER_PUSH: "1", DATA_DIR: "/home/user/maxycell-data" }, { production: true }).filter((i) => i.key === "DATA_DIR")).toEqual([]);
    expect(checkEnv({ ...good, ...owner, DATA_DIR: "/home/user/maxycell-data" }, { production: true })).toEqual([]);
    expect(dataDirErrors({ ...owner, DATA_DIR: "relative/dir" }).map((i) => i.message)).toEqual(["Mutlak klasör yolu olmalı, örn. /home/kullanici/maxycell-data"]);

    // Off switches, an empty ADMIN_USERS and local development need nothing.
    expect(dataDirErrors({ SENTOS_ORDER_PUSH: "0" })).toEqual([]);
    expect(dataDirErrors({ ADMIN_USERS: "  " })).toEqual([]);
    expect(dataDirErrors({ ...owner, SENTOS_ORDER_PUSH: "1" }, false)).toEqual([]);
    expect(hasErrors(checkEnv({ ...good, ...owner }, { production: false }))).toBe(false);
  });

  it("asks for exactly the company details a live build cannot do without", () => {
    // company.ts stops `next build` for a live address when any of these is empty; env:check and package:cpanel must name the same set first.
    expect([...COMPANY_REQUIRED].sort()).toEqual([...missingCompanyVars({})].sort());
    const { COMPANY_MERSIS: _m, COMPANY_EMAIL: _e, ...rest } = good;
    void _m;
    void _e;
    const live = checkEnv(rest, { production: true }).filter((i) => i.level === "error");
    expect(live.map((i) => i.key)).toEqual(["COMPANY_MERSIS"]);
    expect(live[0].message).toMatch(/COMPANY_MERSIS, COMPANY_EMAIL/);
    // locally the pages simply show placeholders
    expect(checkEnv(rest, { production: false }).filter((i) => i.key === "COMPANY_MERSIS").map((i) => i.level)).toEqual(["warn"]);
    expect(keysOf(checkEnv({ ...good, COMPANY_EMAIL: "not-an-address" }, { production: true }), "error")).toContain("COMPANY_EMAIL");
  });

  it("checks the optional bank details without ever blocking", () => {
    const iban = "TR33 0006 1005 1978 6457 8413 26"; // the well-known example IBAN with a valid check digit
    expect(checkEnv({ ...good, COMPANY_IBAN: iban, COMPANY_IBAN_HOLDER: "KALİEF Ltd. Şti." }, { production: true })).toEqual([]);
    expect(keysOf(checkEnv({ ...good, COMPANY_IBAN: "TR33 0006 1005 1978 6457 8413 27", COMPANY_IBAN_HOLDER: "x" }, { production: true }), "warn")).toContain("COMPANY_IBAN"); // check digit off
    expect(keysOf(checkEnv({ ...good, COMPANY_IBAN: "DE89370400440532013000" }, { production: true }), "warn")).toContain("COMPANY_IBAN");
    expect(keysOf(checkEnv({ ...good, COMPANY_IBAN: iban }, { production: true }), "warn")).toContain("COMPANY_IBAN_HOLDER");
    expect(keysOf(checkEnv({ ...good, COMPANY_BANK_NAME: "Banka" }, { production: true }), "warn")).toContain("COMPANY_IBAN");
    expect(hasErrors(checkEnv({ ...good, COMPANY_IBAN: "nonsense" }, { production: true }))).toBe(false);
  });

  it("never echoes values in its messages", () => {
    const issues = checkEnv({ ...good, ORDER_COOKIE_SECRET: "super-secret-value-that-is-too-short", IYZICO_API_KEY: "TOP-SECRET-KEY" }, { production: true });
    expect(JSON.stringify(issues)).not.toMatch(/super-secret-value|TOP-SECRET-KEY/);
  });
});

describe("live site without its store", () => {
  it("is an error, so a missing settings file is caught by env:check and /api/health", () => {
    const issues = checkEnv({ NEXT_PUBLIC_SITE_URL: "https://www.maxycell.com.tr" }, { production: true });
    expect(issues.some((i) => i.level === "error" && i.key === "WOO_URL")).toBe(true);
  });
});
