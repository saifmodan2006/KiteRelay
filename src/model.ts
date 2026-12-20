export type Point = [number, number];
export type Report = {
  id: string;
  bird: string;
  status: string;
  description: string;
  zone: string;
  xy: Point;
  image: boolean;
  created: number;
  related: { id: string; score: number; parts: Record<string, number> }[];
  v?: string;
  c?: string;
  code?: string;
  parent?: string;
};
export type Resource = {
  id: string;
  name: string;
  zone?: string;
  open: boolean;
  updated: number;
  supports: string[];
  task?: string;
  max: number;
  occupied: number;
  reserved: number;
  xy: Point;
};
export type Choice = { v: string; c: string; cost: number };
export type Row = {
  id: string;
  options: Choice[];
  pick: Choice | null;
  blocked: Record<string, string>;
  why: string;
};
export type Board = {
  version: number;
  now: number;
  cases: Report[];
  volunteers: Resource[];
  centres: Resource[];
  events: { id: string; at: number; action: string; detail: string }[];
  plan: Row[];
};
export type Act = (
  action: string,
  fields: Record<string, unknown>,
) => Promise<boolean>;
export const birds = ["Small bird", "Raptor"];
export const free = (c: Resource) => c.max - c.reserved - c.occupied;
export const stamp = (at: number) =>
  new Date(at * 1000).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
export async function api<T>(path: string, data?: unknown): Promise<T> {
  const r = await fetch("/api/" + path, {
    signal: AbortSignal.timeout(10000),
    ...(data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {}),
  });
  if (!r.ok) {
    const error = await r.json().catch(() => null);
    throw Error(
      typeof error?.detail === "string"
        ? error.detail
        : "Request failed (" + r.status + ")",
    );
  }
  return r.json();
}
