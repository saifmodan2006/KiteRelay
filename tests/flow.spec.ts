import { signIn } from "./signIn";
test.beforeEach(async ({ page }) => signIn(page));
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
test("strategy, layout, keyboard, accessibility", async ({ page: p }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.goto("/");
  await p.locator(".hero").waitFor();
  await click(p, "Nearest first");
  await expect(p.getByText(/1 of 2 assigned/)).toBeVisible();
  await p.locator(".switcher").getByText("KiteRelay").click();
  await expect(p.getByText(/2 of 2 assigned/)).toBeVisible();
  await click(p, "Open dispatch lab");
  await p.reload();
  await expect(p.getByText("One more bird gets care.")).toBeVisible();
  await p.keyboard.press("Tab");
  await expect(p.locator(".brand")).toBeFocused();
  await click(p, "Increase garden");
  await expect(p.getByText(/Both strategies/)).toBeVisible();
  await p.getByLabel("Garden Care Centre").uncheck();
  await p.getByLabel("River Care Centre").uncheck();
  await expect(p.getByText(/No eligible pairs available/)).toHaveCount(2);
  await click(p, "Reset");
  await expect(p.getByText("One more bird gets care.")).toBeVisible();
  await p.getByLabel(/Dev ·/).uncheck();
  await expect(p.getByText(/Both strategies/)).toBeVisible();
  await click(p, "Reset");
  const issues = new Set<string>();
  for (const [url, selector] of [
    ["/", ".hero"],
    ["/#Dispatch%20lab", ".relay"],
    ["/#Operations", ".decision"],
    ["/#Report%20a%20bird", "textarea"],
    ["/#Resources", ".edit"],
    ["/#Evidence", "meter"],
    ["/#Activity", ".empty"],
    ["/#Track", "form"],
  ]) {
    await p.goto(url);
    await p.locator(selector).first().waitFor();
    await p.evaluate(() => document.fonts.ready);
    for (const [width, height] of [
      [320, 568],
      [360, 800],
      [390, 844],
      [412, 915],
      [768, 1024],
      [1024, 768],
      [1366, 768],
      [1440, 900],
      [1920, 1080],
    ]) {
      await p.setViewportSize({ width, height });
      expect(
        await p.evaluate(() => document.documentElement.scrollWidth),
        url + " " + width,
      ).toBeLessThanOrEqual(width);
      if (width === 1366 || width === 390) {
        const result = await new AxeBuilder({ page: p })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        for (const v of result.violations)
          issues.add(
            url +
              " " +
              v.id +
              " " +
              v.nodes[0].target +
              " " +
              v.nodes[0].failureSummary,
          );
        if (
          process.env.SHOTS &&
          [
            "/",
            "/#Dispatch%20lab",
            "/#Operations",
            "/#Report%20a%20bird",
          ].includes(url)
        )
          await p.screenshot({
            path:
              "docs/" +
              (url === "/"
                ? "home"
                : url === "/#Dispatch%20lab"
                  ? "lab"
                  : url === "/#Operations"
                    ? "operations"
                    : "report") +
              (width === 390 ? "-mobile" : "") +
              ".png",
            fullPage: true,
          });
      }
    }
  }
  expect(errors).toEqual([]);
  expect([...issues]).toEqual([]);
});
test("duplicate review, rejection, reassignment, exhaustion, handover", async ({
  page: p,
}) => {
  await p.goto("/#Report%20a%20bird");
  await p.locator("textarea").fill("Caught in string");
  await click(p, "Send report");
  await expect(p.getByText(/Report received/)).toBeVisible();
  await click(p, "Operations");
  await click(p, "Review");
  await p.getByText(/100\/100/).waitFor();
  await click(p, "Merge with KR-101");
  await expect(p.getByText("No cases in this queue.")).toBeVisible();
  await click(p, "Active");
  await click(p, "Confirm assignment");
  await click(p, "Reject");
  await p.getByLabel("Compare routes").selectOption("V2 / Garden");
  await expect(p.getByText("Would leave KR-102 waiting.")).toBeVisible();
  await click(p, "Confirm assignment");
  await click(p, "Requeue");
  await click(p, "Confirm assignment");
  await click(p, "Accept");
  await click(p, "Start transit");
  const code = await p.locator(".decision p b").innerText();
  await p.getByLabel("Handover code").fill("wrong");
  await click(p, "Verify handover");
  await expect(p.getByText(/Invalid handover/)).toBeVisible();
  await p.getByLabel("Handover code").fill(code);
  await click(p, "Verify handover");
  await expect(p.getByText("River · full")).toBeVisible();
  await click(p, "Closed");
  await expect(
    p.getByText("Handover verified", { exact: false }),
  ).toBeVisible();
  await click(p, "Resources");
  await expect(p.getByText("1 occupied · 0 held · 0 free")).toBeVisible();
  await click(p, "Discharge one");
  await expect(p.getByText("0 occupied · 0 held · 1 free")).toHaveCount(2);
});
test("Gujarati offline report and Hindi lost response recovery", async ({
  page: p,
  context,
}) => {
  await p.setViewportSize({ width: 360, height: 800 });
  await p.goto("/");
  await click(p, "Menu");
  await p.locator("nav").getByRole("button", { name: "Report a bird" }).click();
  await click(p, "ગુજરાતી");
  await p.locator("textarea").fill("ડાળ પર પક્ષી");
  await context.setOffline(true);
  await click(p, "અહેવાલ મોકલો");
  await expect(p.getByText(/ઉપકરણ પર/)).toBeVisible();
  await context.setOffline(false);
  await expect(p.getByText(/અહેવાલ મળ્યો ·/)).toBeVisible();
  await click(p, "Menu");
  await p.locator("nav").getByRole("button", { name: "Report a bird" }).click();
  await click(p, "हिन्दी");
  await p.locator("textarea").fill("धागे में फंसा");
  const keys: string[] = [];
  await p.route("**/api/command", async (route) => {
    keys.push(route.request().postDataJSON().key);
    if (keys.length === 1) {
      const result = await route.fetch();
      expect(result.status()).toBe(200);
      await route.abort();
    } else await route.continue();
  });
  await click(p, "रिपोर्ट भेजें");
  await expect(p.getByText(/डिवाइस पर/)).toBeVisible();
  await click(p, "फिर कोशिश करें");
  await expect(p.getByText(/रिपोर्ट मिली ·/)).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  const state = await (await p.request.get("/api/state")).json();
  expect(
    state.cases.filter(
      (x: { description: string }) => x.description === "धागे में फंसा",
    ),
  ).toHaveLength(1);
});

