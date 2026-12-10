import svgpath from "svgpath";
import { type Box, parseColor } from "./scene";

export type { Box };

export interface Point {
  x: number;
  y: number;
}

export interface Contour {
  points: Point[];
  closed: boolean;
}

export interface Shape {
  d: string;
  transform: string;
  color: string;
}

export interface Circle {
  center: Point;
  radius: number;
}

export type Primitive =
  | { kind: "line"; a: Point; b: Point }
  | { kind: "circle"; center: Point; radius: number }
  | {
      kind: "arc";
      center: Point;
      radius: number;
      start: Point;
      end: Point;
      positive: boolean;
    };

interface Subpath extends Contour {
  segments: Primitive[];
}

const MAX_DEPTH = 16;
const TAU = Math.PI * 2;
const CLOSE_GAP = 1;
const MIN_SWEEP = Math.PI / 9;

function distanceToChord(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / length;
}

function mid(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function same(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9;
}

function angle(p: Point, center: Point): number {
  return Math.atan2(p.y - center.y, p.x - center.x);
}

function turn(value: number): number {
  return ((value % TAU) + TAU) % TAU;
}

function flattenCubic(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  tolerance: number,
  out: Point[],
  depth = 0,
) {
  const flat =
    Math.max(distanceToChord(p1, p0, p3), distanceToChord(p2, p0, p3)) <=
    tolerance;
  if (flat || depth >= MAX_DEPTH) {
    out.push(p3);
    return;
  }
  const p01 = mid(p0, p1);
  const p12 = mid(p1, p2);
  const p23 = mid(p2, p3);
  const p012 = mid(p01, p12);
  const p123 = mid(p12, p23);
  const center = mid(p012, p123);
  flattenCubic(p0, p01, p012, center, tolerance, out, depth + 1);
  flattenCubic(center, p123, p23, p3, tolerance, out, depth + 1);
}

function cubicAt(p0: Point, p1: Point, p2: Point, p3: Point, t: number) {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

function circumcircle(a: Point, b: Point, c: Point): Circle | undefined {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-9) return undefined;
  const a2 = a.x ** 2 + a.y ** 2;
  const b2 = b.x ** 2 + b.y ** 2;
  const c2 = c.x ** 2 + c.y ** 2;
  const center = {
    x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d,
    y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d,
  };
  return { center, radius: Math.hypot(a.x - center.x, a.y - center.y) };
}

function arcThrough(start: Point, middle: Point, end: Point, circle: Circle) {
  const a0 = angle(start, circle.center);
  return {
    kind: "arc" as const,
    ...circle,
    start,
    end,
    positive:
      turn(angle(middle, circle.center) - a0) <
      turn(angle(end, circle.center) - a0),
  };
}

export function cubicArc(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  tolerance: number,
): Primitive | undefined {
  if (same(p0, p3)) return undefined;
  const middle = cubicAt(p0, p1, p2, p3, 0.5);
  const circle = circumcircle(p0, middle, p3);
  if (!circle) return undefined;
  const limit = Math.max(tolerance, circle.radius * 5e-4);
  for (let t = 0.125; t < 1; t += 0.125) {
    const p = cubicAt(p0, p1, p2, p3, t);
    const off = Math.hypot(p.x - circle.center.x, p.y - circle.center.y);
    if (Math.abs(off - circle.radius) > limit) return undefined;
  }
  return arcThrough(p0, middle, p3, circle);
}

export function svgArcCircle(
  from: Point,
  to: Point,
  rx: number,
  ry: number,
  large: number,
  sweep: number,
): Circle | undefined {
  const scale = Math.max(Math.abs(rx), Math.abs(ry), 1);
  if (Math.abs(Math.abs(rx) - Math.abs(ry)) > 1e-6 * scale) return undefined;
  const hx = (from.x - to.x) / 2;
  const hy = (from.y - to.y) / 2;
  const h2 = hx * hx + hy * hy;
  let radius = Math.abs(rx);
  if (radius === 0 || h2 === 0) return undefined;
  if (h2 > radius * radius) radius = Math.sqrt(h2);
  const sign = large !== sweep ? 1 : -1;
  const coef = sign * Math.sqrt(Math.max(0, (radius * radius - h2) / h2));
  return {
    center: {
      x: coef * hy + (from.x + to.x) / 2,
      y: -coef * hx + (from.y + to.y) / 2,
    },
    radius,
  };
}

function tracePath(d: string, transform: string, tolerance: number) {
  const subpaths: Subpath[] = [];
  let current: Subpath | undefined;
  let start: Point = { x: 0, y: 0 };
  let last: Point = { x: 0, y: 0 };

  const begin = (point: Point) => {
    current = { points: [point], segments: [], closed: false };
    subpaths.push(current);
    start = point;
    last = point;
  };
  const open = (): Subpath => {
    if (!current) begin(last);
    return current as Subpath;
  };
  const asLines = (subpath: Subpath, from: number) => {
    for (let i = Math.max(from, 1); i < subpath.points.length; i++) {
      const a = subpath.points[i - 1] as Point;
      const b = subpath.points[i] as Point;
      subpath.segments.push({ kind: "line", a, b });
    }
  };
  const lineTo = (point: Point) => {
    const subpath = open();
    subpath.points.push(point);
    subpath.segments.push({ kind: "line", a: last, b: point });
    last = point;
  };
  const curveTo = (p1: Point, p2: Point, end: Point) => {
    const subpath = open();
    const from = subpath.points.length;
    flattenCubic(last, p1, p2, end, tolerance, subpath.points);
    const arc = cubicArc(last, p1, p2, end, tolerance);
    if (arc) subpath.segments.push(arc);
    else asLines(subpath, from);
    last = end;
  };
  const arcTo = (segment: (string | number)[]) => {
    const [, rx, ry, , large, sweep, x, y] = segment as number[];
    const end = { x: x as number, y: y as number };
    const subpath = open();
    const from = subpath.points.length;
    svgpath(`M${last.x} ${last.y}A${segment.slice(1).join(" ")}`)
      .unarc()
      .iterate((part, _index, px, py) => {
        const p0 = { x: px, y: py };
        if (part[0] === "C") {
          flattenCubic(
            p0,
            { x: part[1], y: part[2] },
            { x: part[3], y: part[4] },
            { x: part[5], y: part[6] },
            tolerance,
            subpath.points,
          );
        } else if (part[0] === "L") {
          subpath.points.push({ x: part[1], y: part[2] });
        }
      });
    const circle = svgArcCircle(
      last,
      end,
      rx as number,
      ry as number,
      large as number,
      sweep as number,
    );
    if (circle) {
      subpath.segments.push({
        kind: "arc",
        ...circle,
        start: last,
        end,
        positive: sweep === 1,
      });
    } else {
      asLines(subpath, from);
    }
    last = end;
  };

  svgpath(d)
    .transform(transform)
    .abs()
    .unshort()
    .iterate((segment) => {
      switch (segment[0]) {
        case "M":
          begin({ x: segment[1], y: segment[2] });
          break;
        case "L":
          lineTo({ x: segment[1], y: segment[2] });
          break;
        case "H":
          lineTo({ x: segment[1], y: last.y });
          break;
        case "V":
          lineTo({ x: last.x, y: segment[1] });
          break;
        case "C":
          curveTo(
            { x: segment[1], y: segment[2] },
            { x: segment[3], y: segment[4] },
            { x: segment[5], y: segment[6] },
          );
          break;
        case "Q": {
          const control = { x: segment[1], y: segment[2] };
          const end = { x: segment[3], y: segment[4] };
          curveTo(
            {
              x: last.x + (2 / 3) * (control.x - last.x),
              y: last.y + (2 / 3) * (control.y - last.y),
            },
            {
              x: end.x + (2 / 3) * (control.x - end.x),
              y: end.y + (2 / 3) * (control.y - end.y),
            },
            end,
          );
          break;
        }
        case "A":
          arcTo(segment);
          break;
        case "Z":
        case "z":
          if (current) {
            current.closed = true;
            if (!same(last, start)) {
              current.segments.push({ kind: "line", a: last, b: start });
            }
          }
          current = undefined;
          last = start;
          break;
      }
    });

  for (const subpath of subpaths) {
    const first = subpath.points[0];
    const end = subpath.points.at(-1);
    if (subpath.closed && subpath.points.length > 1 && first && end) {
      if (same(first, end)) subpath.points.pop();
    }
  }
  return subpaths.filter((subpath) => subpath.points.length > 1);
}

export function flattenPath(
  d: string,
  transform: string,
  tolerance: number,
): Contour[] {
  return tracePath(d, transform, tolerance).map(({ points, closed }) => ({
    points,
    closed,
  }));
}

function resample(points: Point[], count: number): Point[] {
  const ring = [...points, points[0] as Point];
  const lengths = [0];
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1] as Point;
    const b = ring[i] as Point;
    lengths.push((lengths[i - 1] as number) + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths.at(-1) as number;
  const out: Point[] = [];
  let j = 1;
  for (let k = 0; k < count; k++) {
    const at = (total * k) / count;
    while ((lengths[j] as number) < at) j++;
    const a = ring[j - 1] as Point;
    const b = ring[j] as Point;
    const span = (lengths[j] as number) - (lengths[j - 1] as number);
    const t = span === 0 ? 0 : (at - (lengths[j - 1] as number)) / span;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

function kasa(points: Point[]): Circle | undefined {
  const n = points.length;
  if (n < 3) return undefined;
  let mx = 0;
  let my = 0;
  for (const p of points) {
    mx += p.x / n;
    my += p.y / n;
  }
  let suu = 0;
  let svv = 0;
  let suv = 0;
  let su3 = 0;
  let sv3 = 0;
  let suvv = 0;
  let svuu = 0;
  for (const p of points) {
    const u = p.x - mx;
    const v = p.y - my;
    suu += u * u;
    svv += v * v;
    suv += u * v;
    su3 += u * u * u;
    sv3 += v * v * v;
    suvv += u * v * v;
    svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-9) return undefined;
  const bu = (su3 + suvv) / 2;
  const bv = (sv3 + svuu) / 2;
  const uc = (bu * svv - bv * suv) / det;
  const vc = (bv * suu - bu * suv) / det;
  const center = { x: uc + mx, y: vc + my };
  const radius = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
  return Number.isFinite(radius) ? { center, radius } : undefined;
}

export function fitCircle(outline: Point[]): Circle | undefined {
  if (outline.length < 20) return undefined;
  const even = resample(outline, 64);
  const fit = kasa(even);
  if (!fit || !(fit.radius >= 1)) return undefined;
  const { center, radius } = fit;
  const limit = Math.min(Math.max(1.5, radius * 0.06), radius * 0.2);
  const off = (p: Point) =>
    Math.abs(Math.hypot(p.x - center.x, p.y - center.y) - radius);
  const rms = Math.sqrt(
    even.reduce((sum, p) => sum + off(p) ** 2, 0) / even.length,
  );
  if (rms > Math.min(Math.max(0.45, radius * 0.012), radius * 0.1)) {
    return undefined;
  }
  const angles: number[] = [];
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i] as Point;
    const q = outline[(i + 1) % outline.length] as Point;
    if (off(p) > limit || off(mid(p, q)) > limit) return undefined;
    angles.push(turn(angle(p, center)));
  }
  angles.sort((a, b) => a - b);
  let gap = TAU - ((angles.at(-1) as number) - (angles[0] as number));
  for (let i = 1; i < angles.length; i++) {
    gap = Math.max(gap, (angles[i] as number) - (angles[i - 1] as number));
  }
  return gap <= Math.PI / 4 ? { center, radius } : undefined;
}

function nearlyClosed(subpath: Subpath): boolean {
  if (subpath.closed) return true;
  const first = subpath.points[0];
  const last = subpath.points.at(-1);
  return (
    subpath.points.length > 3 &&
    first !== undefined &&
    last !== undefined &&
    Math.hypot(first.x - last.x, first.y - last.y) <= CLOSE_GAP
  );
}

function wholeCircle(subpath: Subpath): Circle | undefined {
  if (!nearlyClosed(subpath)) return undefined;
  const [first] = subpath.segments;
  if (
    first?.kind === "arc" &&
    subpath.segments.every(
      (s) =>
        s.kind === "arc" &&
        Math.abs(s.radius - first.radius) < 1e-6 * first.radius &&
        same(s.center, first.center),
    )
  ) {
    return { center: first.center, radius: first.radius };
  }
  return fitCircle(subpath.points);
}

function continues(a: Primitive, b: Primitive): boolean {
  return (
    a.kind === "line" &&
    b.kind === "line" &&
    same(a.b, b.a) &&
    distanceToChord(a.b, a.a, b.b) <= 1e-3 &&
    (a.b.x - a.a.x) * (b.b.x - b.a.x) + (a.b.y - a.a.y) * (b.b.y - b.a.y) > 0
  );
}

function mergeLines(segments: Primitive[], closed: boolean): Primitive[] {
  const out: Primitive[] = [];
  for (const segment of segments) {
    if (segment.kind === "line" && same(segment.a, segment.b)) continue;
    const previous = out.at(-1);
    if (previous?.kind === "line" && continues(previous, segment)) {
      previous.b = (segment as { b: Point }).b;
    } else {
      out.push({ ...segment });
    }
  }
  const first = out[0];
  const end = out.at(-1);
  if (closed && out.length > 2 && first && end && continues(end, first)) {
    if (end.kind === "line" && first.kind === "line") first.a = end.a;
    out.pop();
  }
  return out;
}

function samples(segment: Primitive): Point[] {
  if (segment.kind === "line")
    return [segment.a, mid(segment.a, segment.b), segment.b];
  if (segment.kind === "circle") return [];
  const a0 = angle(segment.start, segment.center);
  let sweep = turn(angle(segment.end, segment.center) - a0);
  if (!segment.positive) sweep -= TAU;
  const out: Point[] = [];
  const steps = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 12)));
  for (let k = 0; k <= steps; k++) {
    const a = a0 + (sweep * k) / steps;
    out.push({
      x: segment.center.x + segment.radius * Math.cos(a),
      y: segment.center.y + segment.radius * Math.sin(a),
    });
  }
  return out;
}

