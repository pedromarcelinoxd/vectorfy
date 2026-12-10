import { describe, expect, it } from "vitest";
import {
  cubicArc,
  fitCircle,
  flattenPath,
  nearestAci,
  type Primitive,
  primitives,
  svgArcCircle,
  writeDxf,
} from "./dxf";
import { ellipsePath, parseColor, rectPath } from "./scene";

function pairs(dxf: string): [string, string][] {
  const lines = dxf.trimEnd().split("\n");
  const result: [string, string][] = [];
  for (let i = 0; i < lines.length; i += 2) {
    result.push([lines[i] ?? "", lines[i + 1] ?? ""]);
  }
  return result;
}

interface Entity {
  type: string;
  layer: string;
  values: Record<string, number>;
}

function entities(dxf: string): Entity[] {
  const list = pairs(dxf);
  const from = list.findIndex(([, value]) => value === "ENTITIES") + 1;
  const out: Entity[] = [];
  for (const [code, value] of list.slice(from)) {
    if (code === "0") {
      if (value === "ENDSEC") break;
      out.push({ type: value, layer: "", values: {} });
    } else if (code === "8") {
      (out.at(-1) as Entity).layer = value;
    } else {
      (out.at(-1) as Entity).values[code] = Number(value);
    }
  }
  return out;
}

const SAMPLE_DOT =
  "M21.50,32.49L21.50,35.47L22.50,35.53L22.50,37.10L26.91,41.50L28.47,41.50L28.53,42.50L31.50,42.50A10.66,10.66 0.000 0,0 42.50,31.50L42.50,28.54L41.50,28.46L41.50,26.92L37.10,22.50L35.53,22.50L35.47,21.50L32.51,21.50A10.66,10.66 0.000 0,0 21.50,32.49Z";

describe("flattenPath", () => {
  it("keeps straight segments as they are and drops the closing duplicate", () => {
    const [contour] = flattenPath("M0,0L10,0L10,10L0,0Z", "", 0.05);
    expect(contour?.closed).toBe(true);
    expect(contour?.points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ]);
  });

  it("handles relative, horizontal and vertical commands", () => {
    const [contour] = flattenPath("m1,1h4v4h-4z", "", 0.05);
    expect(contour?.points).toEqual([
      { x: 1, y: 1 },
      { x: 5, y: 1 },
      { x: 5, y: 5 },
      { x: 1, y: 5 },
    ]);
  });

  it("splits a path into one contour per subpath, open ones stay open", () => {
    const contours = flattenPath("M0,0L1,0L1,1ZM5,5L6,6", "", 0.05);
    expect(contours).toHaveLength(2);
    expect(contours[0]?.closed).toBe(true);
    expect(contours[1]?.closed).toBe(false);
  });

  it("flattens arcs within the tolerance", () => {
    const tolerance = 0.01;
    const [contour] = flattenPath(ellipsePath(0, 0, 10, 10), "", tolerance);
    expect(contour?.closed).toBe(true);
    expect(contour?.points.length).toBeGreaterThan(16);
    for (const point of contour?.points ?? []) {
      expect(Math.abs(Math.hypot(point.x, point.y) - 10)).toBeLessThan(0.05);
    }
  });

  it("flattens cubic and quadratic curves and ends on their end points", () => {
    const [cubic] = flattenPath("M0,0C0,10 10,10 10,0", "", 0.01);
    expect(cubic?.points.at(-1)).toEqual({ x: 10, y: 0 });
    expect(cubic?.points.length).toBeGreaterThan(4);
    const [quad] = flattenPath("M0,0Q5,10 10,0T20,0", "", 0.01);
    expect(quad?.points.at(-1)).toEqual({ x: 20, y: 0 });
  });

  it("applies the SVG transform", () => {
    const [contour] = flattenPath("M0,0L1,0", "translate(5,5) scale(2)", 0.05);
    expect(contour?.points).toEqual([
      { x: 5, y: 5 },
      { x: 7, y: 5 },
    ]);
  });

  it("drops degenerate subpaths", () => {
    expect(flattenPath("M3,3Z", "", 0.05)).toEqual([]);
  });
});

