import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { hashPassword } from "@/lib/adminPassword";

// The write probe would create the repo's own .data when DATA_DIR is unset; whether the log is writable is not what is tested here.
vi.mock("@/lib/orderLog", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/orderLog")>()), orderLogWritable: async () => true }));

const HEALTH_TOKEN = "5b9e2c71d04a8f63e1c7b2d95a0f4e38c6d1b7a2e9f05c48";
const owner = {
  ADMIN_USERS: `baba@example.com:${hashPassword("Kz8-vq2!mRt7wp")}`,
  ADMIN_SESSION_SECRET: "e2b7c4a91f0d3856b2a7e4c1d9f03b6a8c5e2d7f1a4b9c06",
};
/** A folder name that would identify the hosting account if it ever leaked into the report. */
const dataDir = mkdtempSync(path.join(os.tmpdir(), "mxc-health-kullanici-"));

let ip = 0;
/** The protected report, read with a fresh module graph so env.ts sees exactly `vars`. */
async function report(vars: Record<string, string>) {
  // Everything that would reach a store, a payment provider or Sentos stays off; the catalog comes from the bundle.
  const base = { HEALTH_TOKEN, WOO_URL: "", WOO_CONSUMER_KEY: "", WOO_CONSUMER_SECRET: "", WOO_ADMIN_KEY: "", WOO_ADMIN_SECRET: "", IYZICO_API_KEY: "", IYZICO_SECRET_KEY: "", SENTOS_URL: "", SENTOS_API_KEY: "", SENTOS_API_SECRET: "", SENTOS_ORDER_PUSH: "", ADMIN_USERS: "", ADMIN_SESSION_SECRET: "", DATA_DIR: "", VERCEL_ENV: "" };
  for (const [k, v] of Object.entries({ ...base, ...vars })) vi.stubEnv(k, v);
  vi.resetModules();
  const { GET } = await import("@/app/api/health/route");
  const res = await GET(new Request("https://www.maxycell.com.tr/api/health", { headers: { authorization: `Bearer ${HEALTH_TOKEN}`, "x-forwarded-for": `198.51.100.${++ip}` } }));
  const text = await res.text();
  return { status: res.status, text, body: JSON.parse(text) as { admin: { enabled: boolean; dataDirCustom: boolean }; warnings: string[] } };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});
afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe("/api/health owner-screen block", () => {
  it("says whether DATA_DIR is a folder of its own, as a yes/no and never the path", async () => {
    const custom = await report({ ...owner, DATA_DIR: dataDir });
    expect(custom.body.admin).toMatchObject({ enabled: true, dataDirCustom: true });
    expect(custom.text).not.toContain(dataDir);
    expect(custom.text).not.toContain("mxc-health-kullanici");

    const fallback = await report(owner);
    expect(fallback.body.admin).toMatchObject({ enabled: true, dataDirCustom: false });
    expect(fallback.text).not.toContain(path.join(process.cwd(), ".data"));
  }, 30_000);

  it("lists a missing DATA_DIR as an error on the live site while the owner screen is on, and only then", async () => {
    // VERCEL_ENV=production is one of the two ways env.ts recognises the live site (no store here, hence 503; the token still opens the report).
    const dataDirLines = (r: Awaited<ReturnType<typeof report>>) => r.body.warnings.filter((w) => w.includes(" · DATA_DIR: "));

    const live = await report({ ...owner, VERCEL_ENV: "production" });
    expect(dataDirLines(live)).toHaveLength(1);
    expect(dataDirLines(live)[0]).toMatch(/^HATA · DATA_DIR: Yönetim ekranı \(ADMIN_USERS\) açık ama DATA_DIR yok/);
    expect(live.body.admin.dataDirCustom).toBe(false);

    expect(dataDirLines(await report({ ...owner, VERCEL_ENV: "production", DATA_DIR: dataDir }))).toEqual([]);
    expect(dataDirLines(await report(owner))).toEqual([]); // local: .data is the intended place
  }, 30_000);
});
