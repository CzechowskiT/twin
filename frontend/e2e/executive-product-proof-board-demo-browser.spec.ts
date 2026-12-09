import { expect, test } from "@playwright/test";

import {
  EXECUTIVE_PRODUCT_PROOF_MARKERS,
  EXECUTIVE_PRODUCT_PROOF_PUBLIC_ROUTE,
  EXECUTIVE_PRODUCT_PROOF_WORKSPACE_ROUTE,
} from "../src/lib/executive-product-proof";
import { loginPathWithNext } from "../src/lib/login-redirect";

const historicalReport = EXECUTIVE_PRODUCT_PROOF_PUBLIC_ROUTE;
const currentResults = EXECUTIVE_PRODUCT_PROOF_WORKSPACE_ROUTE;

test.describe("Investor reports", () => {
  for (const path of [historicalReport, currentResults]) {
    test(`a visitor needs an investor account to open ${path}`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.ok()).toBe(true);
      const signIn = loginPathWithNext("/login/investor", path);
      await expect.poll(async () => {
        if (new URL(page.url()).pathname === "/login/investor") {
          return new URL(page.url()).searchParams.get("next") === path;
        }
        return page.locator(`a[href="${signIn}"]`).isVisible();
      }).toBe(true);
      await expect(page.locator("[data-executive-product-proof-page], [data-product-checks]")).toHaveCount(0);
    });
  }

  test("an investor can open the historical report and refresh current test results in Polish", async ({ page }) => {
    const email = process.env.E2E_INVESTOR_EMAIL;
    const password = process.env.E2E_INVESTOR_PASSWORD;
    test.skip(!email || !password, "Requires an investor test account.");
    await page.addInitScript(() => localStorage.setItem("twin_locale", "pl"));
    await page.goto("/login/investor");
    await page.locator('input[name="email"]').fill(email!);
    await page.locator('input[type="password"]').fill(password!);
    await page.locator('form button[type="submit"]').click();
    await expect.poll(() => page.evaluate(() => Boolean(localStorage.getItem("twin_access_token")))).toBe(true);

    await page.goto(historicalReport);
    await expect(page.getByRole("heading", { name: "Przegląd funkcji TWIN" })).toBeVisible();
    await expect(page.getByTestId(EXECUTIVE_PRODUCT_PROOF_MARKERS.launchStatus)).toBeVisible();
    await expect(page.getByTestId("executive-product-proof-link-decision_memory")).toHaveAttribute("href", /\/decision-memory/);
    await expect(page.getByTestId(EXECUTIVE_PRODUCT_PROOF_MARKERS.deliveryHistory)).toContainText("czerwca 2026");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2)).toBe(true);

    await page.goto(currentResults);
    const results = page.locator("[data-product-checks]");
    await expect(results.getByRole("heading", { name: "Wyniki testów produktu" })).toBeVisible();
    const refreshed = page.waitForResponse(r => r.url().includes("/wave4/hard-live/evidence") && r.request().method() === "GET");
    await results.getByRole("button", { name: "Odśwież" }).click();
    expect((await refreshed).ok()).toBe(true);
    await expect(results.getByRole("alert")).toHaveCount(0);
  });
});