describe("rectPath", () => {
  it("draws a plain rectangle", () => {
    const [contour] = flattenPath(rectPath(1, 2, 3, 4), "", 0.05);
    expect(contour?.points).toEqual([
      { x: 1, y: 2 },
      { x: 4, y: 2 },
      { x: 4, y: 6 },
      { x: 1, y: 6 },
    ]);
  });

  it("rounds corners and clamps the radius to half the side", () => {
    const [contour] = flattenPath(rectPath(0, 0, 10, 4, 5), "", 0.01);
    const xs = contour?.points.map((p) => p.x) ?? [];
    const ys = contour?.points.map((p) => p.y) ?? [];
    expect(Math.min(...xs)).toBeCloseTo(0);
    expect(Math.max(...xs)).toBeCloseTo(10);
    expect(Math.min(...ys)).toBeCloseTo(0);
    expect(Math.max(...ys)).toBeCloseTo(4);
    expect(contour?.points).not.toContainEqual({ x: 0, y: 0 });
  });
});

describe("colors", () => {
  it("normalizes hex colors", () => {
    expect(parseColor("#fff")).toBe("FFFFFF");
    expect(parseColor(" #1d4ed8 ")).toBe("1D4ED8");
    expect(parseColor("red")).toBe("FF0000");
    expect(parseColor("rgb(29, 78, 216)")).toBe("1D4ED8");
    expect(parseColor("url(#g)")).toBeUndefined();
  });

  it("maps colors to the nearest basic AutoCAD color index", () => {
    expect(nearestAci("FF0000")).toBe(1);
    expect(nearestAci("1D4ED8")).toBe(5);
    expect(nearestAci("000000")).toBe(7);
    expect(nearestAci("FFFFFF")).toBe(7);
  });
});

describe("writeDxf", () => {
  const box = { x: -0.5, y: -0.5, width: 64, height: 64 };
  const dxf = writeDxf(
    [
      { d: "M9.5,9.5H54.5V54.5H9.5Z", transform: "", color: "#1d4ed8" },
      { d: "M0,0L1,1", transform: "", color: "url(#g)" },
    ],
    box,
  );

  it("writes an R12 file with header, tables, entities and EOF", () => {
    const list = pairs(dxf);
    expect(list[0]).toEqual(["0", "SECTION"]);
    expect(list).toContainEqual(["1", "AC1009"]);
    expect(list.filter(([, v]) => v === "SECTION")).toHaveLength(3);
    expect(list.at(-1)).toEqual(["0", "EOF"]);
  });

  it("puts each color on its own layer, unknown colors on layer 0", () => {
    const list = pairs(dxf);
    expect(list).toContainEqual(["2", "COLOR_1D4ED8"]);
    expect(list).toContainEqual(["8", "COLOR_1D4ED8"]);
    expect(list).toContainEqual(["8", "0"]);
  });

  it("writes straight edges as LINE entities, Y flipped from the view box origin", () => {
    const list = entities(dxf);
    expect(list.map((e) => e.type)).toEqual([
      "LINE",
      "LINE",
      "LINE",
      "LINE",
      "LINE",
    ]);
    expect(list[0]?.values).toEqual({
      "10": 10,
      "20": 54,
      "30": 0,
      "11": 55,
      "21": 54,
      "31": 0,
    });
    expect(list[4]).toEqual({
      type: "LINE",
      layer: "0",
      values: {
        "10": 0.5,
        "20": 63.5,
        "30": 0,
        "11": 1.5,
        "21": 62.5,
        "31": 0,
      },
    });
  });

  it("writes round contours as CIRCLE entities", () => {
    const [circle] = entities(
      writeDxf(
        [{ d: ellipsePath(32, 32, 10, 10), transform: "", color: "#000" }],
        box,
      ),
    );
    expect(circle).toEqual({
      type: "CIRCLE",
      layer: "COLOR_000000",
      values: { "10": 32.5, "20": 31.5, "30": 0, "40": 10 },
    });
  });

  it("writes rounded corners as counterclockwise ARC entities", () => {
    const list = entities(
      writeDxf(
        [{ d: rectPath(0, 0, 10, 10, 2), transform: "", color: "#f00" }],
        { x: 0, y: 0, width: 10, height: 10 },
      ),
    );
    expect(list.map((e) => e.type)).toEqual([
      "LINE",
      "ARC",
      "LINE",
      "ARC",
      "LINE",
      "ARC",
      "LINE",
      "ARC",
    ]);
    expect(list[1]?.values).toEqual({
      "10": 8,
      "20": 8,
      "30": 0,
      "40": 2,
      "50": 0,
      "51": 90,
    });
    expect(list[7]?.values).toMatchObject({
      "10": 2,
      "20": 8,
      "50": 90,
      "51": 180,
    });
  });
});

