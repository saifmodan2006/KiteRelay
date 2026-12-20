export type Point = [number, number];
export type Priority = "Critical" | "High" | "Normal";
export type Leg = {
  km: number;
  seconds: number;
  method: string;
  shape: Point[];
};
export type Report = {
  geo: Point;
  priority?: Priority;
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
  geo: Point;
  gpsPaused?: boolean;
  outsideArea?: boolean;
  locationUpdatedAt?: number;
  expires?: number;
  accuracy?: number;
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
  locationRevision?: number;
  legs: Record<string, Leg>;
  mode: string;
  speed: number;
  priorityMode?: boolean;
  version: number;
  now: number;
  cases: Report[];
  volunteers: Resource[];
  centres: Resource[];
  events: {
    uid?: string;
    revision?: number;
    id: string;
    at: number;
    action: string;
    detail: string;
  }[];
  plan: Row[];
};
export type Act = (
  action: string,
  fields: Record<string, unknown>,
) => Promise<boolean>;
export const birds = ["Small bird", "Raptor"];
export const free = (c: Resource) => c.max - c.reserved - c.occupied;
export const dateLocale = () =>
  ["en-IN", "gu-IN", "hi-IN"][Number(localStorage.opsLang || 0)] || "en-IN";
export const stamp = (at: number) =>
  new Date(at * 1000).toLocaleString(dateLocale(), {
    timeZone: "Asia/Kolkata",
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
    if (r.status === 403 && path !== "login")
      window.dispatchEvent(new Event("kr-expired"));
    const error = await r.json().catch(() => null);
    throw Error(
      typeof error?.detail === "string"
        ? error.detail
        : "Request failed (" + r.status + ")",
    );
  }
  return r.json();
}
