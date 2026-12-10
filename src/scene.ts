import svgpath from "svgpath";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Paint {
  hex: string;
  alpha: number;
}

export interface Stroke extends Paint {
  width: number;
  cap: "butt" | "round" | "square";
  join: "miter" | "round" | "bevel";
}

export interface Item {
  d: string;
  transform: string;
  fill?: Paint;
  stroke?: Stroke;
  evenOdd: boolean;
}

export interface Scene {
  box: Box;
  items: Item[];
}

const NOT_RENDERED = new Set([
  "defs",
  "metadata",
  "title",
  "desc",
  "clipPath",
  "mask",
  "symbol",
  "style",
  "linearGradient",
  "radialGradient",
  "pattern",
]);

const NAMED: Record<string, string> = {
  black: "000000",
  white: "FFFFFF",
  red: "FF0000",
  green: "008000",
  blue: "0000FF",
  yellow: "FFFF00",
  gray: "808080",
  grey: "808080",
};

const MAX_USE_DEPTH = 8;

export function parseColor(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const v = value.trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
  if (short) {
    return `${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toUpperCase();
  }
  const long = /^#([0-9a-f]{6})$/.exec(v);
  if (long) return long[1]?.toUpperCase();
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(v);
  if (rgb) {
    return rgb
      .slice(1, 4)
      .map((n) =>
        Math.min(255, Number(n)).toString(16).padStart(2, "0").toUpperCase(),
      )
      .join("");
  }
  return NAMED[v];
}

function numberAttr(value: string | null | undefined, fallback = 0): number {
  const n = Number.parseFloat(value ?? "");
  return Number.isFinite(n) ? n : fallback;
}

export function rectPath(
  x: number,
  y: number,
  width: number,
  height: number,
  rx = 0,
  ry = rx,
): string {
  const cx = Math.min(Math.max(rx, 0), width / 2);
  const cy = Math.min(Math.max(ry, 0), height / 2);
  if (cx === 0 || cy === 0) {
    return `M${x},${y}H${x + width}V${y + height}H${x}Z`;
  }
  const arc = (dx: number, dy: number) => `A${cx},${cy} 0 0 1 ${dx},${dy}`;
  return [
    `M${x + cx},${y}`,
    `H${x + width - cx}`,
    arc(x + width, y + cy),
    `V${y + height - cy}`,
    arc(x + width - cx, y + height),
    `H${x + cx}`,
    arc(x, y + height - cy),
    `V${y + cy}`,
    arc(x + cx, y),
    "Z",
  ].join("");
}

export function ellipsePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): string {
  return `M${cx - rx},${cy}A${rx},${ry} 0 1 0 ${cx + rx},${cy}A${rx},${ry} 0 1 0 ${cx - rx},${cy}Z`;
}

function pathData(element: Element): string | undefined {
  const n = (name: string, fallback = 0) =>
    numberAttr(element.getAttribute(name), fallback);
  switch (element.localName) {
    case "path":
      return element.getAttribute("d") ?? undefined;
    case "rect": {
      const rx = n("rx", n("ry"));
      return rectPath(n("x"), n("y"), n("width"), n("height"), rx, n("ry", rx));
    }
    case "circle":
      return ellipsePath(n("cx"), n("cy"), n("r"), n("r"));
    case "ellipse":
      return ellipsePath(n("cx"), n("cy"), n("rx"), n("ry"));
    case "polygon":
    case "polyline": {
      const points = (element.getAttribute("points") ?? "").trim();
      if (!points) return undefined;
      return `M${points}${element.localName === "polygon" ? "Z" : ""}`;
    }
    case "line":
      return `M${n("x1")},${n("y1")}L${n("x2")},${n("y2")}`;
    default:
      return undefined;
  }
}

function viewBox(svg: Element): Box {
  const parts = (svg.getAttribute("viewBox") ?? "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  if (parts.length === 4 && parts.every(Number.isFinite)) {
    const [x = 0, y = 0, width = 0, height = 0] = parts;
    return { x, y, width, height };
  }
  return {
    x: 0,
    y: 0,
    width: numberAttr(svg.getAttribute("width")),
    height: numberAttr(svg.getAttribute("height")),
  };
}

interface Style {
  fill: string;
  stroke: string;
  strokeWidth: number;
  cap: string;
  join: string;
  fillRule: string;
  fillOpacity: number;
  strokeOpacity: number;
  opacity: number;
  display: string;
}

function read(element: Element, name: string): string | undefined {
  const style = element.getAttribute("style");
  if (style) {
    for (const part of style.split(";")) {
      const [key, ...rest] = part.split(":");
      if (key?.trim() === name) return rest.join(":").trim();
    }
  }
  return element.getAttribute(name) ?? undefined;
}

function inherit(element: Element, parent: Style): Style {
  return {
    fill: read(element, "fill") ?? parent.fill,
    stroke: read(element, "stroke") ?? parent.stroke,
    strokeWidth: numberAttr(read(element, "stroke-width"), parent.strokeWidth),
    cap: read(element, "stroke-linecap") ?? parent.cap,
    join: read(element, "stroke-linejoin") ?? parent.join,
    fillRule: read(element, "fill-rule") ?? parent.fillRule,
    fillOpacity: numberAttr(read(element, "fill-opacity"), parent.fillOpacity),
    strokeOpacity: numberAttr(
      read(element, "stroke-opacity"),
      parent.strokeOpacity,
    ),
    opacity: parent.opacity * numberAttr(read(element, "opacity"), 1),
    display: read(element, "display") ?? "inline",
  };
}

function oneOf<T extends string>(value: string, list: T[], fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export function transformScale(transform: string): number {
  if (!transform.trim()) return 1;
  let points: number[] = [];
  svgpath("M0 0L1 0L0 1")
    .transform(transform)
    .iterate((segment) => {
      points.push(segment[1] as number, segment[2] as number);
    });
  points = points.slice(0, 6);
  const [x0 = 0, y0 = 0, x1 = 1, y1 = 0, x2 = 0, y2 = 1] = points;
  const det = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  return Math.sqrt(Math.abs(det));
}

export function parseScene(svg: string): Scene {
  const document = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = document.documentElement;
  if (root.localName !== "svg") {
    throw new Error("The vector result is not a valid SVG.");
  }

  const items: Item[] = [];

  function paint(value: string): string | undefined {
    if (value === "none") return undefined;
    const ref = /^url\(\s*['"]?#([^'")]+)['"]?\s*\)/.exec(value.trim());
    if (!ref) return parseColor(value);
    const stop = document.getElementById(ref[1] ?? "")?.querySelector("stop");
    return (stop && parseColor(read(stop, "stop-color"))) ?? "000000";
  }

  function walk(
    element: Element,
    transform: string,
    parent: Style,
    useDepth: number,
  ) {
    if (NOT_RENDERED.has(element.localName)) return;
    const style = inherit(element, parent);
    if (style.display === "none") return;
    const own = element.getAttribute("transform");
    const combined = own ? `${transform} ${own}` : transform;

    if (element.localName === "use") {
      if (useDepth >= MAX_USE_DEPTH) return;
      const href =
        element.getAttribute("href") ??
        element.getAttributeNS("http://www.w3.org/1999/xlink", "href");
      const target = href?.startsWith("#")
        ? document.getElementById(href.slice(1))
        : null;
      if (!target) return;
      const offset = `translate(${numberAttr(element.getAttribute("x"))},${numberAttr(element.getAttribute("y"))})`;
      walk(target, `${combined} ${offset}`, style, useDepth + 1);
      return;
    }

    const d = pathData(element);
    if (d !== undefined) {
      if (!d.trim()) return;
      const fillHex = paint(style.fill);
      const strokeHex = paint(style.stroke);
      const fillAlpha = style.opacity * style.fillOpacity;
      const strokeAlpha = style.opacity * style.strokeOpacity;
      const scale = transformScale(combined);
      const item: Item = {
        d,
        transform: combined.trim(),
        evenOdd: style.fillRule === "evenodd",
      };
      if (fillHex && fillAlpha > 0)
        item.fill = { hex: fillHex, alpha: fillAlpha };
      if (strokeHex && strokeAlpha > 0 && style.strokeWidth > 0) {
        item.stroke = {
          hex: strokeHex,
          alpha: strokeAlpha,
          width: style.strokeWidth * scale,
          cap: oneOf(style.cap, ["butt", "round", "square"], "butt"),
          join: oneOf(style.join, ["miter", "round", "bevel"], "miter"),
        };
      }
      if (item.fill || item.stroke) items.push(item);
      return;
    }

    for (const child of element.children) {
      walk(child, combined, style, useDepth);
    }
  }

  const base: Style = {
    fill: "#000000",
    stroke: "none",
    strokeWidth: 1,
    cap: "butt",
    join: "miter",
    fillRule: "nonzero",
    fillOpacity: 1,
    strokeOpacity: 1,
    opacity: 1,
    display: "inline",
  };
  const rootStyle = inherit(root, base);
  for (const child of root.children) {
    walk(child, root.getAttribute("transform") ?? "", rootStyle, 0);
  }
  return { box: viewBox(root), items };
}

export type Command =
  | ["M", number, number]
  | ["L", number, number]
  | ["C", number, number, number, number, number, number]
  | ["Z"];

export function commands(item: Item): Command[] {
  const out: Command[] = [];
  let lastX = 0;
  let lastY = 0;
  let startX = 0;
  let startY = 0;
  svgpath(item.d)
    .transform(item.transform)
    .abs()
    .unshort()
    .unarc()
    .iterate((s) => {
      switch (s[0]) {
        case "M":
          out.push(["M", s[1], s[2]]);
          lastX = startX = s[1];
          lastY = startY = s[2];
          break;
        case "L":
          out.push(["L", s[1], s[2]]);
          lastX = s[1];
          lastY = s[2];
          break;
        case "H":
          out.push(["L", s[1], lastY]);
          lastX = s[1];
          break;
        case "V":
          out.push(["L", lastX, s[1]]);
          lastY = s[1];
          break;
        case "C":
          out.push(["C", s[1], s[2], s[3], s[4], s[5], s[6]]);
          lastX = s[5];
          lastY = s[6];
          break;
        case "Q": {
          const [, qx, qy, x, y] = s;
          out.push([
            "C",
            lastX + (2 / 3) * (qx - lastX),
            lastY + (2 / 3) * (qy - lastY),
            x + (2 / 3) * (qx - x),
            y + (2 / 3) * (qy - y),
            x,
            y,
          ]);
          lastX = x;
          lastY = y;
          break;
        }
        case "Z":
        case "z":
          out.push(["Z"]);
          lastX = startX;
          lastY = startY;
          break;
      }
    });
  return out;
}

export function rgb(hex: string): [number, number, number] {
  return [0, 2, 4].map(
    (i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255,
  ) as [number, number, number];
}
