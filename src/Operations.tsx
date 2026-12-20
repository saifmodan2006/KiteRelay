import { Overview, RescueMap, defaults, match } from "./geo/Desk";
import { area, km, minutes } from "./geo/core";
import { query } from "./geo/live";
import { useWords } from "./geo/locale";
import { useState, useEffect } from "react";
import { ArrowRight } from "lucide-react";
import { Bird } from "./Lab";
import {
  api,
  type Board,
  type Report,
  type Resource,
  type Choice,
  type Act,
  free,
  birds,
  stamp,
} from "./model";
export function History({ s, id }: { s: Board; id?: string }) {
  const events = s.events.filter((e) => !id || e.id === id);
  return (
    <ol className="history">
      {!events.length && <li>No changes recorded yet.</li>}
      {events.reverse().map((e, i) => (
        <li key={i}>
          <time>{stamp(e.at)}</time> <b>{e.id}</b> · {e.action} {e.detail}
        </li>
      ))}
    </ol>
  );
}
export function Activity({ s }: { s: Board }) {
  const [query, set] = useState("");
  const events = s.events.filter((e) =>
    [e.id, e.action, e.detail]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <small>Committed events</small>
      <h1>Activity</h1>
      <div className="toolrow">
        <p>Follow every saved change, newest first.</p>
        <input
          aria-label="Search activity"
          placeholder="Reference, action or resource"
          type="search"
          value={query}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      {events.length ? (
        <History s={{ ...s, events }} />
      ) : (
        <section className="empty">
          <h2>{query ? "No matching changes" : "The activity log is empty"}</h2>
          <p>
            {query
              ? "Try a case number or a different action."
              : "Submit a report or confirm an assignment to record the first event."}
          </p>
          {query ? (
            <button onClick={() => set("")}>Clear search</button>
          ) : (
            <a href="#Operations">Open operations →</a>
          )}
        </section>
      )}
    </>
  );
}
const closed = ["Duplicate", "Completed", "Cancelled"];
function Freshness({ s, act }: { s: Board; act: Act }) {
  const stale = [...s.volunteers, ...s.centres].filter(
    (x) => x.open && s.now - x.updated >= 3600,
  );
  if (!stale.length) return null;
  return (
    <section className="impact">
      <b>Availability needs confirmation</b>
      <p>
        {stale.map((x) => x.name).join(", ")} · Last confirmed over an hour ago.
        Confirm the displayed demo status to include these resources in planning
        again. Existing reservations stay in place.
      </p>
      <button onClick={() => act("reconfirm", {})}>
        Reconfirm demo availability
      </button>
    </section>
  );
}
function Impact({ s, id, pick }: { s: Board; id: string; pick: Choice }) {
  const [outcome, show] = useState<{ remaining: number; waiting: string[] }>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    api<NonNullable<typeof outcome>>("preview" + query(s), {
      id,
      version: s.version,
      v: pick.v,
      c: pick.c,
    })
      .then((result) => live && show(result))
      .catch(() => live && fail(true));
    return () => {
      live = false;
    };
  }, [s.version, s.mode, s.speed, s.priorityMode, id, pick.v, pick.c]);
  const atRisk = s.plan
    .filter((x) => x.pick && outcome?.waiting.includes(x.id))
    .map((x) => x.id);
  return (
    <div className="impact" role="status">
      {failed ? (
        "Preview unavailable. Check the board before confirming."
      ) : outcome ? (
        <>
          <b>
            {outcome.remaining + 1} of {s.plan.length} assignable with this
            route
          </b>
          {atRisk.length > 0 && <p>Would leave {atRisk.join(", ")} waiting.</p>}
          {outcome.waiting.length === 0 && (
            <p>Every eligible case still has a route.</p>
          )}
        </>
      ) : (
        "Checking remaining cases…"
      )}
    </div>
  );
}
export function Operations({ s, act }: { s: Board; act: Act }) {
  const t = useWords();
  const [f, setF] = useState(defaults);
  const [search, find] = useState("");
  const [filter, setFilter] = useState("Active"),
    [id, select] = useState(""),
    [override, setChoice] = useState(""),
    [code, setCode] = useState("");
  const [term, debounce] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => debounce(search.trim().toLowerCase()), 125);
    return () => clearTimeout(timer);
  }, [search]);
  const list = s.cases
    .filter((x) => match(s, x, f))
    .filter((b) =>
      [b.id, b.zone, b.bird, b.status, area(b.geo)]
        .join(" ")
        .toLowerCase()
        .includes(term),
    )
    .filter((b) =>
      filter === "All"
        ? true
        : filter === "Closed"
          ? closed.includes(b.status)
          : filter === "Review"
            ? b.status === "Under review"
            : !closed.includes(b.status),
    );
  const nearest = (b: Report) =>
    Math.min(...s.volunteers.map((v) => km(b.geo, v.geo)));
  list.sort((a, b) =>
    f.sort === "Newest"
      ? b.created - a.created
      : f.sort === "Nearest"
        ? nearest(a) - nearest(b)
        : a.created - b.created,
  );
  const b = list.find((x) => x.id === id) || list[0],
    r = s.plan.find((x) => x.id === b?.id);
  const key = (o: Choice) => o.v + " / " + o.c;
  const pick = r?.options.find((x) => key(x) === override) ?? r?.pick;
  const run = (a: string, extra = {}) =>
    act(a, { id: b.id, ...extra }).then((ok) => {
      if (ok) {
        setChoice("");
        setCode("");
      }
    });
  function choose(i: string) {
    select(i);
    setChoice("");
    setCode("");
  }
  return (
    <>
      <Overview
        s={s}
        filter={f}
        set={(n) => {
          setF(n);
          choose("");
        }}
        change={(g) => {
          setFilter(g);
          find("");
        }}
      />
      <Freshness s={s} act={act} />
      <div className="quick caseTools">
        <div className="toolrow">
          <input
            type="search"
            aria-label="Find a case"
            placeholder={t(
              "Reference, area or bird",
              "સંદર્ભ, વિસ્તાર અથવા પક્ષી",
              "संदर्भ, इलाका या पक्षी",
            )}
            value={search}
            onChange={(e) => {
              find(e.target.value);
              choose("");
            }}
          />
        </div>
        <div className="tabs">
          {["Active", "Review", "Closed", "All"].map((x) => (
            <button
              key={x}
              aria-pressed={x === filter}
              onClick={() => {
                find("");
                setF(defaults);
                setFilter(x);
                choose("");
              }}
            >
              {x}
            </button>
          ))}
        </div>
      </div>
      <div className="ops">
        <aside id="case-queue" className="queue">
          {!b &&
            (search ? (
              <button onClick={() => find("")}>Clear search</button>
            ) : (
              <p>No cases in this queue.</p>
            ))}
          {list.map((x) => (
            <button
              className="case"
              aria-pressed={x === b}
              key={x.id}
              onClick={() => choose(x.id)}
            >
              <b>
                {x.bird} · {x.zone}
              </b>
              <span>
                {x.id} · {area(x.geo)}
              </span>
              <span>
                {x.priority || "Normal"} ·{" "}
                {Math.max(0, Math.floor((s.now - x.created) / 60))} min
              </span>
              {x.status}
            </button>
          ))}
        </aside>
        <RescueMap
          s={s}
          list={list}
          current={b}
          pick={pick || b}
          select={choose}
        />
        {b ? (
          <section id="selected-case" className="decision">
            <strong>
              {b.priority || "Normal"} · {area(b.geo)}
            </strong>
            <small>{b.status}</small>
            <h2>
              {b.bird} · {b.zone}
            </h2>
            <span>
              {b.id} · {stamp(b.created)}
            </span>
            {b.image && <Bird raptor={b.bird === "Raptor"} />}
            <p>{b.description}</p>
            {b.status === "Under review" && (
              <>
                {b.related.map((x) => {
                  const t = s.cases.find((q) => q.id === x.id);
                  return (
                    <div key={x.id}>
                      <b>
                        {x.score}/100 match · {x.id}
                      </b>
                      <p>
                        {t?.bird} · {t?.zone} · {t?.description} ({t?.status})
                      </p>
                      <span>
                        {Object.entries(x.parts)
                          .map(([k, v]) => k + " +" + v)
                          .join(" · ")}
                      </span>
                      <button onClick={() => run("merge", { target: x.id })}>
                        Merge with {x.id}
                      </button>
                    </div>
                  );
                })}
                <button className="primary" onClick={() => run("separate")}>
                  {t("Keep separate", "અલગ રાખો", "अलग रखें")}
                </button>
              </>
            )}
            {r && (
              <>
                <b>
                  {r.pick
                    ? t("Recommended", "ભલામણ", "सुझाव") + " · " + key(r.pick)
                    : t(
                        "Waiting for resources",
                        "સંસાધનની રાહ",
                        "संसाधन की प्रतीक्षा",
                      )}
                </b>
                <p>{r.why}</p>
                {r.pick && r.options[0].cost < r.pick.cost && (
                  <p>
                    {t(
                      "Extra travel over the closest pair",
                      "નજીકની જોડીથી વધારાની મુસાફરી",
                      "निकटतम जोड़ी से अतिरिक्त यात्रा",
                    )}{" "}
                    ·{" "}
                    {s.mode === "geographic" || s.mode === "synthetic"
                      ? ((r.pick.cost - r.options[0].cost) / 100).toFixed(2) +
                        " km"
                      : minutes(r.pick.cost - r.options[0].cost) + " min"}
                  </p>
                )}
                {Object.entries(r.blocked).map(([k, v]) => (
                  <span key={k}>
                    {k} · {v}
                  </span>
                ))}
                {r.options.length > 0 && (
                  <>
                    <label>
                      Compare routes
                      <select
                        value={pick ? key(pick) : ""}
                        onChange={(e) => setChoice(e.target.value)}
                      >
                        <option disabled value="">
                          Choose override
                        </option>
                        {r.options.map((o) => (
                          <option value={key(o)} key={key(o)}>
                            {key(o)} ·{" "}
                            {s.mode === "time" || s.mode === "road"
                              ? minutes(o.cost) + " min"
                              : o.cost / 100 + " km"}{" "}
                            · {free(s.centres.find((c) => c.id === o.c)!)} free
                          </option>
                        ))}
                      </select>
                    </label>
                    {pick && (
                      <>
                        {pick === r.pick ? (
                          <div className="impact">
                            This plan covers{" "}
                            <b>
                              {s.plan.filter((x) => x.pick).length} of{" "}
                              {s.plan.length}
                            </b>{" "}
                            eligible cases.
                          </div>
                        ) : (
                          <Impact
                            key={s.version + b.id + key(pick)}
                            s={s}
                            id={b.id}
                            pick={pick}
                          />
                        )}
                        <button
                          className="primary"
                          onClick={() =>
                            run("assign", { v: pick.v, c: pick.c })
                          }
                        >
                          {t(
                            "Confirm assignment",
                            "સોંપણીની પુષ્ટિ",
                            "आवंटन की पुष्टि",
                          )}{" "}
                          <ArrowRight />
                        </button>
                      </>
                    )}
                  </>
                )}
              </>
            )}
            {r?.pick && r.options.length > 1 && (
              <button
                onClick={() =>
                  setChoice(key(r.options.find((x) => key(x) !== key(pick!))!))
                }
              >
                {t("Try another route", "બીજો માર્ગ", "दूसरा मार्ग")}
              </button>
            )}
            {b.v && (
              <>
                <b>
                  {b.v} → {b.c} · 1 held
                </b>
                <h3>Volunteer</h3>
                {b.status === "Assigned" && (
                  <>
                    <button className="primary" onClick={() => run("accept")}>
                      {t("Accept", "સ્વીકારો", "स्वीकारें")}
                    </button>
                    <button onClick={() => run("reject")}>
                      {t("Reject", "નકારો", "अस्वीकार")}
                    </button>
                  </>
                )}
                {b.status === "Accepted" && (
                  <button className="primary" onClick={() => run("transit")}>
                    {t("Start transit", "પરિવહન શરૂ કરો", "यात्रा शुरू करें")}
                  </button>
                )}
                {b.status === "In transit" && (
                  <>
                    <p>
                      Demo code <b>{b.code}</b>
                    </p>
                    <h3>Centre operator</h3>
                    <label>
                      Handover code
                      <input
                        value={code}
                        inputMode="numeric"
                        onChange={(e) => setCode(e.target.value)}
                      />
                    </label>
                    <button
                      className="primary"
                      onClick={() => run("handover", { code })}
                    >
                      {t("Verify handover", "સોંપણી ચકાસો", "हस्तांतरण जाँचें")}
                    </button>
                  </>
                )}
                <h3>Coordinator</h3>
                <button onClick={() => run("requeue")}>
                  {t("Requeue", "ફરી કતારમાં", "फिर कतार में")}
                </button>
                <button onClick={() => run("unassign")}>Unassign</button>
              </>
            )}
            {!closed.includes(b.status) && (
              <button
                onClick={() => {
                  if (confirm("Cancel " + b.id + "?")) run("cancel");
                }}
              >
                Cancel case
              </button>
            )}
            <History s={s} id={b.id} />
          </section>
        ) : (
          <p>
            {t(
              "Select a case to inspect a route.",
              "માર્ગ માટે કેસ પસંદ કરો.",
              "मार्ग के लिए केस चुनें।",
            )}
          </p>
        )}
      </div>
      <div className="phoneNav">
        {[
          t("Queue", "કતાર", "कतार"),
          t("Map", "નકશો", "नक्शा"),
          t("Case", "કેસ", "मामला"),
        ].map((label, i) => (
          <button
            key={label}
            disabled={i === 2 && !b}
            onClick={() =>
              document
                .querySelector([".queue", ".geoPanel", ".decision"][i])
                ?.scrollIntoView({ block: "start" })
            }
          >
            {label}
          </button>
        ))}
      </div>
      <details className="feed">
        <summary>
          {t("Other activity", "પ્રવૃત્તિ", "गतिविधि")} · {s.events.length}
        </summary>
        <History s={{ ...s, events: s.events.filter((e) => e.id !== b?.id) }} />
      </details>
      <h2>Field availability</h2>
      <div className="strip">
        {[...s.volunteers, ...s.centres].map((x) => (
          <div key={x.id}>
            <b>{x.name}</b>
            <span>
              {!x.open
                ? "Offline"
                : s.now - x.updated >= 3600
                  ? "Stale"
                  : x.zone
                    ? x.task || "Available"
                    : (free(x) === 0 ? x.id + " · full · " : "") +
                      free(x) +
                      " free · " +
                      x.reserved +
                      " held"}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
function Edit({ x, act, now }: { x: Resource; act: Act; now: number }) {
  const [a, set] = useState(x);
  return (
    <section className="edit">
      <small>
        {x.id} · {x.zone || "Centre"}
      </small>
      <h2>{x.name}</h2>
      <b className="condition">
        {!x.open
          ? "Offline"
          : x.task
            ? "On assignment"
            : now - x.updated >= 3600
              ? "Needs confirmation"
              : x.zone
                ? "Available"
                : free(x) === 0
                  ? "At capacity"
                  : "Accepting birds"}
      </b>
      <span>
        {now - x.updated >= 3600 ? "Stale · " : ""}
        {stamp(x.updated)}
      </span>
      <p>
        {x.zone
          ? x.task || "No assignment"
          : x.occupied +
            " occupied · " +
            x.reserved +
            " held · " +
            free(x) +
            " free"}
      </p>
      {!x.zone && (
        <meter
          aria-label={x.name + " slots in use"}
          value={x.reserved + x.occupied}
          max={x.max || 1}
        />
      )}
      <label>
        <input
          type="checkbox"
          checked={a.open}
          onChange={() => set({ ...a, open: !a.open })}
        />
        Available
      </label>
      {birds.map((b) => (
        <label key={b}>
          <input
            type="checkbox"
            checked={a.supports.includes(b)}
            onChange={(e) =>
              set({
                ...a,
                supports: e.target.checked
                  ? [...a.supports, b]
                  : a.supports.filter((q) => q !== b),
              })
            }
          />
          {b}
        </label>
      ))}
      {!x.zone && (
        <label>
          Maximum slots
          <input
            type="number"
            min="0"
            max="20"
            value={a.max}
            onChange={(e) => set({ ...a, max: Number(e.target.value) })}
          />
        </label>
      )}
      <button
        className="primary"
        onClick={() =>
          act("resource", {
            id: x.id,
            available: a.open,
            supports: a.supports,
            capacity: a.max,
          })
        }
      >
        Confirm status
      </button>
      {x.occupied > 0 && (
        <button onClick={() => act("discharge", { id: x.id })}>
          Discharge one
        </button>
      )}
    </section>
  );
}
export function Resources({ s, act }: { s: Board; act: Act }) {
  const [group, filter] = useState("All");
  return (
    <>
      <small>Volunteer and centre desk</small>
      <h1>Resources</h1>
      <Freshness s={s} act={act} />
      <p>
        Confirm availability every hour to keep a resource eligible. Requeue
        active cases before closing.
      </p>
      <div className="tabs">
        {["All", "Volunteers", "Centres"].map((g) => (
          <button key={g} aria-pressed={g === group} onClick={() => filter(g)}>
            {g}
          </button>
        ))}
      </div>
      <div className="edits">
        {[...s.volunteers, ...s.centres]
          .filter(
            (x) =>
              group === "All" || (group === "Volunteers" ? x.zone : !x.zone),
          )
          .map((x) => (
            <Edit key={JSON.stringify(x)} x={x} act={act} now={s.now} />
          ))}
      </div>
    </>
  );
}
