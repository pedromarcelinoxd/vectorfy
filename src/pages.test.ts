import { describe, expect, it } from "vitest";
import { writeEps } from "./eps";
import { type Draw, draws, num, pathOps, place } from "./pages";
import { writePdf } from "./pdf";
import type { Scene } from "./scene";

const scene: Scene = {
  box: { x: -0.5, y: -0.5, width: 100, height: 50 },
  items: [
    {
      d: "M0 0H10V10H0Z",
      transform: "",
      fill: { hex: "FF0000", alpha: 0.5 },
      evenOdd: true,
    },
    {
      d: "M20 20Q30 0 40 20",
      transform: "translate(5 5)",
      stroke: {
        hex: "0000FF",
        alpha: 1,
        width: 2,
        cap: "round",
        join: "bevel",
      },
      evenOdd: false,
    },
    { d: "", transform: "", fill: { hex: "000000", alpha: 1 }, evenOdd: false },
  ],
};

const page = { widthPt: 200, heightPt: 100, outline: false, hairline: 0.3 };

describe("place", () => {
  it("fits the view box to the page and flips y", () => {
    expect(place(scene, page)).toEqual({ scale: 2, dx: 1, dy: 99 });
    expect(
      place({ ...scene, box: { x: 0, y: 0, width: 0, height: 0 } }, page).scale,
    ).toBe(1);
  });
});

describe("num", () => {
  it("rounds to three places without negative zero", () => {
    expect(num(1.23456)).toBe("1.235");
    expect(num(-0.0001)).toBe("0");
  });
});

describe("draws", () => {
  it("keeps fills and strokes", () => {
    const [fill, stroke] = draws(scene, page) as [Draw, Draw];
    expect(fill.fill).toEqual({ color: [1, 0, 0], alpha: 0.5 });
    expect(fill.evenOdd).toBe(true);
    expect(fill.path.map((c) => c[0])).toEqual(["M", "L", "L", "L", "Z"]);
    expect(stroke.stroke).toMatchObject({ width: 2, cap: 1, join: 2 });
    expect(stroke.path[0]).toEqual(["M", 25, 25]);
    expect(stroke.path[1]?.[0]).toBe("C");
  });

  it("turns everything into hairlines in outline mode", () => {
    const [fill, stroke] = draws(scene, { ...page, outline: true }) as [
      Draw,
      Draw,
    ];
    expect(fill.fill).toBeUndefined();
    expect(fill.stroke).toMatchObject({
      color: [1, 0, 0],
      alpha: 1,
      width: 0.3,
    });
    expect(stroke.stroke?.color).toEqual([0, 0, 1]);
  });

  it("writes path operators", () => {
    const ops = pathOps((draws(scene, page) as [Draw, Draw])[1].path, {
      m: "m",
      l: "l",
      c: "c",
      h: "h",
    });
    expect(ops.split("\n")[0]).toBe("25 25 m");
    expect(ops.split("\n")[1]).toMatch(/ c$/);
  });
});

describe("writePdf", () => {
  const text = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

  it("writes a valid single page with transparency", () => {
    const pdf = text(writePdf(scene, page, false));
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("/MediaBox [0 0 200 100]");
    expect(pdf).toContain("/G0 << /Type /ExtGState /ca 0.5 /CA 1 >>");
    expect(pdf).toContain("1 0 0 rg");
    expect(pdf).toContain("f*");
    expect(pdf).toContain("0 0 1 RG");
    expect(pdf).toContain("2 0 0 -2 1 99 cm");
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("points the cross-reference table at each object", () => {
    const bytes = writePdf(scene, page);
    const pdf = text(bytes);
    const start = Number(/startxref\n(\d+)/.exec(pdf)?.[1]);
    expect(pdf.slice(start, start + 4)).toBe("xref");
    const offsets = [...pdf.slice(start).matchAll(/(\d{10}) 00000 n/g)].map(
      (m) => Number(m[1]),
    );
    offsets.forEach((offset, i) => {
      expect(pdf.startsWith(`${i + 1} 0 obj`, offset)).toBe(true);
    });
    expect(pdf).toContain("/Filter /FlateDecode");
  });
});

describe("writeEps", () => {
  it("blends alpha onto white and uses even-odd fills", () => {
    const eps = writeEps(scene, page);
    expect(eps.startsWith("%!PS-Adobe-3.0 EPSF-3.0")).toBe(true);
    expect(eps).toContain("%%BoundingBox: 0 0 200 100");
    expect(eps).toContain("1 0.5 0.5 setrgbcolor eofill");
    expect(eps).toContain(
      "2 setlinewidth 1 setlinecap 2 setlinejoin 0 0 1 setrgbcolor stroke",
    );
    expect(eps.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("keeps the fill under a stroke", () => {
    const both: Scene = {
      box: scene.box,
      items: [
        {
          d: "M0 0L1 1",
          transform: "",
          fill: { hex: "00FF00", alpha: 1 },
          stroke: {
            hex: "000000",
            alpha: 1,
            width: 1,
            cap: "butt",
            join: "miter",
          },
          evenOdd: false,
        },
      ],
    };
    expect(writeEps(both, page)).toContain(
      "gsave 0 1 0 setrgbcolor fill grestore",
    );
  });
});
