import { distance } from "@turf/distance";
import { along } from "@turf/along";
import raw from "./places.json";
import {
  free,
  type Point,
  type Board,
  type Leg,
  type Report,
  type Resource,
} from "../model";
export type { Point };
export const places = raw as unknown as Record<string, Point>;
export const city: Point = [72.5714, 23.0225];
export const anchors: Point[] = [
  [72.529, 23.04],
  [72.588, 23.025],
  [72.559, 23.022],
  [72.548, 23.097],
  [72.606, 23.006],
];
export function inside(p: Point) {
  return (
    p.length === 2 &&
    p.every(Number.isFinite) &&
    p[0] >= 72.428 &&
    p[0] <= 72.7 &&
    p[1] >= 22.945 &&
    p[1] <= 23.155
  );
}
export function latlng(p: Point): Point {
  return [p[1], p[0]];
}
export function km(a: Point, b: Point) {
  return distance(a, b);
}
export const areas = [
  "Vastrapur",
  "Khadia",
  "Navrangpura",
  "Paldi",
  "Sarkhej",
  "Sabarmati",
  "Maninagar",
  "Shahibaug",
  "Nikol",
  "Gota",
  "South Bopal",
  "Chandkheda",
  "Juhapura",
  "Ambawadi",
  "Thaltej",
  "Bodakdev",
  "Naroda",
  "Prahladnagar",
  "Kankaria",
  "Dariyapur",
  "Vastral",
  "Ghuma",
  "Jodhpur",
  "Sola",
].filter((n) => places[n]);
export function area(p: Point) {
  return areas.reduce((a, b) => (km(p, places[a]) < km(p, places[b]) ? a : b));
}
export function estimate(a: Point, b: Point, speed: number): Leg {
  const d = km(a, b);
  return {
    shape: [a, b],
    km: d,
    seconds: (d * 3600) / speed,
    method: "Estimate",
  };
}
export function legs(s: Board, b: Report, v?: string, c?: string) {
  const a = s.volunteers.find((x) => x.id === v),
    z = s.centres.find((x) => x.id === c);
  if (!a || !z || a.gpsPaused || a.outsideArea) return [];
  return [
    s.legs?.[a.id + "/" + b.id] || estimate(a.geo, b.geo, s.speed || 24),
    s.legs?.[b.id + "/" + z.id] || estimate(b.geo, z.geo, s.speed || 24),
  ];
}
export function at(route: Leg[], fraction: number) {
  const total = route.reduce((n, l) => n + l.seconds, 0);
  let t = fraction * total;
  for (const leg of route) {
    if (t <= leg.seconds) {
      const length = leg.shape
        .slice(1)
        .reduce((a, p, i) => a + km(leg.shape[i], p), 0);
      return along(
        { type: "LineString", coordinates: leg.shape },
        (length * t) / Math.max(0.001, leg.seconds),
      ).geometry.coordinates as Point;
    }
    t -= leg.seconds;
  }
  return route.at(-1)!.shape.at(-1)!;
}
export const minutes = (seconds: number) => Math.ceil(seconds / 60);
export const open = (r: Resource, now: number) =>
  !r.gpsPaused &&
  !r.outsideArea &&
  r.open &&
  !r.task &&
  now - r.updated < 3600 &&
  (!r.locationUpdatedAt || now - r.locationUpdatedAt < 3600);
export const waiting = (b: Report) =>
  ["Reported", "Unassigned", "Requeued"].includes(b.status);
export const active = (b: Report) =>
  !["Duplicate", "Cancelled", "Completed"].includes(b.status);
export type Pin = {
  id: string;
  geo: Point;
  kind: "case" | "volunteer" | "centre" | "picker" | "moving";
  label: string;
  title: string;
  tone: string;
};
export type View = { center: Point; zoom: number };
export type Cell = { geo: Point; color: string; label: string };
export type Lines = { leg: Leg; transfer: boolean };
export function pins(s: Board): Pin[] {
  return [
    ...s.cases.map((b): Pin => ({
      id: b.id,
      geo: b.geo,
      kind: "case",
      label: b.id.slice(-3),
      title: b.id + " · " + b.bird + " · " + b.status,
      tone: b.status === "Reported" ? b.priority || "Normal" : b.status,
    })),
    ...s.volunteers
      .filter((v) => !v.outsideArea && (!v.gpsPaused || v.expires))
      .map((v): Pin => ({
        id: v.id,
        geo: v.geo,
        kind: "volunteer",
        label: v.id + (v.gpsPaused ? " · Last known" : v.expires ? " GPS" : ""),
        title:
          v.name +
          " · " +
          (v.task ||
            (!v.open ? "Offline" : open(v, s.now) ? "Available" : "Stale")),
        tone: v.gpsPaused
          ? "Closed"
          : v.task
            ? "Assigned"
            : open(v, s.now)
              ? "Available"
              : "Closed",
      })),
    ...s.centres.map((c): Pin => ({
      id: c.id,
      geo: c.geo,
      kind: "centre",
      label: c.name.split(" ")[0] + " " + (open(c, s.now) ? free(c) : "–"),
      title:
        c.name +
        " · " +
        (open(c, s.now) ? free(c) + " free" : c.open ? "Stale" : "Offline"),
      tone: !open(c, s.now)
        ? "Closed"
        : !free(c)
          ? "Full"
          : free(c) === 1
            ? "Limited"
            : "Available",
    })),
  ];
}
export function routes(xs: Leg[][]) {
  return xs.flatMap((route) =>
    route.map((leg, i) => ({ leg, transfer: i === 1 })),
  );
}
export function cluster(
  markers: Pin[],
  xy: (p: Point) => Point,
  selected?: string,
) {
  const groups = new Map<string, { x: number; y: number; items: Pin[] }>();
  for (const p of markers) {
    const [x, y] = xy(p.geo);
    if (!Number.isFinite(x + y)) continue;
    const col = Math.floor(x / 68),
      row = Math.floor(y / 36);
    let hit;
    for (let dx = -1; dx <= 1 && !hit; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const g = groups.get(col + dx + "," + (row + dy));
        if (g && Math.abs(g.x - x) < 68 && Math.abs(g.y - y) < 36) {
          hit = g;
          break;
        }
      }
    if (hit) {
      if (p.id === selected) hit.items.unshift(p);
      else hit.items.push(p);
    } else groups.set(col + "," + row, { x, y, items: [p] });
  }
  return [...groups.values()];
}
export function baseStyle(kind: string, dark: boolean) {
  const ink = dark ? "#30384b" : "#f0e9dc";
  const palette: Record<string, string> = {
    park: dark ? "#335953" : "#d0dec4",
    river: dark ? "#36638a" : "#9acbe5",
    water: dark ? "#36638a" : "#9acbe5",
    major: dark ? "#a58c70" : "#e0bb84",
    bridge: dark ? "#b8a998" : "#c89865",
    street: dark ? "#545e72" : "#fffefa",
    land: ink,
    boundary: dark ? "#e4bdef" : "#664277",
  };
  return palette[kind] || ink;
}
