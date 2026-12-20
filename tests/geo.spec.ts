import { signIn } from "./signIn";
test.beforeEach(async ({ page }) => signIn(page));
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const board = async (p: Page) => (await p.request.get("/api/state")).json();
test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });
test("synchronized comparison, isolation, what-if, replay and offline playback", async ({
  page: p,
  context,
}) => {
  const before = await board(p);
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/#Geographical%20lab");
  await expect(p.locator(".maplibregl-canvas")).toHaveCount(2);
  await expect(p.locator(".diff")).toContainText("1 → 2");
  await button(p, "Zoom in").first().click();
  await expect
    .poll(async () => {
      const xs = await p
        .locator(".pin-case[title^=B2]")
        .evaluateAll((els) => els.map((e) => (e as HTMLElement).style.left));
      return xs.length === 2 && xs[0] === xs[1];
    })
    .toBeTruthy();
  await p.locator(".geoPair .quick button").nth(1).click();
  await expect(p.locator(".pin-case.chosen[title^=B2]")).toHaveCount(2);
  await p.getByLabel("Scenario", { exact: true }).selectOption("3");
  await expect(p.locator(".diff")).toContainText("1 → 1");
  await button(p, "Reset scenario").click();
  await p.locator(".studio details summary").click();
  await button(p, "Add incident").click();
  await expect(p.locator(".geoPair header b").last()).toHaveText("2 / 3");
  await p.locator(".studio details summary").click();
  for (const width of [320, 390, 768, 1024, 1366, 1440, 1920]) {
    await p.setViewportSize({ width, height: 900 });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  const issues = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(issues.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await p.reload();
  await expect(p.locator(".diff")).toContainText("1 → 2");
  await expect(p.locator(".pin")).not.toHaveCount(0);
  await button(p, "Run Rescue Simulation").click();
  await button(p, "Pause").click();
  await button(p, "Skip").click();
  await expect(p.locator(".presentation .impact")).toContainText("Completed 2");
  await context.setOffline(false);
  await button(p, "Replay").click();
  await p.getByTitle("Next", { exact: true }).click();
  await expect(p.locator(".studio")).toContainText("2 / 8");
  await p.locator(".transport select").selectOption("10");
  await button(p, "Resume").click();
  await expect(p.locator(".studio")).toContainText("8 / 8", { timeout: 10000 });
  await expect
    .poll(async () => (await board(p)).version)
    .toEqual(before.version);
  expect(errors).toEqual([]);
});
test("citizen map, manual bounds, redacted tracking, second-window delivery and recorded replay", async ({
  page: p,
  context,
}) => {
  const tab = await context.newPage();
  await tab.goto("/#Operations");
  await expect(tab.locator(".connection b")).toHaveText("Live");
  const old = await board(p);
  await p.goto("/#Report%20a%20bird");
  await p.locator(".pinform summary").first().click();
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await p.getByText("Manual coordinates").click();
  const coord = p.getByPlaceholder("23.040, 72.529");
  await coord.fill("72, 23");
  await button(p, "Apply").click();
  await expect(p.getByText("Check Ahmedabad bounds")).toBeVisible();
  await coord.fill("23.099, 72.622");
  await button(p, "Apply").click();
  await p.getByLabel("Confirm demo location").check();
  await p.getByLabel("Demo priority").selectOption("Critical");
  await p.locator("textarea").fill("Pinned test");
  await button(p, "Send report").click();
  await expect(tab.locator(".connection")).toContainText(
    "r" + (old.version + 1),
    { timeout: 10000 },
  );
  const state = await board(p);
  const b = state.cases.find(
    (r: { description: string }) => r.description === "Pinned test",
  );
  expect(b.geo).toEqual([72.622, 23.099]);
  const publicData = await (await p.request.get("/api/track/" + b.id)).json();
  expect(publicData.cases[0].geo).toEqual([72.62, 23.1]);
  expect(publicData.cases[0]).not.toHaveProperty("description");
  await tab.locator(".queue button").filter({ hasText: b.id }).click();
  await expect(tab.locator(".pin.chosen")).toHaveAttribute(
    "title",
    new RegExp(b.id),
  );
  await button(tab, "Coverage").click();
  await expect(tab.getByText(/Gaps \d/)).toBeVisible();
  await button(tab, "Heatmap").click();
  await tab.locator(".analytics summary").click();
  const download = tab.waitForEvent("download");
  await button(tab, "Export CSV").click();
  expect((await download).suggestedFilename()).toBe("kiterelay-areas.csv");
  await tab.goto("/#Replay");
  await tab.getByRole("button", { name: /Recorded events/ }).click();
  await tab.getByLabel("Replay reference").selectOption(b.id);
  await expect(tab.locator(".studio")).toContainText(b.id + " · report");
  await tab.close();
});
test("no WebGL, language, mobile theme and list fallback", async ({
  browser,
}) => {
  const p = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 360, height: 800 },
  });
  await signIn(p);
  await p.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      t: string,
      ...args: unknown[]
    ) {
      return t.includes("webgl")
        ? null
        : Reflect.apply(get, this, [t, ...args]);
    } as typeof get;
  });
  await p.goto("/#Operations");
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await p.getByRole("button", { name: /Theme/ }).click();
  await expect(p.locator(".night")).toBeVisible();
  await p.getByLabel("Language").selectOption("1");
  await expect(p.locator("h1")).toHaveText("બચાવ નિયંત્રણ કેન્દ્ર");
  await p.getByLabel("Language").selectOption("2");
  await expect(p.locator("h1")).toHaveText("बचाव नियंत्रण केंद्र");
  await p.getByLabel("Language").selectOption("0");
  await p.route("**/ahmedabad.geojson", (r) => r.abort());
  await p.reload();
  await expect(p.locator(".maplist")).toBeVisible();
  await expect(p.locator(".decision")).toBeVisible();
  await p.close();
});
test("cluster selection, measurement, engine switching and approximate device fix", async ({
  page: p,
  context,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/#Geographical%20lab");
  await p.getByLabel("Scenario", { exact: true }).selectOption("6");
  await p.locator(".geoPair .pin").filter({ hasText: /\+/ }).first().click();
  await p.locator(".stack button").filter({ hasText: /B3/ }).first().click();
  await expect(p.locator(".pin.chosen[title^=B3]")).toHaveCount(2);
  await p.goto("/#Operations");
  await p.locator(".engine[data-ready]").waitFor();
  await button(p, "Map tools").click();
  await button(p, "Taluka boundaries").click();
  await expect(button(p, "Taluka boundaries")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(p, "Switch map").click();
  await expect(p.locator(".leaflet-container")).toBeVisible();
  await button(p, "Measure").click();
  const view = p.locator(".viewport");
  await view.click({ position: { x: 68, y: 65 } });
  await view.click({ position: { x: 143, y: 120 } });
  await expect(p.locator(".atlas [role=status]")).toContainText(/\d+\.\d+ km/);
  await button(p, "Measure").click();
  await button(p, "Switch map").click();
  await expect(p.locator(".maplibregl-canvas")).toBeVisible();
  await p.goto("/#Report%20a%20bird");
  await p.locator(".pinform summary").first().click();
  await context.setGeolocation({
    latitude: 23.038726,
    longitude: 72.529976,
    accuracy: 32,
  });
  await context.grantPermissions(["geolocation"]);
  await p.getByTitle("Locate nearby area only").click();
  await expect(p.locator(".atlas [role=status]")).toContainText("Area only");
  await expect(p.locator(".picker")).not.toContainText("23.038726");
  await p.getByLabel("Confirm demo location").check();
  await p.locator(".viewport").click({ position: { x: 100, y: 108 } });
  await expect(p.getByLabel("Confirm demo location")).not.toBeChecked();
  expect(errors).toEqual([]);
});
