import { parseScene, type Scene } from "./scene";
import {
  type Format,
  MM_PER_UNIT,
  type OutputSettings,
  outputSize,
  physicalScale,
  sizeInMm,
} from "./settings";

const MIME: Record<Format, string> = {
  svg: "image/svg+xml",
  pdf: "application/pdf",
  eps: "application/postscript",
  dxf: "application/dxf",
  png: "image/png",
};

const HAIRLINE_MM = 0.1;
const PNG_DPI = 300;
const MAX_PNG_SIDE = 16384;
const MAX_PNG_PIXELS = 120_000_000;
const PT_PER_MM = 72 / 25.4;

function hairline(scene: Scene, output: OutputSettings): number {
  const mmPerUserUnit =
    physicalScale(output, scene.box) * MM_PER_UNIT[output.unit];
  return HAIRLINE_MM / mmPerUserUnit;
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

function sizeAttributes(scene: Scene, output: OutputSettings) {
  const size = outputSize(output, scene.box);
  const round = (n: number) => String(Math.round(n * 1000) / 1000);
  const unit = output.unit === "px" ? "" : output.unit;
  return {
    width: `${round(size.width)}${unit}`,
    height: `${round(size.height)}${unit}`,
  };
}

export function outlineSvg(
  svg: string,
  output: OutputSettings,
  preview = false,
  color?: string,
): string {
  const scene = parseScene(svg);
  const { box } = scene;
  const { width, height } = sizeAttributes(scene, output);
  const stroke = preview
    ? "1.5"
    : String(Math.round(hairline(scene, output) * 10000) / 10000);
  const effect = preview ? ' vector-effect="non-scaling-stroke"' : "";
  const paths = scene.items
    .map((item) => {
      const hex = color ?? item.fill?.hex ?? item.stroke?.hex ?? "000000";
      const transform = item.transform
        ? ` transform="${escapeAttr(item.transform)}"`
        : "";
      return `<path d="${escapeAttr(item.d)}"${transform}${effect} stroke="#${hex}"/>`;
    })
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.x} ${box.y} ${box.width} ${box.height}" width="${width}" height="${height}">\n<g fill="none" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">\n${paths}\n</g>\n</svg>\n`;
}

export function sizedSvg(svg: string, output: OutputSettings): string {
  if (output.outline) return outlineSvg(svg, output);
  if (output.unit === "px") return svg;
  const document = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = document.documentElement;
  const scene = parseScene(svg);
  const { width, height } = sizeAttributes(scene, output);
  root.setAttribute("width", width);
  root.setAttribute("height", height);
  return new XMLSerializer().serializeToString(document);
}

function pageOptions(scene: Scene, output: OutputSettings) {
  const mm = sizeInMm(output, scene.box);
  return {
    widthPt: mm.width * PT_PER_MM,
    heightPt: mm.height * PT_PER_MM,
    outline: output.outline,
    hairline: hairline(scene, output),
  };
}

export function pngSize(
  box: { width: number; height: number },
  output: OutputSettings,
) {
  let width: number;
  let height: number;
  if (output.unit === "px") {
    width = box.width * output.pngScale;
    height = box.height * output.pngScale;
  } else {
    const mm = sizeInMm(output, box);
    width = (mm.width / 25.4) * PNG_DPI;
    height = (mm.height / 25.4) * PNG_DPI;
  }
  const shrink = Math.min(
    1,
    MAX_PNG_SIDE / Math.max(width, height),
    Math.sqrt(MAX_PNG_PIXELS / Math.max(1, width * height)),
  );
  return {
    width: Math.max(1, Math.round(width * shrink)),
    height: Math.max(1, Math.round(height * shrink)),
  };
}

async function rasterize(svg: string, output: OutputSettings): Promise<Blob> {
  const scene = parseScene(svg);
  const { width, height } = pngSize(scene.box, output);
  const source = sizedSvg(svg, output);
  const url = URL.createObjectURL(new Blob([source], { type: MIME.svg }));
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D is not available.");
    context.drawImage(image, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("PNG failed."))),
        MIME.png,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function render(
  svg: string,
  output: OutputSettings,
): Promise<Blob> {
  switch (output.format) {
    case "svg":
      return new Blob([sizedSvg(svg, output)], { type: MIME.svg });
    case "png":
      return rasterize(svg, output);
    case "dxf": {
      const { svgToDxf } = await import("./svg-to-dxf");
      const scene = parseScene(svg);
      const text = svgToDxf(svg, {
        scale: physicalScale(output, scene.box),
        mode: output.dxfMode,
      });
      return new Blob([text], { type: MIME.dxf });
    }
    case "pdf": {
      const { writePdf } = await import("./pdf");
      const scene = parseScene(svg);
      const bytes = writePdf(scene, pageOptions(scene, output));
      return new Blob([bytes as BlobPart], { type: MIME.pdf });
    }
    case "eps": {
      const { writeEps } = await import("./eps");
      const scene = parseScene(svg);
      return new Blob([writeEps(scene, pageOptions(scene, output))], {
        type: MIME.eps,
      });
    }
  }
}

export async function zip(
  files: { name: string; blob: Blob }[],
): Promise<Blob> {
  const { zipSync } = await import("fflate");
  const entries: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  for (const file of files) {
    let name = file.name;
    let n = 2;
    while (used.has(name)) {
      name = file.name.replace(/(\.[^.]+)?$/, ` (${n++})$1`);
    }
    used.add(name);
    entries[name] = new Uint8Array(await file.blob.arrayBuffer());
  }
  return new Blob([zipSync(entries, { level: 6 }) as BlobPart], {
    type: "application/zip",
  });
}
