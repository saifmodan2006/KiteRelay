import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("same-origin simulator and bounded, read-only API", async ({
  page,
  request,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/compare");
  await expect(
    page.getByRole("heading", { name: "Uttarayan bird rescue simulation" }),
  ).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Scenario" })).toBeVisible();
  await expect(
    page.getByText("Nearest first", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /OpenStreetMap/i }).first(),
  ).toBeVisible();
  await expect(
    page.locator(".maplibregl-canvas, .leaflet-container").first(),
  ).toBeVisible();
  const health = await request.get("/api/health");
  expect(health.headers()["cache-control"]).toBe("no-store");
  expect(await health.json()).toMatchObject({
    mode: "simulation",
    storage: "disabled",
  });
  const pack = JSON.parse(readFileSync("public/scenarios.json", "utf8"));
  const scenario = await request.post("/api/scenario?mode=road", {
    data: pack.records[0].config,
  });
  expect(scenario.ok()).toBe(true);
  const body = await scenario.json();
  expect(
    body.nearest.filter((row: { pick: unknown }) => row.pick),
  ).toHaveLength(1);
  expect(body.relay.filter((row: { pick: unknown }) => row.pick)).toHaveLength(
    2,
  );
  expect(Object.values(body.legs)).toEqual(
    expect.arrayContaining([expect.objectContaining({ method: "Estimate" })]),
  );
  const overLimit = await request.post("/api/scenario", {
    data: { input: "x".repeat(16_384) },
  });
  expect(overLimit.status()).toBe(413);
  expect((await request.get("/api/state")).status()).toBe(404);
  expect((await request.get("/api/track/KR-101")).status()).toBe(404);
  for (const path of ["command", "login", "position"]) {
    expect((await request.post(`/api/${path}`, { data: {} })).status()).toBe(
      405,
    );
  }
  expect(pageErrors).toEqual([]);
});

test("mobile deep links, translations and offline preset", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/replay");
  await expect(
    page.getByRole("button", { name: "Replay", exact: true }).first(),
  ).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Replay", exact: true }).first(),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("combobox", { name: "Language" }).selectOption("1");
  await expect(page.locator("html")).toHaveAttribute("lang", "gu");
  await page.getByRole("combobox", { name: "Language" }).selectOption("2");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await page.getByRole("combobox", { name: "Language" }).selectOption("0");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: /A lifeline for injured birds/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Compare routes" }).click();
  await expect(page).toHaveURL(/\/compare$/);
  await expect(page.getByRole("combobox", { name: "Scenario" })).toBeVisible();
});
