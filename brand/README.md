# Vectorfy brand kit

The mark is the pen-tool picture every vector editor shares: one cubic Bezier curve between two square anchor points, with both handles drawn. It says what the product does (pixels in, editable curves out) without a word.

## Files

| Path | What it is |
| --- | --- |
| `logos/mark-color-light.svg`, `mark-color-dark.svg` | The mark with accent anchors, for light and dark backgrounds |
| `logos/mark-black.svg`, `mark-white.svg` | One-color mark, for print, engraving, embossing and anywhere color is not available |
| `favicon/favicon.svg` | Simplified mark without handles, switching with `prefers-color-scheme` |
| `favicon/icon-16.png`, `icon-32.png`, `icon-48.png` | Small dark tiles with the simplified mark |
| `favicon/apple-touch-icon-180.png`, `icon-192.png`, `icon-512.png` | Full-bleed dark tiles with the full mark |
| `tokens.css`, `tokens.json` | Colors, fonts, fluid spacing and type scale |
| `contrast.md` | WCAG contrast of every color pair in use |
| `icons/` | Outline icons copied into the site's sprite |
| `scripts/build-logos.mjs` | Writes everything in `logos/` and `favicon/` and copies the served icons into `public/` |
| `scripts/contrast.mjs` | Writes `contrast.md` from `tokens.json` |

The header logo is the same mark, inline, followed by the name "Vectorfy" set in the interface font at weight 800.

## Color

- The curve and handles take the text color: near-black `#0f1115` on light, white on dark.
- The anchors take the accent: `#b03a0a` on light, `#ff8a5c` on dark. The accent is the orange-red of a laser cut line, a nod to the cutting and CNC users the DXF export serves.
- There are two accents because `#ff8a5c` is too light for text on white and `#b03a0a` is too dark on black. See `contrast.md`.
- Where only one color is possible, use `mark-black.svg` or `mark-white.svg`.

## Use

- Keep clear space of one anchor width on every side.
- Minimum size: 16 px for the favicon mark, 24 px for the full mark with handles.
- Don't redraw, rotate, outline or recolor the mark beyond the variants above.

## Rebuilding

```sh
node brand/scripts/build-logos.mjs
node brand/scripts/contrast.mjs
```
