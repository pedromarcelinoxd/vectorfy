import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { unzipSync } from "fflate";

function fixture(file: string): string {
  return fileURLToPath(new URL(`./fixtures/${file}`, import.meta.url));
}

async function save(page: Page, button: string, path: string) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(button).click(),
  ]);
  await download.saveAs(path);
  return { name: download.suggestedFilename(), bytes: await readFile(path) };
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

for (const [format, magic] of [
  ["pdf", "%PDF-1.4"],
  ["eps", "%!PS-Adobe-3.0 EPSF-3.0"],
  ["png", "\x89PNG"],
] as const) {
  test(`downloads a ${format.toUpperCase()}`, async ({ page }, info) => {
    await page.setInputFiles("#file", fixture("sample.png"));
    await expect(page.locator("#download")).toBeEnabled();
    await page.getByRole("radio", { name: format.toUpperCase() }).check();
    const file = await save(
      page,
      "#download",
      info.outputPath(`out.${format}`),
    );
    expect(file.name).toBe(`sample.${format}`);
    expect(file.bytes.subarray(0, magic.length).toString("latin1")).toBe(magic);
  });
}

test("sizes the drawing in millimeters and cuts on outlines", async ({
  page,
}, info) => {
  await page.setInputFiles("#file", fixture("sample.png"));
  await expect(page.locator("#download")).toBeEnabled();
  await page.locator("#out-unit").selectOption("mm");
  await page.locator("#out-width").fill("40");
  await page.locator("#out-width").blur();
  await expect(page.locator("#out-height")).toContainText("mm");

  const svg = (
    await save(page, "#download", info.outputPath("a.svg"))
  ).bytes.toString();
  expect(svg).toContain('width="40mm"');

  await page.locator("#out-outline").check();
  const outline = (
    await save(page, "#download", info.outputPath("b.svg"))
  ).bytes.toString();
  expect(outline).toContain('fill="none"');

  await page.getByRole("radio", { name: "DXF" }).check();
  await page.locator("#out-dxf").selectOption("polylines");
  const dxf = (
    await save(page, "#download", info.outputPath("c.dxf"))
  ).bytes.toString();
  expect(dxf).toContain("\nPOLYLINE\n");
  expect(dxf).toMatch(/\$EXTMAX\n10\n40\n/);

  await page.reload();
  await expect(page.locator("#out-unit")).toHaveValue("mm");
  await expect(page.locator("#out-outline")).toBeChecked();
});

test("converts several files and downloads them as a zip", async ({
  page,
}, info) => {
  await page.setInputFiles("#file", [
    fixture("sample.png"),
    fixture("sample.jpg"),
    fixture("sample.webp"),
  ]);
  await expect(page.locator(".queue-item")).toHaveCount(3);
  await expect(page.locator("#download-all")).toContainText("3");
  await expect(page.locator("#download-all")).toBeEnabled();

  await page.locator(".queue-pick", { hasText: "sample.jpg" }).click();
  await expect(page.locator("#download")).toContainText("sample.svg");

  const file = await save(page, "#download-all", info.outputPath("all.zip"));
  expect(file.name).toBe("vectorfy-svg.zip");
  const names = Object.keys(unzipSync(new Uint8Array(file.bytes))).sort();
  expect(names).toEqual(["sample (2).svg", "sample (3).svg", "sample.svg"]);

  await page.getByRole("button", { name: "Remove sample.png" }).click();
  await expect(page.locator(".queue-item")).toHaveCount(2);
});

test("traces again when the settings change", async ({ page }) => {
  await page.setInputFiles("#file", fixture("sample.gif"));
  await expect(page.locator("#details")).toContainText("nodes");
  const before = await page.locator("#details").textContent();

  await page.locator("#opt-mono").check();
  await expect(page.locator("#details")).not.toHaveText(before ?? "");
  await expect(page.locator("#details")).toContainText("nodes");

  await page.getByRole("button", { name: "Restore defaults" }).click();
  await expect(page.locator("#opt-mono")).not.toBeChecked();
});
