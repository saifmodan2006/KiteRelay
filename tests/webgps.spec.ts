import { test, expect, type Page } from "@playwright/test";
import { signIn } from "./signIn";

const start = async (page: Page) => {
  await page.goto("/#Operations");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Start sharing" }).click();
  await expect(page.locator(".gpsReadout")).toContainText("23.053, 72.537", {
    timeout: 10000,
  });
};
test.use({
  viewport: { width: 390, height: 844 },
  geolocation: { latitude: 23.05318, longitude: 72.5371, accuracy: 15 },
  permissions: ["geolocation"],
});
test.afterEach(async ({ page }) => {
  await page.context().setOffline(false);
  await page.request.post("/api/logout");
});

test("browser wake lock, loss of visibility, paused dispatcher and automatic recovery", async ({
  page,
  context,
  browser,
}) => {
  await signIn(page, "asha");
  let grants = 0;
  page.on("request", (req) => {
    if (req.url().endsWith("/api/consent")) grants++;
  });
  await page.addInitScript(() => {
    const el = () => document.documentElement;
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async (type: string) => {
          if (type !== "screen") throw Error();
          el().dataset.held = "yes";
          const sentinel = Object.assign(new EventTarget(), {
            released: false,
            async release() {
              this.released = true;
              el().dataset.held = "no";
              this.dispatchEvent(new Event("release"));
            },
          });
          window.addEventListener("test-release", () => sentinel.release(), {
            once: true,
          });
          return sentinel;
        },
      },
    });
  });
  const desk = await browser.newPage();
  try {
    await signIn(desk, "dispatcher");
    await desk.goto("/#Operations");
    await expect(desk.locator(".connection b")).toHaveText("Live");
    await page.goto("/#Operations");
    await expect(page.getByRole("checkbox")).not.toBeChecked();
    expect(grants).toBe(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-held", "yes");
    await start(page);
    await expect(page.getByText("Screen kept awake")).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("test-release")));
    await expect(page.getByText("Screen wake lock released")).toBeVisible();
    await page.getByText("Retry wake lock").click();
    await expect(page.locator("html")).toHaveAttribute("data-held", "yes");
    await desk.locator(".gpsBadge").click();
    const visibility = async (state: string) =>
      page.evaluate((state) => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: state,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }, state);
    await visibility("hidden");
    await expect(page.locator("html")).toHaveAttribute("data-held", "no");
    await expect(desk.locator(".gpsWarning")).toContainText("Last known", {
      timeout: 10000,
    });
    await expect(desk.locator(".gpsWarning")).toContainText("23.053, 72.537");
    await expect(desk.locator(".gpsBadge")).toHaveCount(0);
    await expect(page.locator(".gpsReadout time")).toHaveAttribute(
      "datetime",
      /T/,
    );
    await context.setGeolocation({
      latitude: 23.0612,
      longitude: 72.54112,
      accuracy: 13,
    });
    await visibility("visible");
    await expect(page.locator("html")).toHaveAttribute("data-held", "yes");
    await expect(page.locator(".gpsReadout")).toContainText("23.061, 72.541", {
      timeout: 13000,
    });
    await expect(desk.locator(".detailbox")).toContainText("23.061, 72.541", {
      timeout: 13000,
    });
    await expect(desk.locator(".gpsWarning")).toHaveCount(0);
    await context.setOffline(true);
    await expect(page.locator(".gpsWarning")).toContainText("Offline");
    await expect(page.locator(".gpsReadout")).toContainText("Last known");
    await context.setGeolocation({
      latitude: 23.0721,
      longitude: 72.5521,
      accuracy: 14,
    });
    await context.setOffline(false);
    await expect(page.locator(".gpsReadout")).toContainText("23.072, 72.552", {
      timeout: 15000,
    });
    await expect(desk.locator(".detailbox")).toContainText("23.072, 72.552", {
      timeout: 12000,
    });
    expect(grants).toBe(1);
    await page.getByText("Stop sharing").click();
    await expect(page.locator("html")).toHaveAttribute("data-held", "no");
    await expect(page.locator(".gpsReadout")).toHaveCount(0);
    await expect(desk.locator(".gpsBadge")).toHaveCount(0, { timeout: 10000 });
    await visibility("hidden");
    await visibility("visible");
    await expect(page.getByRole("checkbox")).not.toBeChecked();
    expect(grants).toBe(1);
  } finally {
    await desk.close();
  }
});

test("wake lock unavailable, failed upload, retry with a new fix, permission revoked", async ({
  page,
  context,
}) => {
  await signIn(page, "dev");
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "wakeLock", { value: undefined }),
  );
  let total = 0;
  await page.route("**/api/position", (route) =>
    ++total === 2 ? route.fulfill({ status: 503 }) : route.continue(),
  );
  await start(page);
  await expect(page.getByText("Screen wake lock unavailable")).toBeVisible();
  await page.waitForTimeout(5100);
  await context.setGeolocation({
    latitude: 23.0612,
    longitude: 72.54112,
    accuracy: 18,
  });
  await expect(page.locator(".gpsWarning")).toContainText("Upload interrupted");
  await expect(page.locator(".gpsReadout")).toContainText("23.053, 72.537");
  await page.waitForTimeout(4200);
  await context.setGeolocation({
    latitude: 23.0662,
    longitude: 72.54712,
    accuracy: 10,
  });
  await expect(page.locator(".gpsReadout")).toContainText("23.066, 72.547", {
    timeout: 10000,
  });
  await context.clearPermissions();
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await expect(page.locator(".gpsReadout")).toHaveCount(0);
  await expect(page.getByText("Start sharing")).toBeDisabled();
});

test("screen wake lock on Chromium and expired coordinates while offline", async ({
  page,
  context,
}) => {
  await signIn(page, "asha");
  await page.clock.install();
  await start(page);
  // Playwright denies unlisted permissions. Check denial before granting the real Chromium API.
  await expect(page.getByText("Screen wake lock unavailable")).toBeVisible();
  await context.grantPermissions(["geolocation", "screen-wake-lock"]);
  await page.getByText("Retry wake lock").click();
  await expect(page.getByText("Screen kept awake")).toBeVisible();
  await page.getByText("Turn off wake lock").click();
  await expect(page.getByText("Screen wake lock off")).toBeVisible();
  await page.getByText("Keep screen awake", { exact: true }).click();
  await expect(page.getByText("Screen kept awake")).toBeVisible();
  await context.setOffline(true);
  await expect(page.locator(".gpsReadout")).toContainText("Last known");
  await page.clock.fastForward(125000);
  await expect(page.locator(".gpsReadout")).toContainText(
    "Last location expired",
  );
  await expect(page.locator(".fieldDesk")).not.toContainText("23.053, 72.537");
  await page.clock.fastForward(3600000);
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await expect(page.locator(".gpsWarning")).toContainText("Consent expired");
  await context.setOffline(false);
  await expect(page.getByText("Start sharing")).toBeDisabled();
});
