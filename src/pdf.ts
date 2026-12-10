import { zlibSync } from "fflate";
import { draws, num, type PageOptions, pathOps, place } from "./pages";
import type { Scene } from "./scene";

const encoder = new TextEncoder();

export function writePdf(
  scene: Scene,
  options: PageOptions,
  compress = true,
): Uint8Array {
  const { scale, dx, dy } = place(scene, options);
  const states = new Map<string, string>();
  const state = (fill: number, stroke: number) => {
    const key = `${num(fill)} ${num(stroke)}`;
    let name = states.get(key);
    if (!name) {
      name = `G${states.size}`;
      states.set(key, name);
    }
    return name;
  };

  const body: string[] = [
    `q ${num(scale)} 0 0 ${num(-scale)} ${num(dx)} ${num(dy)} cm`,
  ];
  for (const draw of draws(scene, options)) {
    if (draw.path.length === 0) continue;
    const parts: string[] = ["q"];
    const fillAlpha = draw.fill?.alpha ?? 1;
    const strokeAlpha = draw.stroke?.alpha ?? 1;
    if (fillAlpha < 1 || strokeAlpha < 1) {
      parts.push(`/${state(fillAlpha, strokeAlpha)} gs`);
    }
    if (draw.fill) parts.push(`${draw.fill.color.map(num).join(" ")} rg`);
    if (draw.stroke) {
      const s = draw.stroke;
      parts.push(
        `${s.color.map(num).join(" ")} RG ${num(s.width)} w ${s.cap} J ${s.join} j`,
      );
    }
    parts.push(pathOps(draw.path, { m: "m", l: "l", c: "c", h: "h" }));
    const star = draw.evenOdd ? "*" : "";
    if (draw.fill && draw.stroke) parts.push(`B${star}`);
    else if (draw.fill) parts.push(`f${star}`);
    else parts.push("S");
    parts.push("Q");
    body.push(parts.join("\n"));
  }
  body.push("Q");

  const raw = encoder.encode(body.join("\n"));
  const stream = compress ? zlibSync(raw, { level: 9 }) : raw;
  const extGState = [...states]
    .map(([key, name]) => {
      const [ca, CA] = key.split(" ");
      return `/${name} << /Type /ExtGState /ca ${ca} /CA ${CA} >>`;
    })
    .join(" ");

  const objects: (string | Uint8Array)[][] = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"],
    [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(options.widthPt)} ${num(options.heightPt)}] /Resources << /ExtGState << ${extGState} >> >> /Contents 4 0 R >>`,
    ],
    [
      `<< /Length ${stream.length}${compress ? " /Filter /FlateDecode" : ""} >>\nstream\n`,
      stream,
      "\nendstream",
    ],
    ["<< /Producer (Vectorfy) /Creator (Vectorfy) >>"],
  ];

  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };

  push("%PDF-1.4\n%âãÏÓ\n");
  const offsets: number[] = [];
  objects.forEach((parts, index) => {
    offsets.push(length);
    push(`${index + 1} 0 obj\n`);
    for (const part of parts) push(part);
    push("\nendobj\n");
  });
  const xref = length;
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) {
    push(`${String(offset).padStart(10, "0")} 00000 n \n`);
  }
  push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );

  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
