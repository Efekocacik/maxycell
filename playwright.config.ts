import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3117);
// Throw-away secrets for the test server only; the specs read the same values from the environment.
const E2E_HEALTH_TOKEN = (process.env.E2E_HEALTH_TOKEN ??= "e2e-health-token-0123456789abcdef");
const E2E_COOKIE_SECRET = "e2e-order-cookie-secret-0123456789abcdef0123456789";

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
  webServer: {
    command: `npm run build && npx next start -p ${port}`,
    port,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    // The test server is a production build for localhost, so it is not "live" and may simulate card payments.
    env: { NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`, COMPANY_WHATSAPP: "+90 500 000 00 00", WOO_URL: "", WOO_CONSUMER_KEY: "", WOO_CONSUMER_SECRET: "", IYZICO_API_KEY: "", IYZICO_SECRET_KEY: "", IYZICO_SIMULATE: "1", ORDER_COOKIE_SECRET: E2E_COOKIE_SECRET, HEALTH_TOKEN: E2E_HEALTH_TOKEN },
  },
});
