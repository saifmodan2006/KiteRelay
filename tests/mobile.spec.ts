import { test, expect, devices } from "@playwright/test";
import { signIn } from "./signIn";
import { get } from "node:https";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash, X509Certificate } from "node:crypto";

test("Android volunteer HTTPS, live GPS movement, isolation and stop", async ({
  page,
  playwright,
}) => {
  const ip = (process.env.KR_MOBILE_CIDR || "127.0.0.1/32").split("/")[0];
  const root = join(
    process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
    "KiteRelay",
    "mobile",
    ip,
  );
  const origin = "https://" + ip + ":8444";
  const ca = readFileSync(join(root, "KiteRelay-Android.crt"));
  await new Promise<void>((resolve, reject) => {
    get(origin, { ca }, (r) => {
      r.resume();
      if (r.statusCode === 200) resolve();
      else reject(new Error("mobile status " + r.statusCode));
    }).on("error", reject);
  });
  const leaf = new X509Certificate(readFileSync(join(root, "server.pem")));
  const pin = createHash("sha256")
    .update(leaf.publicKey.export({ format: "der", type: "spki" }))
    .digest("base64");
  const browser = await playwright.chromium.launch({
    args: ["--ignore-certificate-errors-spki-list=" + pin],
  });
  try {
    const phone = await browser.newPage({
      ...devices["Pixel 7"],
      geolocation: { latitude: 23.054127, longitude: 72.538184, accuracy: 16 },
      permissions: ["geolocation"],
    });
    await phone.addInitScript(() => {
      const gps = navigator.geolocation;
      const original = gps.getCurrentPosition.bind(gps);
      gps.getCurrentPosition = (ok, bad, opt) => {
        document.documentElement.dataset.requestedFix = "yes";
        original(ok, bad, opt);
      };
    });
    let updates = 0;
    phone.on("response", (r) => {
      if (r.url().endsWith("/api/position") && r.ok()) updates++;
    });
    await phone.goto(origin);
    await expect(phone.getByText("Volunteer sign in")).toBeVisible();
    expect(await phone.evaluate(() => window.isSecureContext)).toBe(true);
    const post = (path: string, data: object) =>
      phone.evaluate(
        async ({ path, data }) =>
          (
            await fetch("/api/" + path, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(data),
            })
          ).status,
        { path, data },
      );
    expect(
      await post("login", { name: "dispatcher", password: "invalid" }),
    ).toBe(403);
    await phone.getByLabel("Username").fill("asha");
    await phone.getByLabel("Password").fill(process.env.KR_TEST_PASSWORD!);
    await phone.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(phone.locator(".fieldDesk")).toBeVisible();
    const cookie = (await phone.context().cookies()).find(
      (c) => c.name === "__Host-kr_field",
    );
    expect(cookie).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "Strict",
    });
    for (const path of ["state", "replay", "health"]) {
      expect(
        await phone.evaluate(
          async (path) => (await fetch("/api/" + path)).status,
          path,
        ),
      ).toBe(403);
    }
    expect(await post("command", { action: "assign" })).toBe(403);
    await signIn(page, "dispatcher");
    await page.goto("/#Operations");
    await expect(page.locator(".connection b")).toHaveText("Live");
    await expect(phone.getByText("Start sharing")).toBeDisabled();
    expect(updates).toBe(0);
    await phone.getByRole("checkbox").check();
    await phone.getByText("Start sharing").click();
    await expect(phone.locator(".fieldDesk")).toContainText("23.054, 72.538");
    expect(
      await phone.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.locator(".gpsBadge").click({ timeout: 12000 });
    await expect(page.locator(".detailbox")).toContainText("23.054, 72.538");
    await phone.waitForTimeout(5100);
    await phone.context().setGeolocation({
      latitude: 23.055256,
      longitude: 72.539191,
      accuracy: 10,
    });
    await expect(phone.locator(".fieldDesk")).toContainText("23.055, 72.539", {
      timeout: 6000,
    });
    await expect(page.locator(".detailbox")).toContainText("23.055, 72.539", {
      timeout: 12000,
    });
    // The foreground stationary refresh must get another reading before expiry.
    const initialUpdates = updates;
    // Chromium emits a new simulated fix only when the test supplies one.
    // Wait for the application's explicit foreground refresh before supplying it.
    await expect(phone.locator("html")).toHaveAttribute(
      "data-requested-fix",
      "yes",
      { timeout: 35000 },
    );
    expect(updates).toBe(initialUpdates);
    await phone.context().setGeolocation({
      latitude: 23.055256,
      longitude: 72.539191,
      accuracy: 11,
    });
    await expect(phone.locator(".fieldDesk")).toContainText("GPS ±11", {
      timeout: 9000,
    });
    await expect
      .poll(() => updates, { timeout: 9000 })
      .toBeGreaterThan(initialUpdates);
    await phone.waitForTimeout(5100);
    await phone.context().setGeolocation({
      latitude: 19.076115,
      longitude: 72.877656,
      accuracy: 18,
    });
    await expect(page.locator(".worldFix")).toContainText("19.076, 72.878", {
      timeout: 12000,
    });
    await expect(page.locator(".detailbox")).toContainText("Outside Ahmedabad");
    await phone.getByText("Stop sharing").click();
    await expect(page.locator(".worldFix")).toHaveCount(0, { timeout: 12000 });
    await expect(page.locator(".gpsBadge")).toHaveCount(0, { timeout: 12000 });
    await phone.getByText("Sign out").click();
    await expect(phone.getByText("Volunteer sign in")).toBeVisible();
  } finally {
    const field = browser.contexts()[0]?.pages()[0];
    if (field?.url().startsWith(origin + "/")) {
      await field
        .evaluate(async () => {
          await fetch("/api/logout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          });
        })
        .catch(() => {});
    }
    await browser.close();
  }
});
