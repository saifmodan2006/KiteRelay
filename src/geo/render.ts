import type { FeatureCollection } from "geojson";
import type { Cell, Lines, Point, View } from "./core";
export type Layers = {
  lines: Lines[];
  cells: Cell[];
  heat: Point[];
  intensity: number;
  dark: boolean;
  boundaries: boolean;
};
export type Engine = {
  project: (p: Point) => Point;
  view: (v: View) => void;
  fit: (pts: Point[]) => void;
  draw: (l: Layers) => void;
  destroy: () => void;
  resize: () => void;
};
export type Bind = {
  root: HTMLElement;
  data: FeatureCollection;
  view: View;
  move: (v: View, end: boolean) => void;
  tap: (p: Point) => void;
  fail: () => void;
  tiles: boolean;
};
export const widths: Record<string, number> = {
  street: 1.4,
  major: 2.8,
  river: 12,
  bridge: 3,
  boundary: 1.15,
  water: 1,
  park: 1,
};
export function box(p: Point): Point[] {
  const [x, y] = p;
  return [
    [x - 0.01, y - 0.01],
    [x + 0.01, y - 0.01],
    [x + 0.01, y + 0.01],
    [x - 0.01, y + 0.01],
    [x - 0.01, y - 0.01],
  ];
}
let source: Promise<FeatureCollection> | undefined;
export function loadBase() {
  return (source ??= fetch("/ahmedabad.geojson")
    .then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    })
    .catch((e) => {
      source = undefined;
      throw e;
    }));
}
export const tileURL = import.meta.env.VITE_TILE_URL as string | undefined;
export const credit = import.meta.env.VITE_TILE_CREDIT as string | undefined;