function arcTolerance(radius: number): number {
  return Math.min(Math.max(0.6, radius * 0.015), radius * 0.15);
}

interface Run {
  circle: Circle;
  sweep: number;
}

function fitRun(points: Point[]): Run | undefined {
  const circle = kasa(points);
  if (!circle || !(circle.radius >= 1)) return undefined;
  const limit = arcTolerance(circle.radius);
  let sweep = 0;
  let sign = 0;
  let previous = angle(points[0] as Point, circle.center);
  for (const p of points) {
    const off = Math.hypot(p.x - circle.center.x, p.y - circle.center.y);
    if (Math.abs(off - circle.radius) > limit) return undefined;
    const a = angle(p, circle.center);
    let step = a - previous;
    if (step > Math.PI) step -= TAU;
    if (step < -Math.PI) step += TAU;
    previous = a;
    if (Math.abs(step) < 1e-9) continue;
    const s = Math.sign(step);
    if (sign === 0) sign = s;
    else if (s !== sign && Math.abs(step) > Math.PI / 90) return undefined;
    sweep += step;
  }
  if (Math.abs(sweep) > TAU + Math.PI / 18) return undefined;
  return { circle, sweep };
}

function onCircle(p: Point, circle: Circle): Point {
  const a = angle(p, circle.center);
  return {
    x: circle.center.x + circle.radius * Math.cos(a),
    y: circle.center.y + circle.radius * Math.sin(a),
  };
}

