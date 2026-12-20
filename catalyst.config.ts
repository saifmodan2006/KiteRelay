import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  testMatch: "catalyst.spec.ts",
  use: { baseURL: "http://127.0.0.1:8046" },
  webServer: {
    command:
      "python -m uvicorn api.catalyst_demo:app --host 127.0.0.1 --port 8046",
    url: "http://127.0.0.1:8046/api/health",
  },
});
