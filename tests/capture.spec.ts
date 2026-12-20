import { test } from "@playwright/test";
import { execFileSync } from "node:child_process";
test("capture demo", async () => {
  execFileSync(process.execPath, ["record.mjs"], { stdio: "inherit" });
});
