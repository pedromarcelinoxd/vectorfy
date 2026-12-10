import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const formats = [
  { name: "PNG", file: "sample.png" },
  { name: "JPG", file: "sample.jpg" },
  { name: "WEBP", file: "sample.webp" },
  { name: "GIF", file: "sample.gif" },
  { name: "BMP", file: "sample.bmp" },
  { name: "AVIF", file: "sample.avif" },
];

function fixture(file: string): string {
  return fileURLToPath(new URL(`./fixtures/${file}`, import.meta.url));
}

for (const format of formats) {
  test(`converts a ${format.name} image without uploading it`, async ({
    page,
  }) => {
    const uploads: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET") {
        uploads.push(`${request.method()} ${request.url()}`);
      }
    });

    await page.goto("/");
    await page.setInputFiles("#file", fixture(format.file));

    await expect(page.locator("#result")).toBeVisible();
    await expect(page.locator("#download")).toBeEnabled();
    await expect(page.locator("#details")).toContainText("nodes");
    await expect(page.locator("#status")).toHaveText("");
    expect(uploads).toEqual([]);
  });
}

test("keeps the complexity warning hidden for a simple image", async ({
  page,
}) => {
  await page.goto("/");
  await page.setInputFiles("#file", fixture("sample.png"));

  await expect(page.locator("#result")).toBeVisible();
  await expect(page.locator("#complexity")).toBeHidden();
});

test("rejects an unsupported file with a clear message", async ({ page }) => {
  await page.goto("/");
  await page.setInputFiles("#file", {
    name: "note.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not an image"),
  });

  await expect(page.locator("#status")).toContainText("not supported");
  await expect(page.locator("#status")).toContainText(
    "PNG, JPG, WEBP, GIF, BMP or AVIF",
  );
});

test("downloads the result as a DXF without uploading it", async ({
  page,
}, testInfo) => {
  const uploads: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") {
      uploads.push(`${request.method()} ${request.url()}`);
    }
  });

  await page.goto("/");
  await page.setInputFiles("#file", fixture("sample.png"));
  await expect(page.locator("#download")).toBeEnabled();
  await expect(page.locator("#format-svg")).toBeChecked();
  await expect(page.locator("#download")).toContainText("sample.svg");

  await page.getByRole("radio", { name: "DXF" }).check();
  await expect(page.locator("#format-dxf")).toBeChecked();
  await expect(page.locator("#download")).toContainText("sample.dxf");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#download").click(),
  ]);
  expect(download.suggestedFilename()).toBe("sample.dxf");

  const path = testInfo.outputPath("sample.dxf");
  await download.saveAs(path);
  const dxf = await readFile(path, "utf8");
  expect(dxf.startsWith("0\nSECTION\n2\nHEADER\n")).toBe(true);
  expect(dxf).toContain("\nCIRCLE\n");
  expect(dxf).toContain("\nLINE\n");
  expect(dxf).not.toContain("\nPOLYLINE\n");
  expect(dxf.trimEnd().endsWith("0\nEOF")).toBe(true);
  expect(uploads).toEqual([]);

  await page.reload();
  await expect(page.locator("#format-dxf")).toBeChecked();
});

test("downloads the SVG when SVG is the chosen format", async ({ page }) => {
  await page.goto("/");
  await page.setInputFiles("#file", fixture("sample.png"));
  await expect(page.locator("#download")).toBeEnabled();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#download").click(),
  ]);
  expect(download.suggestedFilename()).toBe("sample.svg");
});
