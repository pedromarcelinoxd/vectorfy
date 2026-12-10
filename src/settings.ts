export type TraceMode = "quality" | "balanced" | "fast";

export interface TraceSettings {
  mode: TraceMode;
  colors: number;
  detail: number;
  minArea: number;
  removeBackground: boolean;
  monochrome: boolean;
  strokes: boolean;
}

export type Format = "svg" | "pdf" | "eps" | "dxf" | "png";
export type Unit = "px" | "mm" | "in";
export type DxfMode = "primitives" | "polylines";

export interface OutputSettings {
  format: Format;
  unit: Unit;
  width: number;
  outline: boolean;
  dxfMode: DxfMode;
  pngScale: number;
}

export const DEFAULT_TRACE: TraceSettings = {
  mode: "quality",
  colors: 64,
  detail: 3,
  minArea: 2,
  removeBackground: false,
  monochrome: false,
  strokes: true,
};

export const DEFAULT_OUTPUT: OutputSettings = {
  format: "svg",
  unit: "px",
  width: 100,
  outline: false,
  dxfMode: "primitives",
  pngScale: 2,
};

export const FORMATS: Format[] = ["svg", "pdf", "eps", "dxf", "png"];
export const UNITS: Unit[] = ["px", "mm", "in"];
export const PNG_SCALES = [1, 2, 4, 8];
const MODES: TraceMode[] = ["quality", "balanced", "fast"];
const PRECISION = [0.4, 0.2, 0.1, 0.05, 0.025];

export const MM_PER_UNIT: Record<Unit, number> = {
  px: 25.4 / 96,
  mm: 1,
  in: 25.4,
};

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const pick = <T>(value: unknown, list: readonly T[], fallback: T): T =>
  list.includes(value as T) ? (value as T) : fallback;

const flag = (value: unknown, fallback: boolean) =>
  typeof value === "boolean" ? value : fallback;

export function normalizeTrace(raw: unknown): TraceSettings {
  const v = (raw ?? {}) as Partial<Record<keyof TraceSettings, unknown>>;
  const d = DEFAULT_TRACE;
  return {
    mode: pick(v.mode, MODES, d.mode),
    colors: Math.round(clamp(v.colors, 2, 64, d.colors)),
    detail: Math.round(clamp(v.detail, 1, PRECISION.length, d.detail)),
    minArea: clamp(v.minArea, 0.5, 200, d.minArea),
    removeBackground: flag(v.removeBackground, d.removeBackground),
    monochrome: flag(v.monochrome, d.monochrome),
    strokes: flag(v.strokes, d.strokes),
  };
}

export function normalizeOutput(raw: unknown): OutputSettings {
  const v = (raw ?? {}) as Partial<Record<keyof OutputSettings, unknown>>;
  const d = DEFAULT_OUTPUT;
  return {
    format: pick(v.format, FORMATS, d.format),
    unit: pick(v.unit, UNITS, d.unit),
    width: clamp(v.width, 0.01, 100000, d.width),
    outline: flag(v.outline, d.outline),
    dxfMode: pick(v.dxfMode, ["primitives", "polylines"] as const, d.dxfMode),
    pngScale: pick(v.pngScale, PNG_SCALES, d.pngScale),
  };
}

export function inkvecOptions(settings: TraceSettings): string {
  return JSON.stringify({
    mode: settings.mode,
    colors: settings.colors,
    precision: PRECISION[settings.detail - 1],
    min_area: settings.minArea,
    no_background: settings.removeBackground,
    monochrome: settings.monochrome,
    detect_strokes: settings.strokes,
  });
}

export function load<T>(key: string, normalize: (raw: unknown) => T): T {
  try {
    const stored = localStorage.getItem(key);
    return normalize(stored ? JSON.parse(stored) : undefined);
  } catch {
    return normalize(undefined);
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export interface Size {
  width: number;
  height: number;
}

export function physicalScale(output: OutputSettings, box: Size): number {
  if (output.unit === "px" || box.width <= 0) return 1;
  return output.width / box.width;
}

export function outputSize(output: OutputSettings, box: Size): Size {
  const k = physicalScale(output, box);
  return { width: box.width * k, height: box.height * k };
}

export function sizeInMm(output: OutputSettings, box: Size): Size {
  const size = outputSize(output, box);
  const mm = MM_PER_UNIT[output.unit];
  return { width: size.width * mm, height: size.height * mm };
}