function bulge(points: Point[], circle: Circle): boolean {
  const first = points[0] as Point;
  const last = points.at(-1) as Point;
  const limit = arcTolerance(circle.radius);
  return points.some((p) => distanceToChord(p, first, last) > limit);
}

export function fitArcs(segments: Primitive[]): Primitive[] {
  const out: Primitive[] = [];
  let i = 0;
  while (i < segments.length) {
    let points = samples(segments[i] as Primitive);
    let best: { end: number; run: Run; points: Point[] } | undefined;
    for (let j = i + 1; j < segments.length; j++) {
      const next = [...points, ...samples(segments[j] as Primitive).slice(1)];
      const run = fitRun(next);
      if (!run) break;
      points = next;
      const count = j - i + 1;
      if (
        count >= 3 &&
        Math.abs(run.sweep) >= MIN_SWEEP &&
        bulge(points, run.circle)
      ) {
        best = { end: j, run, points };
      }
    }
    if (best) {
      const { circle, sweep } = best.run;
      out.push({
        kind: "arc",
        ...circle,
        start: onCircle(best.points[0] as Point, circle),
        end: onCircle(best.points.at(-1) as Point, circle),
        positive: sweep > 0,
      });
      i = best.end + 1;
    } else {
      out.push(segments[i] as Primitive);
      i++;
    }
  }
  for (let k = 0; k < out.length; k++) {
    const arc = out[k] as Primitive;
    if (arc.kind !== "arc") continue;
    const before = out[k - 1];
    const after = out[k + 1];
    if (before?.kind === "line") out[k - 1] = { ...before, b: arc.start };
    if (after?.kind === "line") out[k + 1] = { ...after, a: arc.end };
  }
  return out;
}

