import { describe, expect, it } from "vitest";
import { safeEqual, signToken, verifyToken } from "@/lib/signed";
import { checkEnv, hasErrors } from "@/lib/envRules";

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
    COMPANY_LEGAL_NAME: "x", COMPANY_TAX_OFFICE: "x", COMPANY_TAX_NO: "x", COMPANY_ADDRESS: "x", COMPANY_PHONE: "x",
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
