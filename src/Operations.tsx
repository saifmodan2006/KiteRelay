import { useState, useEffect } from "react";
import { MapPin, Hospital, UserRound, ArrowRight } from "lucide-react";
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
function MapView({
  s,
  list,
  current,
  pick,
  select,
}: {
  s: Board;
  list: Report[];
  current: Report;
  pick?: Partial<Choice>;
  select: (i: string) => void;
}) {
  const points = [...s.volunteers, ...s.centres, ...list];
  const positions: Record<string, number[]> = {
    V1: [28, 28],
    V2: [83, 86],
    River: [19, 48],
    Garden: [80, 26],
    "Garden East": [52, 43],
    "Old City": [56, 72],
    "River West": [22, 73],
    "North Gate": [48, 10],
    "Lake Road": [84, 53],
  };
  const coord = (p: Resource | Report) =>
    positions["bird" in p ? p.zone : p.id];
  const route = [
    points.find((p) => p.id === pick?.v),
    current,
    points.find((p) => p.id === pick?.c),
  ].filter(Boolean) as (Report | Resource)[];
  return (
    <div>
      <div className="map">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <pattern
              id="streets"
              width="12"
              height="9"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(24)"
            >
              <rect width="11" height="8" rx="1" fill="#e8dfd0" />
            </pattern>
          </defs>
          <rect width="100" height="100" fill="url(#streets)" />
          <path
            d="M0 58L45 47 60 15 100 8M0 4L55 88 100 77"
            stroke="white"
            strokeWidth="2"
            fill="none"
          />
          <path
            d="M29 -5C20 35 56 48 37 105"
            fill="none"
            stroke="#acc6d7"
            strokeWidth="7"
          />
          <path
            d="M14 64L73 41 94 48"
            stroke="white"
            strokeWidth="2"
            fill="none"
          />
          <polyline
            points={route.map(coord).join(" ")}
            stroke="#252942"
            strokeDasharray="2 1"
            strokeWidth=".9"
            fill="none"
          />
        </svg>
        {points.map((p) => {
          const [x, y] = coord(p);
          const n = points.filter((q) => q.xy.join() == p.xy.join()),
            j = n.indexOf(p),
            incident = "bird" in p;
          if (incident && p !== (n.includes(current) ? current : n[0]))
            return null;
          return (
            <button
              key={p.id}
              disabled={!incident}
              onClick={() =>
                select(n.includes(current) ? n[(j + 1) % n.length].id : p.id)
              }
              title={p.id}
              className={
                "marker " +
                (incident ? "incident " : "") +
                (route.includes(p) ? "chosen " : "") +
                (!incident && (!p.open || p.task || s.now - p.updated >= 3600)
                  ? "muted"
                  : "")
              }
              style={{
                left: x + "%",
                top: y + "%",
                zIndex: p === current ? 4 : undefined,
              }}
            >
              {incident ? <MapPin /> : p.zone ? <UserRound /> : <Hospital />}
              {incident
                ? p.id.slice(-3) + (n.length > 1 ? " ×" + n.length : "")
                : p.id + (p.zone ? "" : " · " + free(p))}
            </button>
          );
        })}
      </div>
      <p>
        Ahmedabad · Synthetic zones and straight lines. Centre numbers show free
        slots. Select a grouped pin again to cycle reports.
      </p>
    </div>
  );
}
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
    api<NonNullable<typeof outcome>>("preview", {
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
  }, [s.version, id, pick.v, pick.c]);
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
  const [search, find] = useState("");
  const [filter, setFilter] = useState("Active"),
    [id, select] = useState(""),
    [override, setChoice] = useState(""),
    [code, setCode] = useState("");
  const list = s.cases
    .filter((b) =>
      [b.id, b.zone, b.bird, b.status]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
    .filter((b) =>
      filter === "Closed"
        ? closed.includes(b.status)
        : filter === "Review"
          ? b.status === "Under review"
          : !closed.includes(b.status),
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
      <small>Coordinator workspace</small>
      <Freshness s={s} act={act} />
      <div className="toolrow">
        <h1>Operations</h1>
        <input
          type="search"
          aria-label="Find a case"
          placeholder="Reference, area or bird"
          value={search}
          onChange={(e) => {
            find(e.target.value);
            choose("");
          }}
        />
      </div>
      <div className="tabs">
        {["Active", "Review", "Closed"].map((x) => (
          <button
            key={x}
            aria-pressed={x === filter}
            onClick={() => {
              find("");
              setFilter(x);
              choose("");
            }}
          >
            {x}
          </button>
        ))}
      </div>
      {!b ? (
        search ? (
          <div className="empty">
            No matching cases.{" "}
            <button onClick={() => find("")}>Clear search</button>
          </div>
        ) : (
          <p>No cases in this queue.</p>
        )
      ) : (
        <div className="ops">
          <aside>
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
                <span>{x.id}</span>
                {x.status}
              </button>
            ))}
          </aside>
          <MapView
            s={s}
            list={list}
            current={b}
            pick={pick || b}
            select={choose}
          />
          <section className="decision">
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
                  Keep separate
                </button>
              </>
            )}
            {r && (
              <>
                <b>
                  {r.pick
                    ? "Recommended · " + key(r.pick)
                    : "Waiting for resources"}
                </b>
                <p>{r.why}</p>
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
                            {key(o)} · {o.cost / 100} km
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
                          Confirm assignment <ArrowRight />
                        </button>
                      </>
                    )}
                  </>
                )}
              </>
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
                      Accept
                    </button>
                    <button onClick={() => run("reject")}>Reject</button>
                  </>
                )}
                {b.status === "Accepted" && (
                  <button className="primary" onClick={() => run("transit")}>
                    Start transit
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
                      Verify handover
                    </button>
                  </>
                )}
                <h3>Coordinator</h3>
                <button onClick={() => run("requeue")}>Requeue</button>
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
        </div>
      )}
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
