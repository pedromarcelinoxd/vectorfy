import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

test("PT-BR logo landing converts a PNG in the browser", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith("http://localhost"))
      requests.push(r.url());
  });
  await page.goto("/converta-logo-pra-svg/");
  await expect(page.locator("h1")).toHaveText("CONVERTA SEU LOGO EM VETOR");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await page
    .locator("#file")
    .setInputFiles(
      fileURLToPath(new URL("./fixtures/sample.png", import.meta.url)),
    );
  await expect(page.locator("#result")).toBeVisible({ timeout: 20000 });
  await expect(page.locator("#download")).toBeEnabled();
  await expect(page.locator("#download")).toContainText("Baixar");
  expect(requests).toEqual([]);
});
