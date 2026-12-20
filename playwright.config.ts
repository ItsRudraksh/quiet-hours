import { defineConfig } from "@playwright/test";

const isWindows = process.platform === "win32";
const isCI = process.env.CI === "true";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 120_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:4173",
    ...(!isCI && isWindows ? { channel: "msedge" as const } : {}),
    headless: true,
    viewport: { width: 1280, height: 720 },
    screenshot: "only-on-failure",
  },
  webServer: {
    command: isWindows ? "npm.cmd run preview" : "npm run preview",
    url: "http://localhost:4173",
    reuseExistingServer: !isCI,
    timeout: 30_000,
  },
});