function sameCircle(a: Circle, b: Circle): boolean {
  const limit = arcTolerance(Math.max(a.radius, b.radius));
  return (
    Math.abs(a.radius - b.radius) <= limit &&
    Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y) <= limit
  );
}

function closedArcs(list: Primitive[]): Circle | undefined {
  const [first] = list;
  if (first?.kind !== "arc") return undefined;
  let length = 0;
  let x = 0;
  let y = 0;
  let r = 0;
  for (const p of list) {
    if (p.kind !== "arc" || !sameCircle(p, first)) return undefined;
    let sweep = turn(angle(p.end, p.center) - angle(p.start, p.center));
    if (!p.positive) sweep = TAU - sweep;
    const w = sweep * p.radius;
    length += w;
    x += p.center.x * w;
    y += p.center.y * w;
    r += p.radius * w;
  }
  if (length < first.radius * (TAU - Math.PI / 6)) return undefined;
  return { center: { x: x / length, y: y / length }, radius: r / length };
}

export function primitives(
  d: string,
  transform: string,
  tolerance: number,
): Primitive[] {
  return tracePath(d, transform, tolerance).flatMap((subpath) => {
    const circle = wholeCircle(subpath);
    if (circle) return [{ kind: "circle" as const, ...circle }];
    const closed = nearlyClosed(subpath);
    const fitted = fitArcs(mergeLines(subpath.segments, closed));
    const whole = closed ? closedArcs(fitted) : undefined;
    if (whole) return [{ kind: "circle" as const, ...whole }];
    return mergeLines(fitted, closed);
  });
}

