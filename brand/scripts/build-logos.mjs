// Builds the mark, the favicon and the app icons, and copies the ones the site serves
// into public/. Run from the repo root: node brand/scripts/build-logos.mjs
// PNGs need Playwright's Chromium (pnpm exec playwright install chromium).

import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const tokens = JSON.parse(await readFile(`${root}brand/tokens.json`, "utf8"));
const black = tokens.color.black;
const white = tokens.color.white;
const accent = tokens.color["accent-on-dark"];
const accentLight = tokens.color["accent-on-light"];

// A cubic Bezier between two anchor points, with both handles drawn: the pen-tool
// picture every vector editor shares. 32 x 32 grid.
function markBody(ink, anchor) {
  return [
    `<g stroke="${ink}" stroke-width="1.5" stroke-linecap="round">`,
    `<path d="M7 25V11M25 7v14"/></g>`,
    `<g fill="${ink}"><circle cx="7" cy="11" r="2.25"/><circle cx="25" cy="21" r="2.25"/></g>`,
    `<path d="M7 25C7 11 25 21 25 7" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`,
    `<g fill="${anchor}"><rect x="3.5" y="21.5" width="7" height="7" rx="1"/><rect x="21.5" y="3.5" width="7" height="7" rx="1"/></g>`,
  ].join("");
}

// Small sizes drop the handles: only the curve and its two anchors.
function smallBody(ink, anchor) {
  return [
    `<path d="M4.5 27.5C4.5 12 27.5 20 27.5 4.5" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`,
    `<g fill="${anchor}"><rect x="0" y="23" width="9" height="9" rx="1.5"/><rect x="23" y="0" width="9" height="9" rx="1.5"/></g>`,
  ].join("");
}

function markSvg(ink, anchor, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" role="img" aria-label="${label}"><title>${label}</title>${markBody(ink, anchor)}</svg>\n`;
}

function faviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" role="img" aria-label="Vectorfy"><title>Vectorfy</title><style>.i{stroke:${black}}.a{fill:${accentLight}}@media (prefers-color-scheme:dark){.i{stroke:${white}}.a{fill:${accent}}}</style>${smallBody("currentColor", "currentColor").replace("<path ", '<path class="i" ').replace("<g ", '<g class="a" ')}</svg>\n`;
}

function tileSvg(size, radius, pad, small) {
  const scale = (size - 2 * pad) / 32;
  const body = small ? smallBody(white, accent) : markBody(white, accent);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="${black}"/><g transform="translate(${pad} ${pad}) scale(${scale})">${body}</g></svg>`;
}

async function png(browser, svg, size, file) {
  const page = await browser.newPage({
    viewport: { width: size, height: size },
  });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`,
  );
  await page.screenshot({ path: file, omitBackground: true });
  await page.close();
}

async function main() {
  const logos = `${root}brand/logos`;
  const favicon = `${root}brand/favicon`;
  await mkdir(logos, { recursive: true });
  await mkdir(favicon, { recursive: true });

  await writeFile(
    `${logos}/mark-black.svg`,
    markSvg(black, black, "Vectorfy mark"),
  );
  await writeFile(
    `${logos}/mark-white.svg`,
    markSvg(white, white, "Vectorfy mark"),
  );
  await writeFile(
    `${logos}/mark-color-light.svg`,
    markSvg(black, accentLight, "Vectorfy mark"),
  );
  await writeFile(
    `${logos}/mark-color-dark.svg`,
    markSvg(white, accent, "Vectorfy mark"),
  );
  await writeFile(`${favicon}/favicon.svg`, faviconSvg());

  const browser = await chromium.launch();
  await png(browser, tileSvg(16, 3, 2, true), 16, `${favicon}/icon-16.png`);
  await png(browser, tileSvg(32, 6, 4, true), 32, `${favicon}/icon-32.png`);
  await png(browser, tileSvg(48, 9, 6, true), 48, `${favicon}/icon-48.png`);
  await png(
    browser,
    tileSvg(180, 0, 34),
    180,
    `${favicon}/apple-touch-icon-180.png`,
  );
  await png(browser, tileSvg(192, 0, 36), 192, `${favicon}/icon-192.png`);
  await png(browser, tileSvg(512, 0, 96), 512, `${favicon}/icon-512.png`);
  await browser.close();

  const pub = `${root}public`;
  await copyFile(`${favicon}/favicon.svg`, `${pub}/favicon.svg`);
  await copyFile(`${favicon}/icon-32.png`, `${pub}/favicon-32x32.png`);
  await copyFile(
    `${favicon}/apple-touch-icon-180.png`,
    `${pub}/apple-touch-icon.png`,
  );
  await copyFile(`${favicon}/icon-192.png`, `${pub}/icon-192.png`);
  await copyFile(`${favicon}/icon-512.png`, `${pub}/icon-512.png`);

  console.log("Wrote brand/logos, brand/favicon and the icons in public/");
}

await main();
