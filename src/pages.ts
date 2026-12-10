import { type Command, commands, type Item, rgb, type Scene } from "./scene";

export interface PageOptions {
  widthPt: number;
  heightPt: number;
  outline: boolean;
  hairline: number;
}

export interface Placement {
  scale: number;
  dx: number;
  dy: number;
}

export function place(scene: Scene, options: PageOptions): Placement {
  const scale = scene.box.width > 0 ? options.widthPt / scene.box.width : 1;
  return {
    scale,
    dx: -scale * scene.box.x,
    dy: options.heightPt + scale * scene.box.y,
  };
}

export function num(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

const CAPS = { butt: 0, round: 1, square: 2 } as const;
const JOINS = { miter: 0, round: 1, bevel: 2 } as const;

export interface Draw {
  fill?: { color: [number, number, number]; alpha: number };
  stroke?: {
    color: [number, number, number];
    alpha: number;
    width: number;
    cap: number;
    join: number;
  };
  evenOdd: boolean;
  path: Command[];
}

export function draws(scene: Scene, options: PageOptions): Draw[] {
  return scene.items.map((item: Item) => {
    const path = commands(item);
    if (options.outline) {
      const hex = item.fill?.hex ?? item.stroke?.hex ?? "000000";
      return {
        evenOdd: item.evenOdd,
        path,
        stroke: {
          color: rgb(hex),
          alpha: 1,
          width: options.hairline,
          cap: CAPS.round,
          join: JOINS.round,
        },
      };
    }
    const draw: Draw = { evenOdd: item.evenOdd, path };
    if (item.fill) {
      draw.fill = { color: rgb(item.fill.hex), alpha: item.fill.alpha };
    }
    if (item.stroke) {
      draw.stroke = {
        color: rgb(item.stroke.hex),
        alpha: item.stroke.alpha,
        width: item.stroke.width,
        cap: CAPS[item.stroke.cap],
        join: JOINS[item.stroke.join],
      };
    }
    return draw;
  });
}

export function pathOps(
  path: Command[],
  ops: { m: string; l: string; c: string; h: string },
): string {
  return path
    .map((c) => {
      switch (c[0]) {
        case "M":
          return `${num(c[1])} ${num(c[2])} ${ops.m}`;
        case "L":
          return `${num(c[1])} ${num(c[2])} ${ops.l}`;
        case "C":
          return `${(c.slice(1) as number[]).map(num).join(" ")} ${ops.c}`;
        default:
          return ops.h;
      }
    })
    .join("\n");
}
