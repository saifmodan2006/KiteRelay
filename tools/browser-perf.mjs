import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
});
console.log(browser.version());
const baseURL = "http://127.0.0.1:4173";
const options = {
  baseURL,
  serviceWorkers: "block",
  viewport: { width: 1440, height: 960 },
};
const home = await browser.newPage(options);
await home.goto("/");
await home.locator(".hero").waitFor();
console.log("home ms", await home.evaluate(() => performance.now()));
// Benchmark generated rows only. No operator session or real board is needed.
const board = JSON.parse(
  execFileSync(
    "python",
    [
      "-c",
      "import time,json; from api.main import example,decorate; print(json.dumps(decorate(example(int(time.time())), 'geographic', 24, False)))",
    ],
    { encoding: "utf8" },
  ),
);
await home.close();
for (const n of [10, 100, 500, 1000]) {
  const page = await browser.newPage(options);
  const rows = (list, count, prefix) =>
    Array.from({ length: count }, (_, i) => ({
      ...list[0],
      id: prefix + i,
      geo: [72.49 + ((i * 13) % 181) * 0.001, 22.99 + ((i * 7) % 129) * 0.001],
      updated: board.now,
    }));
  const fixture = {
    ...board,
    plan: [],
    legs: {},
    cases: rows(board.cases, n, "Bench-"),
    volunteers: rows(board.volunteers, 50, "Crew"),
    centres: rows(board.centres, 20, "Centre"),
  };
  await page.route("**/api/session", (route) =>
    route.fulfill({ json: { role: "dispatcher", name: "benchmark" } }),
  );
  await page.routeWebSocket("**/api/live", () => {});
  await page.route("**/api/state*", (route) =>
    route.fulfill({ json: fixture }),
  );
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      for (const [key, selector] of Object.entries({
        canvas: ".engine canvas",
        markers: ".pin",
        idle: ".engine[data-ready]",
      })) {
        if (!window[key + "Time"] && document.querySelector(selector))
          window[key + "Time"] = performance.now();
      }
    });
    observer.observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-ready"],
    });
  });
  await page.goto("/#Operations");
  await page.locator(".engine[data-ready]").waitFor();
  const start = () => page.evaluate(() => performance.now());
  const t = await start();
  await page.getByLabel("Zoom in", { exact: true }).click();
  await page.evaluate(
    () =>
      new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
      ),
  );
  const z = await start();
  await page.getByLabel("Find a case").fill("Bench-" + (n - 1));
  await page.waitForFunction(
    () => document.querySelectorAll(".case").length === 1,
  );
  const end = await start();
  console.log(
    n,
    await page.evaluate(() => [
      window.canvasTime,
      window.markersTime,
      window.idleTime,
      performance.memory.usedJSHeapSize / 1048576,
    ]),
    z - t,
    end - z,
  );
  await page.close();
}
await browser.close();
