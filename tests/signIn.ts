import { expect, type Page } from "@playwright/test";
export async function signIn(p: Page, name = "admin") {
  const result = await p.request.post("/api/login", {
    data: { name, password: process.env.KR_TEST_PASSWORD! },
  });
  expect(result.status()).toBe(200);
}
