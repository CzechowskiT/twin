/**
 * Safe locale/copy browser smoke — 1 worker, localStorage locale, no auth, no destructive clicks.
 *
 * Local:
 *   PLAYWRIGHT_ENABLE_BROWSER_TESTS=1 PLAYWRIGHT_ENABLE_WEBSERVER=1 npm run test:i18n-native-copy-quality-browser
 *
 * Production (gated):
 *   PLAYWRIGHT_ALLOW_PROD_SMOKE=1 PLAYWRIGHT_SKIP_WEBSERVER=1 \
 *   PLAYWRIGHT_BASE_URL=https://twin-sooty.vercel.app npm run test:i18n-native-copy-quality-browser
 */
import { expect, test, type Page } from "@playwright/test";

import { LOCALE_STORAGE_KEY } from "../src/lib/i18n";
import { withFreshContext } from "./helpers/browser-lifecycle";

const RAW_PLACEHOLDER = /\{(company|role|candidate|count|done|total)\}/;

test("saved Polish survives direct navigation and reload without overwriting the preference", async ({ page }) => {
  await page.goto("/");
  const language = page.getByRole("button", { name: /language:|język:/i });
  await language.click();
  await page.getByRole("menu").getByText("Polski", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "pl");

  const observer = await page.context().newPage();
  await observer.goto("/");
  await expect(observer.locator("html")).toHaveAttribute("lang", "pl");
  await observer.evaluate((key) => {
    window.addEventListener("storage", (event) => {
      if (event.key === key && event.newValue !== "pl") document.documentElement.dataset.localeChanged = "true";
    });
  }, LOCALE_STORAGE_KEY);

  await page.goto("/first-1000");
  const heading = page.getByRole("heading", { name: "Pierwsze 1000 miejsc na liście oczekujących" });
  await expect(heading).toBeVisible();
  await page.reload();
  await expect(heading).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), LOCALE_STORAGE_KEY)).toBe("pl");
  expect(await observer.locator("html").getAttribute("data-locale-changed")).toBeNull();
  await observer.close();
});

type LocaleRouteCase = {
  locale: string;
  path: string;
  expectedText: string;
};

const CASES: LocaleRouteCase[] = [
  {
    locale: "pl",
    path: "/",
    expectedText: "kalendarz akceptacji",
  },
  {
    locale: "es",
    path: "/",
    expectedText: "Agente de carrera autónomo",
  },
  {
    locale: "de",
    path: "/",
    expectedText: "Autonomer Karriere-Agent",
  },
];

async function dismissCookieBanner(page: Page): Promise<void> {
  const accept = page.getByRole("button", { name: /accept cookies/i });
  if (await accept.isVisible().catch(() => false)) {
    await accept.click();
  }
}

test.describe.configure({ mode: "serial" });

test("locale-specific copy renders without raw placeholders on representative routes", async ({ browser }) => {
  await withFreshContext(browser, async (context) => {
    for (const { locale, path, expectedText } of CASES) {
      const page = await context.newPage();
      await page.addInitScript(
        ([key, loc]) => {
          try {
            window.localStorage.setItem(key, loc);
          } catch {
            /* ignore */
          }
        },
        [LOCALE_STORAGE_KEY, locale] as const,
      );
      const response = await page.goto(path, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await dismissCookieBanner(page);
      const status = response?.status() ?? 0;
      expect(status, `${path} HTTP status`).not.toBe(404);
      await page.waitForTimeout(1500);
      const bodyText = await page.locator("body").innerText();
      expect(bodyText, `${locale} ${path} expected copy`).toContain(expectedText);
      expect(RAW_PLACEHOLDER.test(bodyText), `${locale} ${path} raw placeholder`).toBe(false);
      const title = await page.title();
      expect(title.toLowerCase(), `${path} title`).not.toContain("404");
      await page.close();
    }
  });
});
