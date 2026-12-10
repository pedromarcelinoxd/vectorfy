import { describe, expect, it } from "vitest";
import {
  DEFAULT_OUTPUT,
  DEFAULT_TRACE,
  inkvecOptions,
  load,
  normalizeOutput,
  normalizeTrace,
  outputSize,
  physicalScale,
  save,
  sizeInMm,
} from "./settings";

describe("normalizeTrace", () => {
  it("falls back to the defaults for missing or broken values", () => {
    expect(normalizeTrace(undefined)).toEqual(DEFAULT_TRACE);
    expect(normalizeTrace({ mode: "turbo", colors: "x", strokes: 1 })).toEqual(
      DEFAULT_TRACE,
    );
  });

  it("clamps and rounds numbers", () => {
    const t = normalizeTrace({ colors: 900, detail: 0.2, minArea: -4 });
    expect(t.colors).toBe(64);
    expect(t.detail).toBe(1);
    expect(t.minArea).toBe(0.5);
    expect(normalizeTrace({ colors: "7.6" }).colors).toBe(8);
  });
});

describe("normalizeOutput", () => {
  it("keeps valid values and rejects unknown ones", () => {
    expect(normalizeOutput(null)).toEqual(DEFAULT_OUTPUT);
    const o = normalizeOutput({
      format: "dxf",
      unit: "mm",
      width: 0,
      outline: true,
      dxfMode: "polylines",
      pngScale: 3,
    });
    expect(o).toEqual({
      format: "dxf",
      unit: "mm",
      width: 0.01,
      outline: true,
      dxfMode: "polylines",
      pngScale: DEFAULT_OUTPUT.pngScale,
    });
    expect(normalizeOutput({ format: "tiff", unit: "cm" })).toEqual(
      DEFAULT_OUTPUT,
    );
  });
});

describe("inkvecOptions", () => {
  it("maps detail to precision and names the engine options", () => {
    const options = JSON.parse(
      inkvecOptions({ ...DEFAULT_TRACE, detail: 5, removeBackground: true }),
    );
    expect(options).toEqual({
      mode: "quality",
      colors: 64,
      precision: 0.025,
      min_area: 2,
      no_background: true,
      monochrome: false,
      detect_strokes: true,
    });
    expect(
      JSON.parse(inkvecOptions({ ...DEFAULT_TRACE, detail: 1 })).precision,
    ).toBe(0.4);
  });
});

describe("load and save", () => {
  it("normalizes what is stored and survives a missing localStorage", () => {
    expect(load("k", normalizeTrace)).toEqual(DEFAULT_TRACE);
    save("k", { colors: 8 });
    const store = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    } as Storage;
    save("k", { colors: 8 });
    expect(load("k", normalizeTrace).colors).toBe(8);
    store.set("k", "{not json");
    expect(load("k", normalizeTrace)).toEqual(DEFAULT_TRACE);
    Reflect.deleteProperty(globalThis, "localStorage");
  });
});

describe("physical size", () => {
  const box = { width: 400, height: 300 };

  it("keeps pixels as they are", () => {
    expect(physicalScale(DEFAULT_OUTPUT, box)).toBe(1);
    expect(outputSize(DEFAULT_OUTPUT, box)).toEqual(box);
  });

  it("scales the drawing to the chosen width", () => {
    const mm = { ...DEFAULT_OUTPUT, unit: "mm" as const, width: 100 };
    expect(physicalScale(mm, box)).toBe(0.25);
    expect(outputSize(mm, box)).toEqual({ width: 100, height: 75 });
    expect(sizeInMm(mm, box)).toEqual({ width: 100, height: 75 });
    const inch = { ...mm, unit: "in" as const, width: 2 };
    expect(sizeInMm(inch, box).width).toBeCloseTo(50.8);
    expect(physicalScale(mm, { width: 0, height: 0 })).toBe(1);
  });
});
