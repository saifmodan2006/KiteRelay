import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch();
const dims = { width: 1440, height: 960 };
const ctx = await browser.newContext({
  viewport: dims,
  recordVideo: { dir: "test-results/footage", size: dims },
  baseURL: "http://127.0.0.1:4181",
});
const p = await ctx.newPage();
const auth = await p.request.post("/api/login", {
  data: { name: "admin", password: process.env.KR_TEST_PASSWORD },
});
if (!auth.ok()) throw new Error("Isolated capture login failed");
const start = Date.now();
const captions = [];
const stamp = (n) => new Date(n).toISOString().slice(11, 23).replace(".", ",");
async function say(line, seconds = 6) {
  const t = Date.now() - start;
  captions.push(
    [
      captions.length + 1,
      stamp(t) + " --> " + stamp(t + seconds * 1000 - 60),
      line,
    ].join("\n"),
  );
  console.log(line);
  await p.waitForTimeout(seconds * 1000);
}
const click = (name) => p.getByRole("button", { name, exact: true }).click();
try {
  await p.goto("/");
  await p.locator(".hero").waitFor();
  await say(
    "During Uttarayan, kite strings can injure birds.\nKiteRelay simulates the decisions facing a rescue desk in Gujarat.",
    7,
  );
  await click("Dispatch lab");
  await p.locator(".relay").waitFor();
  await say(
    "Garden is closer. Send the small bird there first,\nand the raptor loses its only compatible slot.",
    7,
  );
  await say(
    "KiteRelay looks across the queue. River takes the small bird.\nGarden stays free for the raptor. Both get a route.",
    7,
  );
  await click("Increase garden");
  await p.getByText(/Both strategies/).waitFor();
  await say(
    "Add one slot at Garden and both strategies tie.\nThis preview never books a real assignment.",
  );
  await click("Reset");
  await click("Report a bird");
  await p.locator("textarea").fill("Caught in string");
  await say(
    "A citizen reports a small bird without registering.\nLocations and identities are synthetic.",
  );
  let lost = true;
  await p.route("**/api/command", async (route) => {
    if (!lost) return route.continue();
    const res = await route.fetch();
    if (!res.ok()) throw Error("Write failed");
    lost = false;
    await route.abort();
  });
  await click("Send report");
  await p.getByText(/Saved on device/).waitFor();
  await say(
    "The server committed this report. We interrupted the reply.\nIndexedDB still holds the original request.",
    5,
  );
  await p.getByText(/Report received/).waitFor();
  await say(
    "Retry reuses the request ID. DynamoDB returns the saved receipt.\nOnly one new report exists.",
  );
  await click("Operations");
  await click("Review");
  await p.getByText(/100\/100/).waitFor();
  await say(
    "A coordinator checks time, location, category and description.\nOnly a human can merge related reports.",
  );
  await click("Merge with KR-101");
  await p.getByText(/No cases/).waitFor();
  await click("Active");
  await say(
    "The planner maximizes feasible assignments first,\nthen minimizes total simulated distance.",
  );
  await p.getByLabel("Compare routes").selectOption("V1 / Garden");
  await p.getByText("Would leave KR-102 waiting.").waitFor();
  await say(
    "Previewing a closer route reveals the cost.\nThe raptor would lose its slot. No hold is committed yet.",
    7,
  );
  await p.getByLabel("Compare routes").selectOption("V1 / River");
  await click("Confirm assignment");
  await p.getByRole("button", { name: "Accept", exact: true }).waitFor();
  await click("Resources");
  await p.getByText("0 occupied · 1 held · 0 free").waitFor();
  await say(
    "Asha is busy. River has a reserved slot.\nA stale coordinator cannot book either resource again.",
  );
  await click("Evidence");
  await p.getByText(/DynamoDB Local/).waitFor();
  await say(
    "This is a live Boto3 read from DynamoDB Local.\nA transaction writes the versioned board and the command receipt together.",
    8,
  );
  await click("Operations");
  await click("Accept");
  await click("Start transit");
  const code = await p.locator(".decision p b").innerText();
  await p.getByLabel("Handover code").fill(code);
  await say(
    "After acceptance and transit, the centre enters a single-use code.\nRoles share a screen for this demonstration.",
  );
  await click("Verify handover");
  await p.getByText(/River · full/).waitFor();
  await click("Activity");
  await say(
    "Verification changes one hold to one occupied slot,\nreleases Asha and records completion in the same write.",
  );
  await click("Evidence");
  await p.locator("meter").first().waitFor();
  await p.evaluate(() => window.scrollBy(0, 320));
  await say(
    "Across 1,200 seeded scenarios, KiteRelay made 74 more assignments.\nIt tied in 1,127 scenarios and needed more computation.",
    8,
  );
  await say(
    "These are synthetic results. Real deployment would require\nrole security, field testing and verified resource data.",
    6,
  );
  writeFileSync("demo.srt", captions.join("\n\n") + "\n");
  await ctx.close();
  await p.video().saveAs("demo.webm");
} finally {
  await browser.close();
}
