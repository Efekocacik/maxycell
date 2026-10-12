import { describe, expect, it } from "vitest";
import { guardRequest, isBot, rateLimited } from "@/lib/security";

const req = (init: { method?: string; headers?: Record<string, string> } = {}) =>
  new Request("https://www.maxycell.com.tr/api/orders", { method: init.method ?? "POST", headers: { host: "www.maxycell.com.tr", ...init.headers } });

describe("security guard", () => {
  it("lets same-origin and non-browser requests through", () => {
    expect(guardRequest(req({ headers: { origin: "https://www.maxycell.com.tr" } }), { scope: "t1", limit: 5 })).toBeNull();
    expect(guardRequest(req(), { scope: "t2", limit: 5 })).toBeNull();
  });
  it("rejects cross-site posts", async () => {
    const res = guardRequest(req({ headers: { origin: "https://evil.example" } }), { scope: "t3", limit: 5 });
    expect(res?.status).toBe(403);
    const viaReferer = guardRequest(req({ headers: { referer: "https://evil.example/page" } }), { scope: "t3b", limit: 5 });
    expect(viaReferer?.status).toBe(403);
  });
  it("caps payload size", () => {
    const res = guardRequest(req({ headers: { "content-length": "999999" } }), { scope: "t4", limit: 5 });
    expect(res?.status).toBe(413);
  });
  it("rate limits per ip and scope", () => {
    for (let i = 0; i < 3; i++) expect(rateLimited("t5:1.2.3.4", 3, 60_000)).toBe(false);
    expect(rateLimited("t5:1.2.3.4", 3, 60_000)).toBe(true);
    expect(rateLimited("t5:5.6.7.8", 3, 60_000)).toBe(false);
    expect(rateLimited("other:1.2.3.4", 3, 60_000)).toBe(false);
    const limited = guardRequest(req({ headers: { "x-forwarded-for": "9.9.9.9" } }), { scope: "t6", limit: 1 });
    expect(limited).toBeNull();
    const second = guardRequest(req({ headers: { "x-forwarded-for": "9.9.9.9" } }), { scope: "t6", limit: 1 });
    expect(second?.status).toBe(429);
  });
  it("detects honeypot submissions", () => {
    expect(isBot({ website: "http://spam.example" })).toBe(true);
    expect(isBot({ website: "" })).toBe(false);
    expect(isBot({ email: "a@b.c" })).toBe(false);
    expect(isBot(null)).toBe(false);
  });
});