const BASIC_COLORS: [number, number, number, number][] = [
  [1, 255, 0, 0],
  [2, 255, 255, 0],
  [3, 0, 255, 0],
  [4, 0, 255, 255],
  [5, 0, 0, 255],
  [6, 255, 0, 255],
  [7, 0, 0, 0],
  [7, 255, 255, 255],
  [8, 128, 128, 128],
  [9, 192, 192, 192],
];

export function nearestAci(hex: string): number {
  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  let best = 7;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [aci, cr, cg, cb] of BASIC_COLORS) {
    const distance = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (distance < bestDistance) {
      best = aci;
      bestDistance = distance;
    }
  }
  return best;
}

function layerFor(color: string): { name: string; aci: number } {
  const hex = parseColor(color);
  if (!hex) return { name: "0", aci: 7 };
  return { name: `COLOR_${hex}`, aci: nearestAci(hex) };
}

function number(value: number): string {
  const rounded = Math.round(value * 10000) / 10000;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

export interface DxfOptions {
  tolerance?: number;
  scale?: number;
  mode?: "primitives" | "polylines";
}

export function writeDxf(
  shapes: Shape[],
  box: Box,
  { tolerance = 0.05, scale = 1, mode = "primitives" }: DxfOptions = {},
): string {
  const lines: string[] = [];
  const emit = (code: number, value: string | number) => {
    lines.push(String(code), String(value));
  };
  const x = (value: number) => number((value - box.x) * scale);
  const y = (value: number) => number((box.y + box.height - value) * scale);
  const degrees = (p: Point, center: Point) =>
    number((turn(-angle(p, center)) * 180) / Math.PI);
  const point = (code: number, p: Point) => {
    emit(code, x(p.x));
    emit(code + 10, y(p.y));
    emit(code + 20, 0);
  };

  const layers = new Map<string, number>([["0", 7]]);
  const entities: { layer: string; primitive: Primitive }[] = [];
  const contours: { layer: string; contour: Contour }[] = [];
  for (const shape of shapes) {
    const layer = layerFor(shape.color);
    layers.set(layer.name, layer.aci);
    if (mode === "polylines") {
      for (const contour of flattenPath(shape.d, shape.transform, tolerance)) {
        contours.push({ layer: layer.name, contour });
      }
    } else {
      for (const primitive of primitives(shape.d, shape.transform, tolerance)) {
        entities.push({ layer: layer.name, primitive });
      }
    }
  }

  emit(0, "SECTION");
  emit(2, "HEADER");
  emit(9, "$ACADVER");
  emit(1, "AC1009");
  emit(9, "$EXTMIN");
  emit(10, 0);
  emit(20, 0);
  emit(9, "$EXTMAX");
  emit(10, number(box.width * scale));
  emit(20, number(box.height * scale));
  emit(0, "ENDSEC");

  emit(0, "SECTION");
  emit(2, "TABLES");
  emit(0, "TABLE");
  emit(2, "LTYPE");
  emit(70, 1);
  emit(0, "LTYPE");
  emit(2, "CONTINUOUS");
  emit(70, 0);
  emit(3, "Solid line");
  emit(72, 65);
  emit(73, 0);
  emit(40, 0);
  emit(0, "ENDTAB");
  emit(0, "TABLE");
  emit(2, "LAYER");
  emit(70, layers.size);
  for (const [name, aci] of layers) {
    emit(0, "LAYER");
    emit(2, name);
    emit(70, 0);
    emit(62, aci);
    emit(6, "CONTINUOUS");
  }
  emit(0, "ENDTAB");
  emit(0, "ENDSEC");

  emit(0, "SECTION");
  emit(2, "ENTITIES");
  for (const { layer, primitive } of entities) {
    switch (primitive.kind) {
      case "line":
        emit(0, "LINE");
        emit(8, layer);
        point(10, primitive.a);
        point(11, primitive.b);
        break;
      case "circle":
        emit(0, "CIRCLE");
        emit(8, layer);
        point(10, primitive.center);
        emit(40, number(primitive.radius * scale));
        break;
      case "arc": {
        const [from, to] = primitive.positive
          ? [primitive.end, primitive.start]
          : [primitive.start, primitive.end];
        emit(0, "ARC");
        emit(8, layer);
        point(10, primitive.center);
        emit(40, number(primitive.radius * scale));
        emit(50, degrees(from, primitive.center));
        emit(51, degrees(to, primitive.center));
        break;
      }
    }
  }
  for (const { layer, contour } of contours) {
    emit(0, "POLYLINE");
    emit(8, layer);
    emit(66, 1);
    emit(10, 0);
    emit(20, 0);
    emit(30, 0);
    emit(70, contour.closed ? 1 : 0);
    for (const p of contour.points) {
      emit(0, "VERTEX");
      emit(8, layer);
      point(10, p);
    }
    emit(0, "SEQEND");
    emit(8, layer);
  }
  emit(0, "ENDSEC");
  emit(0, "EOF");

  return `${lines.join("\n")}\n`;
}
