import { useText } from "../translate";
import { Role } from "./Access";
import { useState, useEffect, useRef, useContext } from "react";
import {
  api,
  free,
  type Point,
  type Board,
  type Row,
  type Resource,
  type Report,
} from "../model";
import {
  areas,
  places,
  at,
  pins,
  routes,
  legs,
  minutes,
  type Pin,
} from "./core";
import GeoMap, { initialView } from "./Map";
import { Transport, useClock } from "./Motion";
import { grid } from "./analysis";
import { useWords } from "./locale";
type Unit = {
  geo: Point;
  open?: boolean;
  capacity?: number;
  bird?: string;
  supports?: string[];
  priority?: string;
};
type Config = { cases: Unit[]; volunteers: Unit[]; centres: Unit[] };
type Simulation = Board & { nearest: Row[]; relay: Row[] };
type Offline = {
  records: { config: Config; result: Simulation }[];
  frames: Board[];
};
const scenes = [
  "Ahmedabad · Available resources",
  "First report near Vastrapur",
  "A raptor needs specialist care",
  "Nearest first",
  "Optimize the entire queue",
  "Dispatch confirmed",
  "Two route legs",
  "Volunteer movement",
  "Pickup and transfer",
  "Verified handover",
  "Results",
];
const scenarios = [
  "Two birds",
  "Morning surge",
  "Simultaneous cases",
  "Specialist shortage",
  "Volunteer shortage",
  "River closed",
  "Repeat reports",
  "Connection loss",
  "Routing unavailable",
  "Recovery",
];
const prepare = (result: Simulation) => ({
  ...result,
  events: [],
  version: 0,
  now: 0,
  plan: result.relay,
});
function summarize(board: Board, rows: Row[]) {
  const assigned = rows.filter((r) => r.pick);
  const paths = assigned.map((r) =>
    legs(
      board,
      board.cases.find((b) => b.id === r.id)!,
      r.pick?.v,
      r.pick?.c,
    ),
  );
  const planned = {
    ...board,
    volunteers: board.volunteers.map((v) => ({
      ...v,
      task: assigned.find((r) => r.pick?.v === v.id)?.id,
    })),
    centres: board.centres.map((c) => ({
      ...c,
      reserved: assigned.filter((r) => r.pick?.c === c.id).length,
    })),
  };
  return {
    planned,
    paths,
    count: assigned.length,
    km: paths.flat().reduce((a, l) => a + l.km, 0),
    response: paths.length
      ? minutes(paths.reduce((a, l) => a + l[0].seconds, 0) / paths.length)
      : null,
  };
}
function Comparison({ result }: { result: Simulation }) {
  const tx = useText();
  const [view, follow] = useState({
      ...initialView,
      center: [72.555, 23.033] as Point,
      zoom: innerWidth < 1150 ? 10.6 : 11.65,
    }),
    [id, pick] = useState("B1");
  const t = useWords();
  const [info, inspect] = useState("");
  const a = summarize(result, result.nearest),
    b = summarize(result, result.relay);
  return (
    <>
      <div className="diff">
        <b>
          {t("Assigned", "સોંપેલ", "आवंटित")} {a.count} → {b.count}
        </b>{" "}
        · {t("Change in total travel", "કુલ અંતર ફેરફાર", "कुल दूरी में बदलाव")}{" "}
        {(b.km - a.km).toFixed(2)}
        {tx(" km ·")}{" "}
        {t(
          "Blue to pickup, green to care. Dashes show estimates.",
          "વાદળી પિકઅપ, લીલો સારવાર. તૂટેલી રેખા અંદાજ.",
          "नीला पिकअप, हरा उपचार। टूटी रेखा अनुमान।",
        )}
      </div>
      <div className="pair geoPair">
        {[a, b].map((x, j) => {
          const rows = j ? result.relay : result.nearest;
          const selected = rows.find((r) => r.id === id);
          const n = x.planned.centres.find((c) => c.id === "Garden");
          const gaps = grid(x.planned, "Small bird", result.cases, 10).filter(
            (c) => c.tier === 3,
          ).length;
          return (
            <section key={j}>
              <header>
                <h2>
                  {j
                    ? "KiteRelay"
                    : t("Nearest first", "નજીકનું પ્રથમ", "निकटतम पहले")}
                </h2>
                <b>
                  {x.count} / {rows.length}
                </b>
              </header>
              <GeoMap
                pins={pins(x.planned)}
                lines={routes(x.paths)}
                view={view}
                follow={follow}
                selected={id}
                select={(k) => {
                  if (k.startsWith("B")) {
                    pick(k);
                    inspect("");
                  } else inspect(info === k ? "" : k);
                }}
              />
              {info && (
                <p>
                  {tx(pins(x.planned).find((p) => p.id === info)?.title)} ·{" "}
                  {tx(
                    rows
                      .filter((r) => r.pick?.v === info || r.pick?.c === info)
                      .map((r) => r.id)
                      .join(", ") || "—",
                  )}
                </p>
              )}
              <div className="routeFacts">
                <b>
                  {x.km.toFixed(2)}
                  {tx(" km ·")}{" "}
                  {x.paths.length > 0 &&
                  x.paths.flat().every((l) => l.method === "OSRM")
                    ? "OSRM"
                    : tx("Est.")}
                </b>
                <span>
                  {t("Mean pickup", "સરેરાશ", "औसत")} ~{tx(x.response ?? "—")}
                  {tx(" min ")}
                </span>
                <span>
                  {t("Waiting", "બાકી", "लंबित")} {rows.length - x.count}
                </span>
              </div>
              <p>
                {t("Specialist holds", "વિશેષ અનામત", "विशेष आरक्षण")}{" "}
                {n?.reserved} / {n?.max} · {t("Crew", "ટુકડી", "दल")} {x.count} /{" "}
                {result.volunteers.length} · {gaps}{" "}
                {t("coverage gaps after holds", "ખાલી વિસ્તાર", "खाली क्षेत्र")}
              </p>
              <div className="quick">
                {rows.map((r) => (
                  <button
                    key={r.id}
                    aria-pressed={r.id === id}
                    onClick={() => pick(r.id)}
                  >
                    {r.id} → {tx(r.pick?.c || "—")}
                  </button>
                ))}
              </div>
              {selected && (
                <p>
                  {selected.pick?.v} {tx(selected.why)}{" "}
                  {tx(
                    Object.entries(selected.blocked)
                      .map(([k, v]) => k + " " + v)
                      .join(" · "),
                  )}
                </p>
              )}
            </section>
          );
        })}
      </div>
      <div className="impact">
        {t("Assignment difference", "ફેરફાર", "अंतर")} {b.count - a.count} · Δ{" "}
        {(b.km - a.km).toFixed(2)}
        {tx(" km ·")}{" "}
        {[...a.paths, ...b.paths].flat().some((l) => l.method === "OSRM")
          ? t(
              "Synthetic cases · local road network",
              "કાલ્પનિક કેસ · સ્થાનિક માર્ગો",
              "काल्पनिक मामले · स्थानीय सड़कें",
            )
          : t("Synthetic estimates", "કૃત્રિમ અંદાજ", "काल्पनिक अनुमान")}
      </div>
    </>
  );
}
function Editor({ pack }: { pack: Offline }) {
  const tx = useText();
  const [preset, P] = useState(0),
    [config, C] = useState(pack.records[0].config),
    [result, R] = useState<Simulation>(),
    [speed, S] = useState(24),
    [mode, cost] = useState("road"),
    [priority, Q] = useState(false),
    [error, E] = useState("");
  const t = useWords();
  function reset(i: number) {
    P(i);
    C(pack.records[i].config);
    Q(false);
    S(24);
    cost(i === 7 || i === 8 ? "geographic" : "road");
  }
  useEffect(() => {
    const ctrl = new AbortController();
    const original =
      config === pack.records[preset].config &&
      !priority &&
      speed === 24 &&
      (mode === "geographic" || mode === "road");
    R(undefined);
    E("");
    if (original && (preset === 7 || preset === 8 || !navigator.onLine)) {
      R(prepare(pack.records[preset].result));
      E(t("Local preset · estimates", "સ્થાનિક અંદાજ", "स्थानीय अनुमान"));
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          "/api/scenario?mode=" +
            mode +
            "&speed=" +
            speed +
            "&priority=" +
            priority,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(config),
            signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(8000)]),
          },
        );
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!ctrl.signal.aborted) R(prepare(data));
      } catch {
        if (ctrl.signal.aborted) return;
        if (original) R(prepare(pack.records[preset].result));
        E(
          original
            ? "Local preset · estimates"
            : "Reconnect to the local solver to compute edits.",
        );
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [config, priority, speed, mode]);
  return (
    <>
      <div className="quick">
        <select
          aria-label={tx("Scenario")}
          value={preset}
          onChange={(e) => reset(+e.target.value)}
        >
          {scenarios.map((x, i) => (
            <option key={i} value={i}>
              {t(
                x,
                [
                  "બે પક્ષી",
                  "સવારનો ધસારો",
                  "એક સાથે કેસ",
                  "નિષ્ણાતની અછત",
                  "સ્વયંસેવકની અછત",
                  "River બંધ",
                  "પુનરાવર્તન",
                  "જોડાણ તૂટ્યું",
                  "માર્ગ ઉપલબ્ધ નથી",
                  "પુનઃપ્રાપ્તિ",
                ][i],
                [
                  "दो पक्षी",
                  "सुबह की भीड़",
                  "एक साथ मामले",
                  "विशेषज्ञ की कमी",
                  "स्वयंसेवक की कमी",
                  "River बंद",
                  "दोहराई गई रिपोर्ट",
                  "संपर्क टूटा",
                  "मार्ग अनुपलब्ध",
                  "बहाली",
                ][i],
              )}
            </option>
          ))}
        </select>
        <select
          aria-label={tx("Route cost")}
          value={mode}
          onChange={(e) => cost(e.target.value)}
        >
          <option value="geographic">{tx("Distance")}</option>
          <option value="time">{tx("Travel time")}</option>
          <option value="road">{tx("Local OSRM")}</option>
        </select>
        <label>
          <input
            type="checkbox"
            checked={priority}
            onChange={() => Q(!priority)}
          />
          {t("Priority mode", "અગ્રતા", "प्राथमिकता")}
        </label>
        <select
          aria-label={tx("Speed km/h")}
          value={speed}
          onChange={(e) => S(+e.target.value)}
        >
          {[12, 24, 36, 48].map((x) => (
            <option value={x} key={x}>
              {tx(x)}
              {tx(" km/h ")}
            </option>
          ))}
        </select>
        <button onClick={() => reset(0)}>
          {t("Reset scenario", "ફરી ગોઠવો", "रीसेट")}
        </button>
      </div>
      <details>
        <summary>
          {t(
            "Edit synthetic resources & incidents",
            "સંસાધનો અને કેસ બદલો",
            "संसाधन और मामले बदलें",
          )}
        </summary>
        {(["cases", "volunteers", "centres"] as const).map((group, j) => (
          <div key={group}>
            <h3>{tx(group)}</h3>
            {config[group].map((unit, i) => {
              const change = (delta: Partial<Unit>) =>
                C({
                  ...config,
                  [group]: config[group].map((x, n) =>
                    i === n ? { ...x, ...delta } : x,
                  ),
                });
              return (
                <div className="quick" key={i}>
                  <b>
                    {tx(["B", "V", "C"][j])}
                    {i + 1}
                  </b>
                  <select
                    aria-label={tx("Position")}
                    value={areas.find((x) => places[x] === unit.geo) || ""}
                    onChange={(e) => change({ geo: places[e.target.value] })}
                  >
                    <option disabled value="">
                      {tx(unit.geo.join(", "))}
                    </option>
                    {areas.map((a) => (
                      <option key={a} value={a}>
                        {tx(a)}
                      </option>
                    ))}
                  </select>
                  {j === 0 ? (
                    <>
                      <select
                        aria-label={tx("Category")}
                        value={unit.bird}
                        onChange={(e) => change({ bird: e.target.value })}
                      >
                        <option value="Small bird">{tx("Small bird")}</option>
                        <option value="Raptor">{tx("Raptor")}</option>
                      </select>
                      <select
                        aria-label={tx("Priority")}
                        value={unit.priority}
                        onChange={(e) => change({ priority: e.target.value })}
                      >
                        <option value="Normal">{tx("Normal")}</option>
                        <option value="High">{tx("High")}</option>
                        <option value="Critical">{tx("Critical")}</option>
                      </select>
                    </>
                  ) : (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={unit.open}
                          onChange={() => change({ open: !unit.open })}
                        />
                        {t("Open", "ખુલ્લું", "खुला")}
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={unit.supports?.includes("Raptor")}
                          onChange={(e) =>
                            change({
                              supports: e.target.checked
                                ? ["Small bird", "Raptor"]
                                : ["Small bird"],
                            })
                          }
                        />
                        {t("Specialist", "નિષ્ણાત", "विशेषज्ञ")}
                      </label>
                      {j === 2 && (
                        <label>
                          {t("Slots", "સ્થાન", "स्थान")}
                          <input
                            type="number"
                            min={0}
                            max={30}
                            value={unit.capacity}
                            onChange={(e) =>
                              change({
                                capacity: Math.min(
                                  30,
                                  Math.max(0, Math.round(+e.target.value)),
                                ),
                              })
                            }
                          />
                        </label>
                      )}
                    </>
                  )}
                  {j !== 2 && (
                    <button
                      disabled={config[group].length === 1}
                      onClick={() =>
                        C({
                          ...config,
                          [group]: config[group].filter((_, n) => n !== i),
                        })
                      }
                    >
                      −
                    </button>
                  )}
                </div>
              );
            })}
            {j !== 2 && (
              <button
                disabled={config[group].length >= (j === 0 ? 30 : 12)}
                onClick={() =>
                  C({
                    ...config,
                    [group]: [
                      ...config[group],
                      {
                        ...config[group][0],
                        geo: places[areas[config[group].length % areas.length]],
                      },
                    ],
                  })
                }
              >
                {j
                  ? t("Add volunteer", "સ્વયંસેવક ઉમેરો", "स्वयंसेवक जोड़ें")
                  : t("Add incident", "કેસ ઉમેરો", "मामला जोड़ें")}
              </button>
            )}
          </div>
        ))}
      </details>
      {preset === 6 && (
        <p>
          {tx(
            "Repeat reports are treated as separate cases for this stress test. ",
          )}
        </p>
      )}
      {error && <p>{tx(error)}</p>}
      {result ? (
        <Comparison result={result} />
      ) : (
        !error && <p>{tx("Calculating…")}</p>
      )}
    </>
  );
}
function Guided({ pack, exit }: { pack: Offline; exit: () => void }) {
  const tx = useText();
  const clock = useClock(77000),
    t = useWords(),
    root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    clock.play(true);
  }, []);
  const step = Math.min(10, Math.floor(clock.frame * 11));
  const s = prepare(pack.records[0].result);
  const a = summarize(s, s.nearest),
    b = summarize(s, s.relay);
  const x = step === 3 ? a : b;
  const snap =
    step >= 9
      ? pack.frames[7]
      : step >= 8
        ? pack.frames[5]
        : step >= 7
          ? pack.frames[3]
          : step >= 5
            ? pack.frames[1]
            : s;
  const board = {
    ...(step === 3 || step === 4 ? x.planned : snap),
    now: 0,
    cases: snap.cases.slice(0, step === 0 ? 0 : step === 1 ? 1 : 2),
  };
  const markers = pins(board);
  if (step === 7 || step === 8)
    x.paths.forEach((path, j) => {
      const m = markers.find((p) => p.id === s.relay[j].pick?.v);
      if (m) m.geo = at([path[step - 7]], clock.frame * 11 - step);
    });
  return (
    <div className="presentation" ref={root}>
      <div className="quick">
        <small>
          {tx("Simulation · ")}
          {step + 1}/11
        </small>
        <h2>
          {t(
            scenes[step],
            [
              "અમદાવાદમાં ઉપલબ્ધ સંસાધનો",
              "વસ્ત્રાપુર પાસે પ્રથમ જાણ",
              "શિકારી પક્ષીને ખાસ સારવાર જોઈએ",
              "નજીકનું પ્રથમ",
              "આખી કતારની ફાળવણી",
              "સોંપણી થઈ",
              "માર્ગના બે ભાગ",
              "સ્વયંસેવકની ગતિ",
              "પક્ષી સાથે કેન્દ્ર તરફ",
              "હસ્તાંતરણની પુષ્ટિ",
              "પરિણામ",
            ][step],
            [
              "अहमदाबाद में उपलब्ध संसाधन",
              "वस्त्रापुर के पास पहली सूचना",
              "शिकारी पक्षी को विशेष देखभाल चाहिए",
              "निकटतम पहले",
              "पूरी कतार का आवंटन",
              "आवंटन की पुष्टि",
              "मार्ग के दो भाग",
              "स्वयंसेवक की गति",
              "पक्षी के साथ केंद्र की ओर",
              "हस्तांतरण सत्यापित",
              "परिणाम",
            ][step],
          )}
        </h2>
        <button onClick={() => root.current?.requestFullscreen?.()}>⛶</button>
        <button onClick={() => clock.to(1)}>{t("Skip", "છોડો", "छोड़ें")}</button>
        <button onClick={exit}>{t("Exit", "બહાર", "बाहर")}</button>
      </div>
      <GeoMap
        pins={markers}
        lines={step >= 3 && step < 9 ? routes(x.paths) : []}
        selected={step === 1 ? "B1" : step === 2 ? "B2" : ""}
      />
      <div className="impact" aria-live="polite">
        {tx(
          step === 0
            ? "Two volunteers and two centres in Ahmedabad."
            : step === 1
              ? "B1 · Small bird near Vastrapur · " +
                Math.floor(clock.frame * 77 - 7) +
                " s"
              : step === 2
                ? "B2 · Only Garden can accept this raptor."
                : step === 3
                  ? "B1 → " +
                    s.nearest[0].pick?.c +
                    " · B2 · " +
                    s.nearest[1].why
                  : step < 7
                    ? s.relay.map((r) => r.id + " → " + r.pick?.c).join(" · ") +
                      " · " +
                      s.relay[0].why
                    : step === 7
                      ? "Blue · to the bird"
                      : step === 8
                        ? "Bird collected · green transfer leg"
                        : step === 9
                          ? snap.events
                              .slice(-4)
                              .map((e) => e.action)
                              .join(" · ")
                          : "Completed " +
                            board.cases.filter((c) => c.status === "Completed")
                              .length +
                            " · Nearest " +
                            a.count +
                            " vs KiteRelay " +
                            b.count +
                            " · Δ " +
                            (b.km - a.km).toFixed(2) +
                            " km",
        )}
        <div>
          {tx(
            board.centres
              .map(
                (c) =>
                  c.id +
                  " " +
                  c.reserved +
                  " held / " +
                  c.occupied +
                  " occupied / " +
                  c.max +
                  " slots",
              )
              .join(" · "),
          )}
        </div>
      </div>
      <Transport clock={clock} step={1 / 11} />
    </div>
  );
}
function Replay({ pack }: { pack: Offline }) {
  const tx = useText();
  const [recorded, set] = useState<Board[]>([]),
    [useSaved, saved] = useState(false),
    [id, select] = useState(""),
    [error, warn] = useState("");
  const t = useWords();
  const role = useContext(Role);
  useEffect(() => {
    if (role !== "admin" && role !== "dispatcher") return;
    let active = true;
    api<Board[]>("replay")
      .then((rows) => {
        if (active) set(rows);
      })
      .catch(() => warn("Offline · demo session only"));
    return () => {
      active = false;
    };
  }, [role]);
  const all = useSaved ? recorded : pack.frames;
  const frames = all.filter(
    (f) =>
      !id ||
      (useSaved ? f.events : f.events.slice(-1)).some((e) => e.id === id),
  );
  const clock = useClock(frames.length * 4000);
  const i = Math.min(
    frames.length - 1,
    Math.floor(clock.frame * frames.length),
  );
  const s = frames[i];
  const board = {
    ...s,
    now: s.events.at(-1)?.at || 0,
    speed: 24,
    cases: s.cases.filter((b) => !id || b.id === id),
  };
  const markers = pins(board);
  const paths = board.cases.map((b) => {
    const path = legs(board, b, b.v, b.c);
    const v = markers.find((x) => x.id === b.v);
    if (v && path.length && ["Accepted", "In transit"].includes(b.status))
      v.geo = at(
        [path[b.status === "Accepted" ? 0 : 1]],
        Math.min(1, clock.frame * frames.length - i),
      );
    return path;
  });
  return (
    <>
      <div className="quick">
        <button
          aria-pressed={!useSaved}
          onClick={() => {
            saved(false);
            select("");
            clock.to(0);
          }}
        >
          {t("Demo session", "ડેમો", "डेमो")}
        </button>
        <button
          disabled={!recorded.length}
          aria-pressed={useSaved}
          onClick={() => {
            saved(true);
            select("");
            clock.to(0);
          }}
        >
          {t("Recorded events", "નોંધાયેલી ઘટનાઓ", "दर्ज घटनाएँ")} (
          {recorded.length})
        </button>
        <select
          aria-label={tx("Replay reference")}
          value={id}
          onChange={(e) => {
            select(e.target.value);
            clock.to(0);
          }}
        >
          <option value="">{tx("All")}</option>
          {[
            ...new Set(
              all.flatMap((f) =>
                f.events
                  .filter((e) => f.cases.some((b) => b.id === e.id))
                  .map((e) => e.id),
              ),
            ),
          ].map((k) => (
            <option key={k} value={k}>
              {tx(k)}
            </option>
          ))}
        </select>
      </div>
      <p>
        {tx(error)} ·{" "}
        {t(
          "Read only · interpolated movement",
          "ફક્ત વાંચન · અનુમાનિત ગતિ",
          "केवल पठन · अनुमानित गति",
        )}
      </p>
      <GeoMap pins={markers} lines={routes(paths)} />
      <Transport clock={clock} step={1 / frames.length} />
      <p>
        {i + 1} / {frames.length} ·{" "}
        {tx(
          s.events
            .slice(useSaved ? 0 : -1)
            .map((e) => e.id + " · " + e.action + " " + e.detail)
            .join(" / "),
        )}
      </p>
      <div>
        {tx(
          board.centres
            .map((c) => c.id + " · " + free(c) + " free")
            .join(" / "),
        )}
      </div>
    </>
  );
}
export default function Studio({ start = 0 }: { start?: number }) {
  const tx = useText();
  const identity = useContext(Role);
  const [pack, set] = useState<Offline>(),
    [tab, T] = useState(start),
    [failed, fail] = useState(false);
  const t = useWords();
  useEffect(() => {
    fetch("/scenarios.json")
      .then((r) => r.json())
      .then(set)
      .catch(() => fail(true));
  }, []);
  return (
    <section className="studio">
      <small>
        {tx("Ahmedabad · ")}
        {t("Isolated simulation", "અલગ અનુકરણ", "अलग अनुकरण")}
      </small>
      <div className="tabs">
        {[
          t("Compare routes", "માર્ગ સરખાવો", "मार्ग तुलना"),
          t("Run Rescue Simulation", "બચાવ અનુકરણ", "बचाव अनुकरण"),
          t("Replay", "ફરી જુઓ", "पुनः देखें"),
        ].map((n, i) => (
          <button key={n} aria-pressed={tab === i} onClick={() => T(i)}>
            {tx(n)}
          </button>
        ))}
      </div>
      {pack ? (
        tab === 0 ? (
          <Editor pack={pack} />
        ) : tab === 1 ? (
          <Guided pack={pack} exit={() => T(0)} />
        ) : (
          <Replay key={identity} pack={pack} />
        )
      ) : failed ? (
        tx("Reload to restore the offline pack.")
      ) : (
        tx("Loading…")
      )}
    </section>
  );
}