const kinds = (list: Primitive[]) => list.map((p) => p.kind);

describe("primitives", () => {
  it("turns the traced pixel outline of a dot into one circle", () => {
    const [circle, ...rest] = primitives(SAMPLE_DOT, "", 0.05);
    expect(rest).toEqual([]);
    if (circle?.kind !== "circle") throw new Error("expected a circle");
    expect(circle.center.x).toBeCloseTo(32, 0);
    expect(circle.center.y).toBeCloseTo(32, 0);
    expect(circle.radius).toBeGreaterThan(10);
    expect(circle.radius).toBeLessThan(11.2);
  });

  it("keeps squares as lines and merges collinear pieces, also across the start", () => {
    const list = primitives("M5,0H10V5V10H0V0Z", "", 0.05);
    expect(list).toEqual([
      { kind: "line", a: { x: 0, y: 0 }, b: { x: 10, y: 0 } },
      { kind: "line", a: { x: 10, y: 0 }, b: { x: 10, y: 10 } },
      { kind: "line", a: { x: 10, y: 10 }, b: { x: 0, y: 10 } },
      { kind: "line", a: { x: 0, y: 10 }, b: { x: 0, y: 0 } },
    ]);
  });

  it("leaves open paths open and does not merge a turn back", () => {
    expect(primitives("M0,0L5,0L10,0L10,5", "", 0.05)).toEqual([
      { kind: "line", a: { x: 0, y: 0 }, b: { x: 10, y: 0 } },
      { kind: "line", a: { x: 10, y: 0 }, b: { x: 10, y: 5 } },
    ]);
    expect(kinds(primitives("M0,0L10,0L5,0", "", 0.05))).toEqual([
      "line",
      "line",
    ]);
  });

  it("writes a circular cubic as one arc and other curves as several pieces", () => {
    const [arc] = primitives("M10,0C10,5.5228 5.5228,10 0,10", "", 0.05);
    if (arc?.kind !== "arc") throw new Error("expected an arc");
    expect(arc.center.x).toBeCloseTo(0, 2);
    expect(arc.center.y).toBeCloseTo(0, 2);
    expect(arc.radius).toBeCloseTo(10, 2);
    expect(arc.positive).toBe(true);

    const wave = primitives("M0,0C0,100 100,100 100,0", "", 0.05);
    expect(wave.length).toBeGreaterThan(1);
    expect(wave.length).toBeLessThan(8);
    expect(kinds(primitives("M0,0Q5,0 10,0", "", 0.05))).toEqual(["line"]);
  });

  it("approximates elliptical arcs with several circular arcs", () => {
    const list = primitives("M0,0A100,50 0 0 1 200,0", "", 0.05);
    expect(list.length).toBeGreaterThan(2);
    expect(new Set(kinds(list))).toEqual(new Set(["arc"]));
  });

  it("applies the transform to circles", () => {
    const [circle] = primitives(ellipsePath(0, 0, 5, 5), "scale(2)", 0.05);
    expect(circle).toMatchObject({ kind: "circle", radius: 10 });
  });
});

