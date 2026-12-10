import { type DxfOptions, writeDxf } from "./dxf";
import { parseScene } from "./scene";

export function svgToDxf(svg: string, options: DxfOptions = {}): string {
  const scene = parseScene(svg);
  const shapes = scene.items.map((item) => ({
    d: item.d,
    transform: item.transform,
    color: `#${(item.fill ?? item.stroke)?.hex ?? "000000"}`,
  }));
  return writeDxf(shapes, scene.box, options);
}
