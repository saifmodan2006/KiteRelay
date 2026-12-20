import { signIn } from "./signIn";
import { test, expect } from "@playwright/test";
import { writeFileSync } from "node:fs";
test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });
test("record a local demonstration and capture evidence", async ({
  browser,
  baseURL,
}) => {
  const viewport = { width: 1440, height: 960 };
  const ctx = await browser.newContext({
    baseURL,
    viewport,
    recordVideo: { dir: "test-results/film", size: viewport },
  });
  const p = await ctx.newPage(),
    video = p.video()!;
  await signIn(p);
  p.setDefaultTimeout(12000);
  const errors: string[] = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  const start = Date.now(),
    captions: [number, string][] = [];
  function say(line: string) {
    captions.push([Date.now() - start, line]);
    console.log(captions.at(-1));
  }
  const wait = (ms: number) => p.waitForTimeout(ms);
  const shot = async (name: string, fullPage = false) => {
    await wait(450);
    await p.screenshot({ path: "docs/geo/" + name + ".png", fullPage });
  };
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  const show = async (selector: string) => {
    await p
      .locator(selector)
      .first()
      .evaluate((el) =>
        el.scrollIntoView({ block: "start", behavior: "smooth" }),
      );
    await wait(850);
  };
  await p.goto("/");
  say("During Uttarayan, two injured birds need help in Ahmedabad.");
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await wait(3300);
  await p.goto("/#Geographical%20lab");
  await p.locator(".diff").waitFor();
  say("Two volunteers, two centres. Only Garden can take the raptor.");
  await wait(2300);
  await show(".diff");
  await shot("comparison");
  await wait(3500);
  say(
    "Nearest first sends the small bird to Garden. The raptor has nowhere to go.",
  );
  await p.locator(".geoPair .quick button").nth(1).click();
  await wait(5200);
  say(
    "KiteRelay considers both reports together and saves the specialist slot.",
  );
  await p.locator(".geoPair .quick button").first().click();
  await wait(5000);
  say("The extra distance buys a second feasible rescue in this simulation.");
  await wait(3200);
  await p.goto("/#Operations");
  await p.locator(".pin").first().waitFor();
  say(
    "The command centre connects every report with a place and a capacity check.",
  );
  await wait(2000);
  await shot("command");
  await show(".ops");
  await shot("routes");
  await p.locator(".queue .case").nth(1).click();
  say("Select the raptor. Blue leads to pickup and green shows the transfer.");
  await shot("selection");
  await wait(3200);
  await p.locator(".queue .case").first().click();
  await click("Heatmap");
  say(
    "The heatmap shows concentrations of reports. Merged duplicates are excluded.",
  );
  await shot("heatmap");
  await wait(2900);
  await click("Heatmap");
  await click("Coverage");
  say(
    "Coverage considers volunteer availability, travel time and compatible care.",
  );
  await show(".atlas");
  await shot("coverage", true);
  await p.getByLabel("Relocate").selectOption("V1");
  await p.getByLabel("Destination").selectOption("Gota");
  await wait(2800);
  await click("Coverage");
  await show(".ops");
  await p.locator(".motion select").selectOption("2");
  await click("Play");
  say(
    "Preview movement along both legs. Only a coordinator can commit the assignment.",
  );
  await wait(2600);
  await shot("movement");
  await wait(2400);
  await click("Pause");
  await click("Confirm assignment");
  await p.locator(".locator button").nth(2).click();
  await show(".atlas");
  say(
    "A confirmed assignment holds one slot. Handover converts that hold into occupancy.",
  );
  await expect(p.locator(".detailbox")).toContainText("1 held");
  await shot("capacity");
  await wait(3200);
  await p.goto("/#Report%20a%20bird");
  await p.locator(".pinform summary").first().click();
  await p.locator(".maptools input").first().fill("Paldi");
  await p.getByLabel("Confirm demo location").check();
  await show(".pinform");
  say("Anyone can choose a fictional pickup area on the local Leaflet map.");
  await shot("citizen");
  await wait(2600);
  await p.locator("textarea").fill("Small bird on the ground near the park");
  await ctx.setOffline(true);
  await click("Send report");
  await expect(p.getByText(/Saved on device/)).toBeVisible();
  await p.evaluate(() => scrollTo(0, 0));
  say(
    "Offline, the report stays on this device. Reconnection retries the same request.",
  );
  await shot("offline");
  await wait(2700);
  await ctx.setOffline(false);
  await expect(p.getByText(/Report received/)).toBeVisible();
  await wait(1800);
  await p.goto("/#Replay");
  await p.locator(".transport select").selectOption("5");
  await click("Play");
  await show(".studio");
  say("Read-only replay reconstructs the sequence without changing the board.");
  await wait(2700);
  await shot("replay");
  await wait(2800);
  await click("Run Rescue Simulation");
  await p.locator(".transport select").selectOption("10");
  await show(".presentation");
  say(
    "The guided simulation runs from a local pack generated by the same solver.",
  );
  await wait(5200);
  await shot("simulation");
  await expect(p.locator(".presentation .impact")).toContainText(
    "Completed 2",
    { timeout: 10000 },
  );
  say(
    "Two birds handed over. No real locations shared and no cloud service required.",
  );
  await wait(Math.max(3800, 92500 - (Date.now() - start)));
  await ctx.close();
  await video.saveAs("geo-demo.webm");
  writeFileSync(
    "captions.log",
    JSON.stringify([...captions, [Date.now() - start, ""]]),
  );
  expect(errors).toEqual([]);
  const mobile = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  await signIn(mobile);
  await mobile.goto("/#Operations");
  await mobile.locator(".pin").first().waitFor();
  await mobile.waitForTimeout(2000);
  await mobile.screenshot({ path: "docs/geo/mobile.png", fullPage: true });
  await mobile.close();
});
