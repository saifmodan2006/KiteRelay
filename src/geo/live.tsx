import { useEffect, useRef, useState, createContext } from "react";
import type { Board } from "../model";
export const Live = createContext({
  dark: false,
  online: false,
  channel: "",
  sync: 0,
  mode: "geographic",
  speed: 24,
  priority: false,
  modeSet: (_: string) => {},
  speedSet: (_: number) => {},
  prioritySet: (_: boolean) => {},
  alerts: [] as string[],
  clear: () => {},
  pending: 0,
});
export const query = (s: Pick<Board, "mode" | "speed" | "priorityMode">) =>
  "?mode=" + s.mode + "&speed=" + s.speed + "&priority=" + !!s.priorityMode;
export function useLive(page: string, flash: (m: string) => void) {
  const enabled = ["Operations", "Resources", "Activity"].includes(page);
  const [s, S] = useState<Board>(),
    [offline, O] = useState(!navigator.onLine),
    [channel, status] = useState("Polling"),
    [sync, stamp] = useState(0),
    [mode, modeSet] = useState("road"),
    [speed, speedSet] = useState(24),
    [priority, prioritySet] = useState(false),
    [alerts, save] = useState<string[]>([]);
  const previous = useRef<Board | undefined>(undefined),
    controller = useRef<AbortController | undefined>(undefined);
  const alert = (text: string) => {
    save((a) => (a[0] === text ? a : [text, ...a].slice(0, 30)));
    flash(text);
  };
  async function refresh(force = true) {
    if (!enabled) return;
    if (!force && controller.current) return;
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    try {
      const old = previous.current;
      const since =
        !force && old && Math.floor(Date.now() / 1000) - old.now < 30
          ? old.version
          : -1;
      const r = await fetch(
        "/api/state" +
          query({ mode, speed, priorityMode: priority }) +
          "&location=" +
          (old?.locationRevision || 0) +
          "&since=" +
          since,
        { signal: AbortSignal.any([c.signal, AbortSignal.timeout(16000)]) },
      );
      if (r.status === 403) {
        window.dispatchEvent(new Event("kr-expired"));
        return;
      }
      if (!r.ok) throw Error();
      const next = await r.json();
      if (c.signal.aborted || (old && next.version < old.version)) return;
      stamp(Date.now());
      O(false);
      if (next.unchanged) return;
      const board = next as Board;
      if (old && board.version > old.version) {
        const updates = board.events.filter(
          (e) => e.revision && e.revision > old.version,
        );
        for (const e of updates)
          alert(e.id + " · " + e.action + " · " + e.detail);
        if (board.version > old.version + 1)
          alert(
            "Reconciled revisions " + (old.version + 1) + "–" + board.version,
          );
      }
      const warnings = (b: Board) => [
        ...b.cases
          .filter(
            (x) =>
              x.priority === "Critical" &&
              !["Completed", "Cancelled", "Duplicate"].includes(x.status),
          )
          .map((x) => x.id + " · Critical"),
        ...b.plan.filter((x) => !x.pick).map((x) => x.id + " · " + x.why),
        ...b.centres
          .filter((x) => x.reserved + x.occupied >= x.max)
          .map((x) => x.name + " · Full"),
        ...[...b.centres, ...b.volunteers]
          .filter((x) => x.open && b.now - x.updated >= 3600)
          .map((x) => x.name + " · Stale"),
      ];
      if (old) {
        for (const v of board.volunteers) {
          const prior = old.volunteers.find((x) => x.id === v.id);
          if (v.gpsPaused && !prior?.gpsPaused)
            alert(v.name + " · GPS interrupted");
          if (prior?.gpsPaused && !v.gpsPaused && v.expires)
            alert(v.name + " · GPS restored");
        }
        const past = new Set(warnings(old));
        for (const x of warnings(board)) if (!past.has(x)) alert(x);
      }
      previous.current = board;
      S(board);
    } catch {
      if (!c.signal.aborted) O(true);
    } finally {
      if (controller.current === c) controller.current = undefined;
    }
  }
  useEffect(() => {
    const online = () => {
      if (enabled) void refresh();
      else O(false);
      alert("Connection restored · checking updates");
    };
    const lost = () => {
      O(true);
      alert("Connection lost");
    };
    window.addEventListener("online", online);
    window.addEventListener("offline", lost);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", lost);
    };
  }, [enabled, speed, mode, priority]);
  useEffect(() => {
    if (!enabled) {
      S(undefined);
      save([]);
      previous.current = undefined;
      return;
    }
    let live = true,
      ws: WebSocket | undefined,
      retry = 0,
      timer = 0;
    function connect() {
      if (!live || !["localhost", "127.0.0.1"].includes(location.hostname))
        return;
      ws = new WebSocket(location.origin.replace(/^http/, "ws") + "/api/live");
      ws.onopen = () => {
        retry = 0;
        if (live) status("Live");
      };
      ws.onmessage = (e) => {
        if (
          live &&
          previous.current &&
          (JSON.parse(e.data).version > previous.current.version ||
            JSON.parse(e.data).locationRevision !==
              previous.current.locationRevision)
        )
          void refresh();
      };
      ws.onclose = () => {
        if (live) {
          status("Polling");
          timer = window.setTimeout(
            connect,
            Math.min(30000, 1000 * 2 ** retry++) + Math.random() * 400,
          );
        }
      };
    }
    void refresh();
    connect();
    const expiry = setInterval(() => {
      if (
        previous.current?.volunteers.some(
          (v) => v.expires && v.expires * 1000 <= Date.now(),
        )
      ) {
        previous.current = undefined;
        S(undefined);
        void refresh();
      }
    }, 1000);
    const poll = setInterval(() => void refresh(false), 6000);
    return () => {
      live = false;
      controller.current?.abort();
      ws?.close();
      clearTimeout(timer);
      clearInterval(poll);
      clearInterval(expiry);
    };
  }, [enabled, speed, mode, priority]);
  return {
    s,
    offline,
    refresh,
    options: {
      online: !offline,
      channel,
      sync,
      mode,
      speed,
      priority,
      modeSet,
      speedSet,
      prioritySet,
      alerts,
      clear: () => save([]),
    },
  };
}
