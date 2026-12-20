import { useContext, useEffect, useState, useMemo } from "react";
import {
  type Board,
  type Report,
  type Point,
  free,
  type Choice,
} from "../model";
import {
  area,
  areas,
  active,
  waiting,
  open,
  routes,
  legs,
  pins,
  km,
  places,
  minutes,
} from "./core";
import { buckets, delays, display, summarize, grid, csv } from "./analysis";
import { Live } from "./live";
import { useWords } from "./locale";
import GeoMap from "./Map";
import { Motion } from "./Motion";
export const defaults = {
  bird: "",
  status: "",
  area: "",
  priority: "",
  time: "",
  start: "",
  end: "",
  sort: "Oldest",
  metric: "",
};
type Filter = typeof defaults;
export function match(s: Board, b: Report, f: Filter) {
  const date = new Date((b.created + 19800) * 1000).toISOString().slice(0, 10);
  return (
    (!f.time || s.now - b.created <= Number(f.time) * 3600) &&
    (!f.start || date >= f.start) &&
    (!f.end || date <= f.end) &&
    (!f.bird || f.bird === b.bird) &&
    (!f.status || f.status === b.status) &&
    (!f.area || f.area === area(b.geo)) &&
    (!f.priority || f.priority === (b.priority || "Normal")) &&
    (!f.metric ||
      (f.metric === "waiting" && waiting(b)) ||
      (f.metric === "busy" && !!b.v) ||
      (f.metric === "response" &&
        s.events.some((e) => e.action === "assign" && e.id === b.id)))
  );
}
function fmt(ts: number) {
  return ts
    ? new Date(ts).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        day: "numeric",
        month: "short",
      })
    : "—";
}
export function Overview({
  s,
  filter,
  set,
  change,
}: {
  s: Board;
  filter: Filter;
  set: (x: Filter) => void;
  change: (x: string) => void;
}) {
  const live = useContext(Live),
    t = useWords();
  const [now, update] = useState(Date.now()),
    [bell, toggle] = useState(false);
  useEffect(() => {
    const tick = setInterval(() => update(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const list = s.cases.filter(active),
    busy = s.volunteers.filter((v) => v.task).length;
  const kpis: [string, string | number, Partial<Filter>, string?][] = [
    [t("Active", "સક્રિય", "सक्रिय"), list.length, {}],
    [
      t("Critical", "ગંભીર", "गंभीर"),
      list.filter((b) => b.priority === "Critical").length,
      { priority: "Critical" },
    ],
    [
      t("Available crew", "ઉપલબ્ધ", "उपलब्ध"),
      s.volunteers.filter((v) => open(v, s.now)).length,
      {},
      "Resources",
    ],
    [
      t("Free slots", "ખાલી જગ્યા", "खाली स्थान"),
      s.centres.reduce((a, c) => a + (open(c, s.now) ? free(c) : 0), 0),
      {},
      "Resources",
    ],
    [
      t("Unassigned", "બાકી", "लंबित"),
      list.filter(waiting).length,
      { metric: "waiting" },
    ],
    [
      t("In transit", "રસ્તામાં", "रास्ते में"),
      list.filter((b) => b.status === "In transit").length,
      { status: "In transit" },
    ],
    [
      t("Completed", "પૂર્ણ", "पूर्ण"),
      s.cases.filter((b) => b.status === "Completed").length,
      { status: "Completed" },
      "Closed",
    ],
    [
      t("Median response", "મધ્ય સમય", "मध्य समय"),
      display(
        delays(
          s,
          s.cases.filter((x) => x.status !== "Duplicate"),
        ).median,
      ),
      { metric: "response" },
      "All",
    ],
    [
      t("Crew in use", "વ્યસ્ત", "व्यस्त"),
      s.volunteers.length
        ? Math.round((100 * busy) / s.volunteers.length) + "%"
        : "—",
      { metric: "busy" },
    ],
  ];
  const labels: Record<string, string> = {
    bird: t("Bird", "પક્ષી", "पक्षी"),
    area: t("Area", "વિસ્તાર", "क्षेत्र"),
    priority: t("Priority", "અગ્રતા", "प्राथमिकता"),
    status: t("Status", "સ્થિતિ", "स्थिति"),
    sort: t("Sort", "ક્રમ", "क्रम"),
    time: t("Hours", "કલાક", "घंटे"),
  };
  return (
    <>
      <div className="quick connection">
        <b>
          {live.online
            ? live.channel
            : t("Offline · stale", "ઓફલાઇન", "ऑफ़लाइन")}
        </b>{" "}
        {fmt(now)} IST · {t("Synced", "સમન્વય", "सिंक")} {fmt(live.sync)} · r
        {s.version}
        <button onClick={() => toggle(!bell)} aria-expanded={bell}>
          {t("Alerts", "સૂચનાઓ", "सूचनाएँ")} ({live.alerts.length + live.pending})
        </button>
        {bell && (
          <div className="inbox" aria-live="polite">
            {live.pending} {t("pending", "બાકી", "लंबित")}
            {live.alerts.map((a, i) => (
              <div key={i}>{a}</div>
            ))}
            <button
              onClick={() => {
                toggle(false);
                live.clear();
              }}
            >
              {t("Dismiss", "બંધ", "हटाएँ")}
            </button>
          </div>
        )}
      </div>
      <div className="kpis">
        {kpis.map(([name, val, x, tab]) => (
          <button
            key={name}
            onClick={() => {
              if (tab === "Resources") {
                location.hash = tab;
                return;
              }
              set({ ...defaults, ...x });
              change(tab || "Active");
            }}
          >
            <span>{name}</span>
            <strong>{val}</strong>
          </button>
        ))}
      </div>
      <details className="filters">
        <summary>
          {t("Filters & dispatch settings", "ફિલ્ટર અને આયોજન", "फ़िल्टर और योजना")}{" "}
          · {s.mode} · {s.speed} km/h {s.priorityMode ? "· ★" : ""}
        </summary>
        <div className="quick">
          {Object.entries({
            bird: ["Small bird", "Raptor"],
            priority: ["Critical", "High", "Normal"],
            area: areas,
            status: [...new Set(s.cases.map((b) => b.status))],
            sort: ["Oldest", "Newest", "Nearest"],
            time: ["1", "6", "24", "168"],
          }).map(([k, values]) => (
            <label key={k}>
              {labels[k]}
              <select
                value={filter[k as keyof Filter]}
                onChange={(e) => set({ ...filter, [k]: e.target.value })}
              >
                {k !== "sort" && (
                  <option value="">{t("All", "બધા", "सभी")}</option>
                )}
                {values.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          {(["start", "end"] as const).map((k, i) => (
            <label key={k}>
              {i ? t("Until", "સુધી", "तक") : t("From", "થી", "से")}
              <input
                type="date"
                value={filter[k]}
                onChange={(e) => set({ ...filter, [k]: e.target.value })}
              />
            </label>
          ))}
          <label>
            {t("Cost", "ખર્ચ", "लागत")}
            <select
              value={live.mode}
              onChange={(e) => live.modeSet(e.target.value)}
            >
              {["geographic", "time", "road", "synthetic"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            km/h
            <select
              value={live.speed}
              onChange={(e) => live.speedSet(+e.target.value)}
            >
              {[10, 15, 20, 24, 30, 40, 50].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={live.priority}
              onChange={(e) => live.prioritySet(e.target.checked)}
            />
            {t("Prioritize critical", "ગંભીરને અગ્રતા", "गंभीर पहले")}
          </label>
          <button
            onClick={() => {
              set(defaults);
              change("Active");
            }}
          >
            {t("Clear filters", "ફિલ્ટર દૂર", "फ़िल्टर हटाएँ")}
          </button>
        </div>
      </details>
    </>
  );
}

export function RescueMap({
  s,
  list,
  current,
  pick,
  select,
}: {
  s: Board;
  list: Report[];
  current?: Report;
  pick?: Partial<Choice>;
  select: (id: string) => void;
}) {
  const t = useWords();
  const [analytics, expandAnalytics] = useState(false);
  const [history, trend] = useState<Board[]>([]);
  useEffect(() => {
    if (!analytics) return;
    const c = new AbortController();
    fetch("/api/replay", { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(trend)
      .catch(() => {
        if (!c.signal.aborted) trend([]);
      });
    return () => c.abort();
  }, [analytics, s.version]);
  const [resource, inspect] = useState(""),
    [heat, density] = useState(false),
    [cover, coverage] = useState(false),
    [power, strength] = useState(2),
    [limit, threshold] = useState(10);
  const [position, move] = useState<Point>(),
    [shift, relocate] = useState(""),
    [target, destination] = useState("Vastrapur"),
    [category, species] = useState("Small bird"),
    [light, small] = useState(false);
  useEffect(() => inspect(""), [current?.id]);
  const r = [...s.volunteers, ...s.centres].find((x) => x.id === resource);
  const path = current ? legs(s, current, pick?.v, pick?.c) : [];
  const chosen =
    shift && s.volunteers.some((v) => v.id === shift && open(v, s.now))
      ? { id: shift, p: places[target] }
      : undefined;
  const summary = useMemo(() => summarize(s, list), [s, list]);
  const before = useMemo(
    () => (cover ? grid(s, category, summary.unique, limit) : []),
    [s, category, summary, limit, cover],
  );
  const after = useMemo(
    () =>
      cover && chosen
        ? grid(s, category, summary.unique, limit, chosen)
        : before,
    [s, category, summary, limit, cover, shift, target],
  );
  const markers = pins({ ...s, cases: list });
  if (cover && chosen) {
    const v = markers.find((x) => x.id === shift);
    if (v) v.geo = chosen.p;
  }
  if (position && pick?.v) {
    const volunteer = markers.find((x) => x.id === pick.v);
    if (volunteer) {
      volunteer.geo = position;
      volunteer.kind = "moving";
      volunteer.tone = "Assigned";
      volunteer.title += " · Simulation";
    }
  }
  const other = list
    .filter((x) => x !== current && x.v)
    .map((b) => legs(s, b, b.v, b.c));
  const cells = (rows: typeof before) => rows.filter((x) => x.tier === 3);
  const lack = (rows: typeof before) =>
    cells(rows).reduce((n, c) => n + c.active, 0);
  const change = after.filter(
    (c, i) => before[i].tier === 3 && c.tier !== 3,
  ).length;
  const lost = after.filter(
    (c, i) => before[i].tier !== 3 && c.tier === 3,
  ).length;
  const counts = summary.areas;
  const loc = area;
  const selectedCell =
    current && after.length
      ? after.reduce((a, b) =>
          km(a.geo, current.geo) < km(b.geo, current.geo) ? a : b,
        )
      : undefined;
  const cap = s.centres.reduce((n, x) => n + x.max, 0);
  const count = s.centres.reduce((n, x) => n + x.reserved + x.occupied, 0);
  return (
    <section className="geoPanel">
      <div className="quick layerbar">
        <button aria-pressed={heat} onClick={() => density(!heat)}>
          {t("Heatmap", "ઘનતા", "घनत्व")}
        </button>
        <button aria-pressed={cover} onClick={() => coverage(!cover)}>
          {t("Coverage", "પહોંચ", "पहुँच")}
        </button>
        <button aria-pressed={light} onClick={() => small(!light)}>
          {t("Volunteer view", "સ્વયંસેવક", "स्वयंसेवक")}
        </button>
        {heat && (
          <input
            aria-label={t("Intensity", "તીવ્રતા", "तीव्रता")}
            type="range"
            min={1}
            max={5}
            value={power}
            onChange={(e) => strength(+e.target.value)}
          />
        )}
      </div>
      <GeoMap
        key={String(light)}
        light={light}
        pins={markers}
        lines={routes([path, ...other])}
        cells={after}
        heat={heat ? summary.unique.map((x) => x.geo) : []}
        intensity={power}
        selected={resource || current?.id}
        focus={r?.geo || current?.geo}
        select={(id) => {
          if (list.some((x) => x.id === id)) {
            select(id);
            inspect("");
          } else if (id !== "moving") inspect(id);
        }}
      />
      <div className="quick locator">
        {[...s.volunteers, ...s.centres].map((x) => (
          <button
            key={x.id}
            aria-pressed={resource === x.id}
            onClick={() => inspect(resource === x.id ? "" : x.id)}
          >
            {x.name.split(" ")[0]} ·{" "}
            {x.zone
              ? x.task
                ? "●"
                : open(x, s.now)
                  ? "○"
                  : "–"
              : open(x, s.now)
                ? free(x)
                : "–"}
          </button>
        ))}
      </div>
      {r && (
        <aside className="detailbox">
          <button onClick={() => inspect("")} aria-label="Close">
            ×
          </button>
          <b>
            {r.name} · {loc(r.geo)}
          </b>
          <div>
            {r.supports.join(" / ")} ·{" "}
            {r.open
              ? s.now - r.updated >= 3600
                ? "Stale"
                : r.task || "Open"
              : "Offline"}{" "}
            · {fmt(r.updated * 1000)} IST
          </div>
          {current && (
            <div>
              {km(r.geo, current.geo).toFixed(2)} km · ~
              {minutes((km(r.geo, current.geo) * 3600) / s.speed)} min
            </div>
          )}
          {r.zone ? (
            <p>
              {t(
                "Simulated position · GPS sharing disabled",
                "અનુકરણ · GPS બંધ",
                "अनुकरण · GPS बंद",
              )}
            </p>
          ) : (
            <>
              <meter
                aria-label={r.name}
                max={r.max || 1}
                value={r.occupied + r.reserved}
              />
              <div>
                {r.occupied} occupied · {r.reserved} held · {free(r)} / {r.max}{" "}
                free
              </div>
              {s.cases
                .filter((x) => x.c === r.id)
                .map((x) => (
                  <div key={x.id}>
                    {x.id} · {x.status}
                  </div>
                ))}
            </>
          )}
        </aside>
      )}
      {path.length > 0 && (
        <>
          <div className="routeFacts">
            {path.map((leg, i) => (
              <div key={i}>
                <b>
                  {i
                    ? t("Transfer", "પરિવહન", "स्थानांतरण")
                    : t("Pickup", "બચાવ", "पिकअप")}
                </b>{" "}
                {leg.km.toFixed(2)} km · ~{minutes(leg.seconds)} min
              </div>
            ))}
            <div>
              <b>{t("Total", "કુલ", "कुल")}</b>{" "}
              {(path[0].km + path[1].km).toFixed(2)} km · ~
              {minutes(path[0].seconds + path[1].seconds)} min
            </div>
          </div>
          <div className="caption">
            {path.every((l) => l.method === "OSRM")
              ? "OSRM"
              : t(
                  "Dashed = straight-line estimate",
                  "તૂટેલી રેખા = સીધો અંદાજ",
                  "टूटी रेखा = सीधा अनुमान",
                )}{" "}
            · {s.speed} km/h · {fmt(s.now * 1000)} IST
          </div>
          <Motion
            key={current?.id + JSON.stringify(pick)}
            route={path}
            move={move}
          />
        </>
      )}
      {heat && (
        <p>
          {t("Synthetic hotspots", "કૃત્રિમ ઘનતા", "कृत्रिम घनत्व")} ·{" "}
          {counts
            .slice(0, 4)
            .map((x) => x.slice(0, 2).join(" "))
            .join(" · ")}
        </p>
      )}
      {heat && (
        <div className="quick">
          {counts.slice(0, 4).map(([label, count]) => (
            <button
              key={label}
              onClick={() => {
                const incident = list.find((x) => area(x.geo) === label);
                if (incident) {
                  select(incident.id);
                  inspect("");
                }
              }}
            >
              {label} · {count}
            </button>
          ))}
        </div>
      )}
      {cover && (
        <div className="detailbox">
          <b>{t("Coverage preview", "પહોંચનું પૂર્વદર્શન", "पहुँच पूर्वावलोकन")}</b>
          <div className="quick">
            <select
              aria-label="Category"
              value={category}
              onChange={(e) => species(e.target.value)}
            >
              <option>Small bird</option>
              <option>Raptor</option>
            </select>
            <select
              aria-label="Threshold"
              value={limit}
              onChange={(e) => threshold(+e.target.value)}
            >
              {[5, 10, 15].map((n) => (
                <option key={n} value={n}>
                  {n} min
                </option>
              ))}
            </select>
            <select
              aria-label="Relocate"
              value={shift}
              onChange={(e) => relocate(e.target.value)}
            >
              <option value="">
                {t("Move volunteer", "સ્થળ બદલો", "स्थान बदलें")}
              </option>
              {s.volunteers
                .filter((v) => open(v, s.now))
                .map((v) => (
                  <option value={v.id} key={v.id}>
                    {v.name}
                  </option>
                ))}
            </select>
            <select
              aria-label="Destination"
              value={target}
              onChange={(e) => destination(e.target.value)}
            >
              {areas.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
          <p>
            🟩 ≤{limit} · 🟨 ≤{2 * limit} · 🟧 ≤{3 * limit} min · 🟥{" "}
            {t("late or unavailable", "મોડું કે અનુપલબ્ધ", "देरी या अनुपलब्ध")}
          </p>
          <div>
            {t("Gaps", "અછત", "कमी")} {cells(before).length} →{" "}
            {cells(after).length} / {after.length} · +{change} −{lost} ·{" "}
            {t("Uncovered cases", "પહોંચ બહાર", "पहुँच से बाहर")} {lack(before)} →{" "}
            {lack(after)}
          </div>
          {selectedCell && (
            <p>
              {selectedCell.label} · {selectedCell.volunteer || "—"}{" "}
              {Number.isFinite(selectedCell.pickup)
                ? selectedCell.pickup.toFixed(1) + " min"
                : "—"}{" "}
              → {selectedCell.centre || "—"}{" "}
              {Number.isFinite(selectedCell.transfer)
                ? selectedCell.transfer.toFixed(1) + " min"
                : "—"}{" "}
              · {selectedCell.available} crew · {selectedCell.slots} slots ·{" "}
              {selectedCell.active} active · {selectedCell.waiting} waiting
            </p>
          )}
          {chosen && (
            <b>
              {change > lost
                ? "Fewer gaps"
                : change === lost
                  ? "No net gain"
                  : "Keep current position"}
            </b>
          )}
        </div>
      )}
      <details
        className="analytics"
        onToggle={(e) => expandAnalytics(e.currentTarget.open)}
      >
        <summary>
          {t("Geographical analytics", "ભૌગોલિક વિશ્લેષણ", "भौगोलिक विश्लेषण")}
        </summary>
        <p>
          {list.length} reports · {summary.unique.length} unique ·{" "}
          {list.length - summary.unique.length} duplicates ·{" "}
          {summary.unique.filter((x) => x.status === "Completed").length}{" "}
          completed · {summary.unique.filter(waiting).length} waiting
        </p>
        <p>
          Mean {display(summary.delay.average)} · Median{" "}
          {display(summary.delay.median)} · P90 {display(summary.delay.p90)} ·{" "}
          {summary.travel.toFixed(1)} active km ·{" "}
          {cap ? Math.round((count / cap) * 100) + "%" : "—"} slots in use
        </p>
        {[
          buckets(summary.unique, (b) => b.bird),
          buckets(summary.unique, (b) =>
            new Date(b.created * 1000).toLocaleString("en-IN", {
              hour: "numeric",
              timeZone: "Asia/Kolkata",
            }),
          ),
        ].map((arr, j) => (
          <p key={j}>{arr.map(([k, v]) => k + " · " + v.length).join(" / ")}</p>
        ))}
        <h3>
          {t(
            "Availability by revision",
            "આવૃત્તિ પ્રમાણે ઉપલબ્ધતા",
            "संस्करण के अनुसार उपलब्धता",
          )}
        </h3>
        {history.length ? (
          <div className="trend">
            {history.slice(-12).map((f) => {
              const now = f.events.at(-1)?.at || 0;
              const crew = f.volunteers.filter((v) => open(v, now)).length;
              const slots = f.centres.reduce(
                (n, c) => n + (open(c, now) ? free(c) : 0),
                0,
              );
              return (
                <div key={f.version}>
                  <strong>r{f.version}</strong>
                  <meter
                    aria-label="Free volunteers"
                    max={f.volunteers.length || 1}
                    value={crew}
                  />
                  {crew} {t("crew", "ટુકડી", "दल")} · {slots}{" "}
                  {t("slots", "જગ્યા", "स्थान")}
                </div>
              );
            })}
          </div>
        ) : (
          <p>
            {t("No recorded changes available", "ફેરફાર નથી", "बदलाव उपलब्ध नहीं")}
          </p>
        )}
        <table>
          <thead>
            <tr>
              {["Area", "Cases", "Done", "Wait", "Mean"].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {counts.map((row) => (
              <tr key={row[0]}>
                {row.map((x, i) => (
                  <td key={i}>{x}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <button
          onClick={() =>
            csv([
              ["Area", "Cases", "Completed", "Waiting", "Mean response"],
              ...counts,
            ])
          }
        >
          {t("Export CSV", "CSV નિકાસ", "CSV डाउनलोड")}
        </button>
      </details>
    </section>
  );
}
