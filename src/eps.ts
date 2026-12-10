import { draws, num, type PageOptions, pathOps, place } from "./pages";
import type { Scene } from "./scene";

function onWhite(color: [number, number, number], alpha: number) {
  return color.map((c) => num(1 - alpha * (1 - c))).join(" ");
}

export function writeEps(scene: Scene, options: PageOptions): string {
  const { scale, dx, dy } = place(scene, options);
  const lines = [
    "%!PS-Adobe-3.0 EPSF-3.0",
    `%%BoundingBox: 0 0 ${Math.ceil(options.widthPt)} ${Math.ceil(options.heightPt)}`,
    `%%HiResBoundingBox: 0 0 ${num(options.widthPt)} ${num(options.heightPt)}`,
    "%%Creator: Vectorfy",
    "%%LanguageLevel: 2",
    "%%Pages: 1",
    "%%EndComments",
    "gsave",
    `[${num(scale)} 0 0 ${num(-scale)} ${num(dx)} ${num(dy)}] concat`,
  ];
  for (const draw of draws(scene, options)) {
    if (draw.path.length === 0) continue;
    const path = pathOps(draw.path, {
      m: "moveto",
      l: "lineto",
      c: "curveto",
      h: "closepath",
    });
    lines.push("newpath", path);
    if (draw.fill) {
      const fill = `${onWhite(draw.fill.color, draw.fill.alpha)} setrgbcolor ${draw.evenOdd ? "eofill" : "fill"}`;
      lines.push(draw.stroke ? `gsave ${fill} grestore` : fill);
    }
    if (draw.stroke) {
      const s = draw.stroke;
      lines.push(
        `${num(s.width)} setlinewidth ${s.cap} setlinecap ${s.join} setlinejoin ${onWhite(s.color, s.alpha)} setrgbcolor stroke`,
      );
    }
  }
  lines.push("grestore", "showpage", "%%EOF", "");
  return lines.join("\n");
}
