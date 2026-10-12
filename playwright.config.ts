import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3117);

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
    env: { WOO_URL: "", WOO_CONSUMER_KEY: "", WOO_CONSUMER_SECRET: "", IYZICO_API_KEY: "", IYZICO_SECRET_KEY: "", IYZICO_SIMULATE: "1" },
  },
});
