import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testIgnore: process.env.HOMAMRU_EMPTY_ASSETS ? "**/browser/**" : "**/browser-empty/**",
  fullyParallel: true,
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5279/demo/",
    browserName: "chromium",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
    trace: "retain-on-failure",
  },
  webServer: {
    command:
      "node packages/client/node_modules/vite/bin/vite.js preview packages/client --host 127.0.0.1 --port 5279 --strictPort --base /demo/",
    url: "http://127.0.0.1:5279/demo/",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
