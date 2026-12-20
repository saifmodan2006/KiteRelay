import {
  area,
  km,
  active,
  waiting,
  open,
  legs,
  type Cell,
  type Point,
} from "./core";
import { type Board, type Report, free } from "../model";
export function delays(s: Board, list: Report[]) {
  const result: number[] = [];
  for (const b of list) {
    const assigned = s.events.find(
      (e) => e.id === b.id && e.action === "assign",
    );
    if (assigned) result.push((assigned.at - b.created) / 60);
  }
  result.sort((a, b) => a - b);
  const n = result.length;
  return {
    average: n ? result.reduce((a, b) => a + b, 0) / n : null,
    median: n
      ? (result[Math.floor(n / 2)] + result[Math.ceil(n / 2) - 1]) / 2
      : null,
    p90: n ? result[Math.ceil(0.9 * n) - 1] : null,
  };
}
export const display = (n: number | null) =>
  n == null ? "—" : n.toFixed(1) + " min";
export const buckets = (list: Report[], key: (r: Report) => string) => {
  const result: Record<string, Report[]> = {};
  for (const r of list) (result[key(r)] ??= []).push(r);
  return Object.entries(result).sort((a, b) => b[1].length - a[1].length);
};
export function grid(
  s: Board,
  bird: string,
  list: Report[],
  limit: number,
  shift?: { id: string; p: Point },
) {
  const vs = s.volunteers
    .filter((v) => open(v, s.now) && v.supports.includes(bird))
    .map((v) => (v.id === shift?.id ? { ...v, geo: shift.p } : v));
  const cs = s.centres.filter(
    (c) => open(c, s.now) && free(c) > 0 && c.supports.includes(bird),
  );
  const rows = [];
  for (let i = 0; i < 14; i++)
    for (let j = 0; j < 11; j++) {
      const p: Point = [72.43 + i * 0.02, 22.95 + j * 0.02];
      const time = (q: Point) => (km(q, p) * 60) / (s.speed || 24);
      const nearest = (a: typeof vs) =>
        a.reduce<(typeof vs)[number] | undefined>(
          (best, x) => (!best || time(best.geo) > time(x.geo) ? x : best),
          undefined,
        );
      const v = nearest(vs),
        c = nearest(cs);
      const pickup = v ? time(v.geo) : Infinity,
        transfer = c ? time(c.geo) : Infinity;
      const tier =
        !v || !c || pickup > 3 * limit
          ? 3
          : Math.max(0, Math.ceil(pickup / limit) - 1);
      const cases = list.filter(
        (x) =>
          active(x) &&
          x.bird === bird &&
          Math.floor((x.geo[0] - 72.42) / 0.02) === i &&
          Math.floor((x.geo[1] - 22.94) / 0.02) === j,
      );
      const cell: Cell = {
        geo: p,
        color: ["#208453", "#f2c438", "#eb7822", "#bb2633"][tier],
        label: area(p),
      };
      rows.push({
        ...cell,
        tier,
        pickup,
        transfer,
        volunteer: v?.name,
        centre: c?.name,
        slots: cs
          .filter((x) => time(x.geo) <= limit * 3)
          .reduce((n, x) => n + free(x), 0),
        available: vs.filter((x) => time(x.geo) <= limit * 3).length,
        active: cases.length,
        waiting: cases.filter(waiting).length,
      });
    }
  return rows;
}
export function summarize(s: Board, list: Report[]) {
  const unique = list.filter((b) => b.status !== "Duplicate");
  const areas = buckets(unique, (b) => area(b.geo)).map(([name, items]) => [
    name,
    items.length,
    items.filter((b) => b.status === "Completed").length,
    items.filter(waiting).length,
    display(delays(s, items).average),
  ]);
  const travel = unique.reduce(
    (n, b) => n + legs(s, b, b.v, b.c).reduce((a, l) => a + l.km, 0),
    0,
  );
  return { unique, areas, travel, delay: delays(s, unique) };
}
export function csv(rows: (string | number)[][]) {
  const url = URL.createObjectURL(
    new Blob(
      [
        rows
          .map((row) =>
            row
              .map((x) => '"' + String(x).replaceAll('"', '""') + '"')
              .join(","),
          )
          .join("\n"),
      ],
      { type: "text/csv" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "kiterelay-areas.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
