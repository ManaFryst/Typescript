import { defineConfig } from "@playwright/test";
const port = Number(process.env.TYPESET_TEST_PORT || 1420);
export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1280, height: 820 },
    launchOptions: { executablePath: process.env.TYPESET_TEST_BROWSER },
  },
  webServer: {
    command: `npm run dev -- --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
  },
});