describe("circle helpers", () => {
  it("finds the center of an SVG arc and grows a radius that is too small", () => {
    expect(
      svgArcCircle({ x: 0, y: 10 }, { x: 10, y: 0 }, 10, 10, 0, 0),
    ).toEqual({
      center: { x: 0, y: 0 },
      radius: 10,
    });
    expect(svgArcCircle({ x: 0, y: 0 }, { x: 10, y: 0 }, 1, 1, 0, 1)).toEqual({
      center: { x: 5, y: 0 },
      radius: 5,
    });
    expect(
      svgArcCircle({ x: 1, y: 1 }, { x: 1, y: 1 }, 3, 3, 0, 1),
    ).toBeUndefined();
    expect(
      svgArcCircle({ x: 0, y: 0 }, { x: 4, y: 0 }, 3, 2, 0, 1),
    ).toBeUndefined();
  });

  it("does not fit arcs to closed or straight cubics", () => {
    const p = { x: 0, y: 0 };
    expect(
      cubicArc(p, { x: 5, y: 5 }, { x: -5, y: 5 }, p, 0.05),
    ).toBeUndefined();
    expect(
      cubicArc(p, { x: 3, y: 0 }, { x: 6, y: 0 }, { x: 10, y: 0 }, 0.05),
    ).toBeUndefined();
  });

  it("fits a fine polygon and rejects squares and half circles", () => {
    const ring = (count: number, sweep = Math.PI * 2) =>
      Array.from({ length: count }, (_, i) => ({
        x: 50 + 20 * Math.cos((i * sweep) / count),
        y: 50 + 20 * Math.sin((i * sweep) / count),
      }));
    const fit = fitCircle(ring(24));
    expect(fit?.center.x).toBeCloseTo(50);
    expect(fit?.radius).toBeCloseTo(20, 0);
    expect(fitCircle(ring(24, Math.PI))).toBeUndefined();
    expect(fitCircle(ring(4))).toBeUndefined();
    const square = flattenPath(
      "M0,0H5H10H15H20V5V10V15V20H15H10H5H0V15V10V5Z",
      "",
      0.05,
    )[0];
    expect(fitCircle(square?.points ?? [])).toBeUndefined();
    expect(
      fitCircle(Array.from({ length: 12 }, () => ({ x: 1, y: 1 }))),
    ).toBeUndefined();
  });
});

describe("fitArcs", () => {
  const ring = (r: number, steps: number, from = 0, to = Math.PI * 2) =>
    Array.from({ length: steps + 1 }, (_, k) => {
      const a = from + ((to - from) * k) / steps;
      return [r * Math.cos(a) + 0.3 * Math.sin(k * 7), r * Math.sin(a)];
    });
  const path = (points: number[][], close: boolean) =>
    `M${points.map((p) => p.join(",")).join("L")}${close ? "Z" : ""}`;

  it("turns a noisy staircase of lines into one circle", () => {
    const list = primitives(path(ring(60, 120).slice(0, -1), true), "", 0.05);
    expect(kinds(list)).toEqual(["circle"]);
    const [circle] = list;
    if (circle?.kind !== "circle") throw new Error("expected a circle");
    expect(circle.radius).toBeCloseTo(60, 0);
  });

  it("joins a partial arc and the lines that finish the same circle", () => {
    const d = `M60,0A60,60 0 0 1 -60,0${ring(60, 60, Math.PI, Math.PI * 2)
      .slice(1)
      .map((p) => `L${p.join(",")}`)
      .join("")}Z`;
    expect(kinds(primitives(d, "", 0.05))).toEqual(["circle"]);
  });

  it("fits an open run of lines as an arc and keeps the straight parts", () => {
    const arc = ring(40, 30, 0, Math.PI / 2).map(([x, y]) => [
      (x as number) + 100,
      y as number,
    ]);
    const d = path([[0, 0], [140, 0], ...arc, [0, 40]], false);
    const list = primitives(d, "", 0.05);
    expect(kinds(list)).toEqual(["line", "arc", "line"]);
    const [line, fitted] = list;
    if (line?.kind !== "line" || fitted?.kind !== "arc")
      throw new Error("shape");
    expect(fitted.radius).toBeCloseTo(40, 0);
    expect(fitted.positive).toBe(true);
    expect(line.b).toEqual(fitted.start);
  });

  it("treats a stroke that almost closes as closed", () => {
    const points = ring(30, 400).slice(0, -2);
    expect(kinds(primitives(path(points, false), "", 0.05))).toEqual([
      "circle",
    ]);
  });
});

describe("whole circles", () => {
  const polygon = (n: number, r: number) =>
    `M${Array.from({ length: n }, (_, k) =>
      [
        r * Math.cos((k * 2 * Math.PI) / n),
        r * Math.sin((k * 2 * Math.PI) / n),
      ].join(","),
    ).join("L")}Z`;

  it("keeps polygons with few sides as lines", () => {
    expect(kinds(primitives(polygon(12, 50), "", 0.05))).toEqual(
      Array(12).fill("line"),
    );
  });

  it("forgives a small notch in a traced hole", () => {
    const points = Array.from({ length: 96 }, (_, k) => {
      const a = (k * 2 * Math.PI) / 96;
      const r = k >= 10 && k <= 12 ? 28.4 : 30;
      return [r * Math.cos(a), r * Math.sin(a)].join(",");
    });
    expect(kinds(primitives(`M${points.join("L")}Z`, "", 0.05))).toEqual([
      "circle",
    ]);
  });
});