test("cached shell restores pending data after an offline reload", async ({
  page: p,
  context,
}) => {
  await p.goto("/#Report%20a%20bird");
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await p.locator("textarea").fill("Bird on a branch");
  await context.setOffline(true);
  await click(p, "Send report");
  await expect(p.getByText("Saved on device", { exact: false })).toBeVisible();
  await p.reload();
  await expect(p.getByText("Saved on device", { exact: false })).toBeVisible();
  await context.setOffline(false);
  await expect(p.getByText(/Report received/)).toBeVisible();
});
test("search, workload filters, quick observations and tracking", async ({
  page: p,
  context,
}) => {
  await p.goto("/");
  await p.locator(".actions").getByText("Track report").click();
  await p.getByPlaceholder("KR-101").fill("kr-101");
  await click(p, "Look up");
  await expect(p.getByRole("heading", { name: "KR-101" })).toBeVisible();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await click(p, "Copy");
  await expect(p.getByText("Copied")).toBeVisible();
  expect(await p.evaluate(() => navigator.clipboard.readText())).toBe("KR-101");
  await click(p, "Report a bird");
  await click(p, "On the ground");
  await click(p, "Unable to fly");
  await expect(p.locator("textarea")).toHaveValue(
    "On the ground. Unable to fly",
  );
  await click(p, "Operations");
  await p.getByLabel("Find a case").fill("xyz-missing");
  await click(p, "Clear search");
  await p.getByLabel("Find a case").fill("KR-102");
  await expect(p.locator(".case")).toHaveCount(1);
  await click(p, "Resources");
  await click(p, "Centres");
  await expect(p.locator(".edit")).toHaveCount(2);
  await click(p, "Volunteers");
  await expect(p.getByText("Asha", { exact: true })).toBeVisible();
  await click(p, "Evidence");
  await click(p, "Scarce");
  await expect(p.locator("meter")).toHaveCount(2);
  await click(p, "Refresh storage");
  await expect(p.getByText(/DynamoDB Local/)).toBeVisible();
  await click(p, "Activity");
  await p.getByLabel("Search activity").fill("zz-missing");
  await expect(p.getByText("No matching changes")).toBeVisible();
});
