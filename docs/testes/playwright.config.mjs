import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "interface.spec.mjs",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5501",
    headless: true,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node ../../codigo/servidor.mjs",
    url: "http://127.0.0.1:5501",
    env: { PORT: "5501" },
    reuseExistingServer: false,
  },
});
