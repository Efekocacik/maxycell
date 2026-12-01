import { defineConfig, devices } from "@playwright/test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { hashPassword } from "./src/lib/adminPassword";
import { E2E_OZET_DIR, seedOverviewLog } from "./tests/e2e/overviewSeed";

const port = Number(process.env.E2E_PORT ?? 3117);
// Throw-away secrets for the test server only; the specs read the same values from the environment.
const E2E_HEALTH_TOKEN = (process.env.E2E_HEALTH_TOKEN ??= "e2e-health-token-0123456789abcdef");
const E2E_COOKIE_SECRET = "e2e-order-cookie-secret-0123456789abcdef0123456789";

// Owner screen (/yonetim): a throw-away account and a seeded order log in a temp DATA_DIR (tests/e2e/admin.spec.ts).
const E2E_ADMIN_EMAIL = (process.env.E2E_ADMIN_EMAIL ??= "owner@e2e.example");
const E2E_ADMIN_PASSWORD = (process.env.E2E_ADMIN_PASSWORD ??= "e2e-Owner-pass-7Qx");
const E2E_DATA_DIR = (process.env.E2E_DATA_DIR ??= path.join(os.tmpdir(), "maxycell-e2e-data"));
/** 30 orders from October 2026 (outside anything the checkout specs create): ids 90001–90030, one page + 5. */
function seedOrderLog() {
  rmSync(E2E_DATA_DIR, { recursive: true, force: true });
  mkdirSync(E2E_DATA_DIR, { recursive: true, mode: 0o700 });
  const payments = ["cod", "cod_card", "card", "bacs"] as const;
  const statuses = ["processing", "processing", "pending", "on-hold"];
  const lines = Array.from({ length: 30 }, (_, i) => {
    const n = 90001 + i;
    const p = i % 4;
    return JSON.stringify({
      v: 1, id: String(n), number: String(n), createdAt: `2026-10-${String(i + 1).padStart(2, "0")}T09:00:00.000Z`, mode: "store-api",
      payment: payments[p], status: statuses[p],
      totals: { items: 180, shipping: 120, fees: 0, total: 300 },
      lines: [{ sku: "MXC-CR2032-6", name: "Maxycell CR2032 Lityum Düğme Pil", cards: 1, pieces: 6, qty: 2, unitPrice: 90 }],
      customer: { name: i === 0 ? "Seda Örnek" : `Müşteri ${n}`, phone: `0555000${String(n).slice(-4)}`, email: `m${n}@example.com` },
      address: { line1: "Deneme Sok. 1", district: "Çankaya", city: "Ankara", note: i === 0 ? "Zile basmayın" : undefined },
    });
  });
  writeFileSync(path.join(E2E_DATA_DIR, "admin-orders.jsonl"), lines.join("\n") + "\n", { mode: 0o600 });
}
// The overview (Özet) has its own small log, dated relative to now (tests/e2e/overviewSeed.ts); the spec re-seeds it.
// The config is read again in every worker; only the main process seeds (and builds the hash).
const mainProcess = !process.env.TEST_WORKER_INDEX;
if (mainProcess) {
  seedOrderLog();
  seedOverviewLog(Date.now(), true);
}
const adminEnv: Record<string, string> = mainProcess
  ? { ADMIN_USERS: `${E2E_ADMIN_EMAIL}:${hashPassword(E2E_ADMIN_PASSWORD)}`, ADMIN_SESSION_SECRET: "e2e-admin-session-secret-9f8e7d6c5b4a39281706f5e4d3c2b1a0", DATA_DIR: E2E_DATA_DIR }
  : {};
const baseEnv: Record<string, string> = { NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`, COMPANY_WHATSAPP: "+90 500 000 00 00", WOO_URL: "", WOO_CONSUMER_KEY: "", WOO_CONSUMER_SECRET: "", WOO_ADMIN_KEY: "", WOO_ADMIN_SECRET: "", IYZICO_API_KEY: "", IYZICO_SECRET_KEY: "", IYZICO_SIMULATE: "1", ORDER_COOKIE_SECRET: E2E_COOKIE_SECRET, HEALTH_TOKEN: E2E_HEALTH_TOKEN };

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${port}`, locale: "tr-TR", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: `ADMIN_USERS= ADMIN_SESSION_SECRET= npm run build && npx next start -p ${port}`,
      port,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
      // The test server is a production build for localhost, so it is not "live" and may simulate card payments.
      // The build itself gets no owner settings (nothing at build time may need them); `next start` reads them at run time.
      env: { ...baseEnv, ...adminEnv },
    },
    {
      // The same build without ADMIN_USERS: the whole /yonetim area must not exist. Started after the first server
      // (web servers start one after another), so the build is finished.
      command: `npx next start -p ${port + 1}`,
      port: port + 1,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { ...baseEnv, NEXT_PUBLIC_SITE_URL: `http://localhost:${port + 1}`, ADMIN_USERS: "", ADMIN_SESSION_SECRET: "", DATA_DIR: path.join(os.tmpdir(), "maxycell-e2e-data-off") },
    },
    {
      // The same build with the owner screen on and its own small order log (seedOverviewLog): the overview's figures.
      command: `npx next start -p ${port + 2}`,
      port: port + 2,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { ...baseEnv, ...adminEnv, NEXT_PUBLIC_SITE_URL: `http://localhost:${port + 2}`, ...(mainProcess ? { DATA_DIR: E2E_OZET_DIR } : {}) },
    },
  ],
});
