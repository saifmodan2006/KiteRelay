import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
process.env.KR_TEST_PASSWORD ??= randomUUID();
export default defineConfig({
  testMatch: [
    "flow.spec.ts",
    "geo.spec.ts",
    "roles.spec.ts",
    "mobile.spec.ts",
    "webgps.spec.ts",
  ],
  testDir: "tests",
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: "http://127.0.0.1:4181",
    viewport: { width: 1366, height: 768 },
    screenshot: "only-on-failure",
    video: process.env.RECORD ? "on" : "off",
  },
  webServer: [
    {
      command: "python -m tests.browser_server",
      url: "http://127.0.0.1:8045/api/health",
    },
    {
      command:
        "npm exec vite -- preview --bypass-lock --port 4181 --host 127.0.0.1 --strictPort",
      env: { TEST_API: "1" },
      url: "http://127.0.0.1:4181",
    },
  ],
});
