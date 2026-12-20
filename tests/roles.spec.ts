import { test, expect } from "@playwright/test";
import { signIn } from "./signIn";
import AxeBuilder from "@axe-core/playwright";
test("sign in, assignment privacy, consenting GPS and live withdrawal", async ({
  page,
  context,
  browser,
}) => {
  await page.goto("/#Operations");
  await expect(page.locator(".login")).toBeVisible();
  expect((await page.request.get("/api/state")).status()).toBe(403);
  const issues = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(issues.violations.map((v) => v.id)).toEqual([]);
  await page.getByLabel("Username").fill("asha");
  await page.getByLabel("Password").fill(process.env.KR_TEST_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator(".fieldDesk")).toBeVisible();
  await expect(page.locator(".queue")).toHaveCount(0);
  const desk = await browser.newPage();
  await signIn(desk, "dispatcher");
  await desk.goto("/#Operations");
  await expect(desk.locator(".connection b")).toHaveText("Live");
  const before = await (await desk.request.get("/api/state")).json();
  const first = () =>
    desk.request
      .get("/api/state")
      .then((r) => r.json())
      .then((b) => b.volunteers[0]);
  const start = page.getByRole("button", { name: "Start sharing" });
  await expect(start).toBeDisabled();
  await context.setGeolocation({
    latitude: 23.054127,
    longitude: 72.538184,
    accuracy: 17,
  });
  await context.grantPermissions(["geolocation"]);
  await page.getByRole("checkbox").check();
  await start.click();
  await expect(page.locator(".fieldDesk")).toContainText("GPS ±17");
  await expect.poll(async () => (await first()).geo).toEqual([72.538, 23.054]);
  await expect(
    desk.locator(".pin-volunteer").filter({ hasText: "GPS" }),
  ).toHaveCount(1, { timeout: 10000 });
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect
    .poll(async () => (await first()).geo)
    .toEqual(before.volunteers[0].geo);
  await expect(
    desk.locator(".pin-volunteer").filter({ hasText: "GPS" }),
  ).toHaveCount(0, { timeout: 10000 });
  await desk.goto("/#Resources");
  await expect(desk.locator(".accessEdit input").first()).toBeDisabled();
  await expect(start).toBeDisabled();
  await page.getByRole("checkbox").check();
  await start.click();
  await expect.poll(async () => (await first()).geo).toEqual([72.538, 23.054]);
  await context.setOffline(true);
  await expect(page.locator(".gpsWarning")).toContainText("Offline");
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await context.setOffline(false);
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await expect
    .poll(async () => (await first()).geo, { timeout: 10000 })
    .toEqual(before.volunteers[0].geo);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect
    .poll(async () => (await first()).geo)
    .toEqual(before.volunteers[0].geo);
  await expect(page.locator(".login")).toBeVisible();
  expect((await page.request.get("/api/field")).status()).toBe(403);
  await desk.close();
});
test("Gujarati and Hindi public, operator and simulation screens", async ({
  page: p,
}) => {
  await signIn(p);
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  for (const language of [1, 2]) {
    await p.goto("/");
    await p.locator(".globalLanguage").selectOption(String(language));
    for (const [hash, selector] of [
      ["", ".hero"],
      ["Dispatch%20lab", ".relay"],
      ["Operations", ".queue"],
      ["Resources", ".edit"],
      ["Activity", ".history,.empty"],
      ["Evidence", "meter"],
      ["Geographical%20lab", ".diff"],
      ["Simulation", ".presentation"],
      ["Report%20a%20bird", "textarea"],
    ]) {
      await p.goto("/#" + hash);
      await p.locator(selector).first().waitFor({ timeout: 9000 });
      const body = await p.locator("body").innerText();

      expect(body).toMatch(language === 1 ? /[અ-હ]/ : /[अ-ह]/);
      expect(body).not.toMatch(
        /Run Rescue Simulation|Live Rescue Command Centre|Compare routes|Small bird|Raptor|Resources|No eligible pair|Inspect reasoning|Report a bird|Waiting for resources|Confirm assignment|Start sharing/,
      );
      for (const width of [320, 390, 1024, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        expect(
          await p.evaluate(() => document.documentElement.scrollWidth),
          hash + width,
        ).toBeLessThanOrEqual(width);
      }
    }
  }
  expect(errors).toEqual([]);
});
test("local OSRM road comparison or explicit estimate fallback", async ({
  page: p,
}) => {
  await p.goto("/#Geographical%20lab");
  const text = process.env.OSRM_URL ? "OSRM" : "Est.";
  await expect(p.locator(".geoPair .routeFacts").first()).toContainText(text);
  await expect(p.locator(".diff")).toContainText("1 → 2");
  if (process.env.OSRM_URL) {
    const config = (await (await p.request.get("/scenarios.json")).json())
      .records[0].config;
    const result = await (
      await p.request.post("/api/scenario?mode=road", { data: config })
    ).json();
    expect(Object.keys(result.legs)).toHaveLength(8);
    for (const leg of Object.values(result.legs) as {
      method: string;
      shape: number[][];
    }[]) {
      expect(leg.method).toBe("OSRM");
      expect(leg.shape.length).toBeGreaterThan(2);
    }
    expect(
      result.nearest.filter((r: { pick: unknown }) => r.pick),
    ).toHaveLength(1);
    expect(result.relay.filter((r: { pick: unknown }) => r.pick)).toHaveLength(
      2,
    );
  }
  await p.getByLabel("Route cost").selectOption("geographic");
  await expect(p.locator(".geoPair .routeFacts").first()).toContainText("Est.");
});
