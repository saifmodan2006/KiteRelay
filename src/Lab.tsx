import { useText } from "./translate";
import { useEffect, useState } from "react";
import {
  Check,
  RotateCcw,
  Minus,
  Plus,
  ArrowRight,
  Clock3,
  Hospital,
  Route,
  Info,
} from "lucide-react";
import { api, birds, type Row } from "./model";
export function Bird({ raptor = false }: { raptor?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 56" width="54" height="50">
      {raptor ? (
        <>
          <path
            d="M4 51Q15 35 17 19Q21 3 43 8L53 19 44 32 42 51Z"
            fill="#774e34"
          />
          <path fill="#e0a45f" d="M13 36 20 15 32 8 25 23 32 20 23 38 25 30Z" />
          <path
            d="M26 48 38 19 53 20 44 29 48 39 43 36 45 47 39 41 37 51Z"
            fill="#f5dfbd"
          />
          <path fill="#e39a22" d="M46 19Q64 19 58 34L54 27 44 26Z" />
          <path fill="#443124" d="M31 13 53 18 37 25Z" />
          <circle cx="42" cy="19" r="3" fill="#ffc051" />
          <circle cx="43" cy="19" r="1.7" />
        </>
      ) : (
        <>
          <path stroke="#986335" strokeWidth="2" d="m30 41-1 9h6m3-9 1 9h5" />
          <path fill="#805337" d="M1 42 22 28 32 42 4 47 9 42Z" />
          <path fill="#e9b874" d="M13 35Q28 18 36 15L54 20Q51 48 31 45Z" />
          <path fill="#9e5c33" d="M27 25Q33 1 50 11L55 19 42 23Z" />
          <path fill="#fff1d4" d="M32 19 52 14 53 25 40 30Z" />
          <path fill="#382d24" d="M34 21 54 16 52 23 46 22 41 25Z" />
          <circle cx="47" cy="18.5" r="1.6" fill="white" />
          <path d="M54 17 63 21 53 23Z" fill="#694025" />
          <path fill="#73452e" d="M9 39Q25 17 40 27 33 41 9 39Z" />
          <path fill="#c98b54" d="M15 36 35 27 29 33Z" />
        </>
      )}
    </svg>
  );
}
const initial = { river: 1, garden: 1, enabled: [true, true, true, true] };
type Setup = typeof initial;
function Strategy({
  title,
  rows,
  s,
  relay,
}: {
  title: string;
  rows: Row[];
  s: Setup;
  relay: boolean;
}) {
  const tx = useText();
  const n = rows.filter((x) => x.pick).length;
  return (
    <section className={"strategy " + (relay ? "relay" : "")}>
      <header>
        <div>
          <small>
            {tx("Strategy ")}
            {tx(relay ? "B" : "A")}
          </small>
          <h2>{tx(title)}</h2>
        </div>
        <strong>
          {tx(n)}
          <span>{tx(" / 2 assigned")}</span>
        </strong>
      </header>
      <div className="network">
        <svg
          className="paths"
          viewBox="0 0 100 200"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {rows.map(({ pick }, j) => {
            const y = 50 + j * 100,
              end = pick?.c === "River" ? 50 : 150;
            return pick ? (
              <g key={j}>
                <path
                  d={`M0 ${y} C45 ${y} 55 ${end} 97 ${end}`}
                  stroke="currentColor"
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
                <path
                  d={`M91 ${end - 5}l7 5-7 5`}
                  stroke="currentColor"
                  fill="none"
                  strokeWidth="2"
                />
              </g>
            ) : (
              <path
                key={j}
                d={`M0 ${y}h42`}
                stroke="#ad641a"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
            );
          })}
        </svg>
        {rows.map(({ pick }, j) => {
          const c = j ? "Garden" : "River",
            count = rows.filter((r) => r.pick?.c === c).length,
            cap = j ? s.garden : s.river;
          return (
            <div className="lane" key={c}>
              <div>
                <Bird raptor={!!j} />
                <div>
                  <b>{tx(birds[j])}</b>
                  {pick ? (
                    <span>
                      {tx(pick.v === "V1" ? "Asha" : "Dev")} · {pick.c}
                    </span>
                  ) : (
                    <span className="amber">
                      <Clock3 size={13} />
                      {tx(" Waiting ")}
                    </span>
                  )}
                </div>
              </div>
              <div className={count ? "used" : ""}>
                <Hospital size={25} />
                <div>
                  <b>{c}</b>
                  <span>
                    {tx(
                      s.enabled[j + 2]
                        ? count + " / " + cap + " held"
                        : "Closed",
                    )}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <footer>
        {n === 2 ? <Check /> : <Route />}
        {tx(
          n === 2
            ? "Both birds have a route."
            : !n
              ? "No eligible pairs available."
              : birds[rows.findIndex((r) => !r.pick)] + " still waiting.",
        )}
      </footer>
      <details>
        <summary>{tx("Inspect reasoning")}</summary>
        {rows.map((r, j) => (
          <p key={j}>
            <b>{tx(birds[j])} · </b>
            {tx(r.why)} {tx(r.pick && r.pick.cost / 100 + " km.")}{" "}
            {tx(
              r.pick &&
                Object.entries(r.blocked)
                  .map(([k, v]) => k + " " + v)
                  .join(", "),
            )}
          </p>
        ))}
      </details>
    </section>
  );
}
export function Lab({ go }: { go: (p: string) => void }) {
  const tx = useText();
  const [s, set] = useState(initial),
    [res, show] = useState<{ nearest: Row[]; relay: Row[] }>(),
    [err, error] = useState(false),
    [retry, reload] = useState(0);
  useEffect(() => {
    let live = true;
    show(undefined);
    error(false);
    api<typeof res>("lab", s)
      .catch((err) => {
        if (s.river !== 1 || s.garden !== 1 || !s.enabled.every(Boolean))
          throw err;
        return fetch("/scenarios.json")
          .then((r) => r.json())
          .then((data) => data.synthetic);
      })
      .then((r) => live && show(r))
      .catch(() => live && error(true));
    return () => {
      live = false;
    };
  }, [s, retry]);
  const delta = res
    ? res.relay.filter((r) => r.pick).length -
      res.nearest.filter((r) => r.pick).length
    : 0;
  function toggle(i: number) {
    set({ ...s, enabled: s.enabled.map((v, j) => (j === i ? !v : v)) });
  }
  return (
    <>
      <div className="heading">
        <div>
          <small>{tx("Dispatch lab / Simulation")}</small>
          <h1>{tx("Two birds. One critical decision.")}</h1>
          <div className="quick">
            <button onClick={() => go("Geographical lab")}>
              {tx("Compare on map ")}
            </button>
            <button onClick={() => go("Simulation")}>
              {tx("Run Rescue Simulation ")}
            </button>
            <button onClick={() => go("Replay")}>{tx("Replay")}</button>
          </div>
          <p>
            {tx(
              "Garden is closer to the small bird. It’s also the only centre that accepts raptors. ",
            )}
          </p>
        </div>
        <button className="primary" onClick={() => go("Operations")}>
          {tx("Open operations ")}
          <ArrowRight />
        </button>
      </div>
      {res ? (
        <>
          <div className="pair">
            <Strategy
              title={tx("Nearest feasible")}
              rows={res.nearest}
              relay={false}
              s={s}
            />
            <Strategy title="KiteRelay" rows={res.relay} relay s={s} />
          </div>
          <div className="insight" role="status">
            <Info />
            <div>
              <b>
                {tx(
                  delta
                    ? "One more bird gets care."
                    : "Both strategies assign the same number.",
                )}
              </b>{" "}
              {tx(
                delta
                  ? "Sending the small bird to River keeps Garden’s specialist slot free for the raptor."
                  : "Compare the routes and projected slots above.",
              )}
            </div>
          </div>
        </>
      ) : err ? (
        <button onClick={() => reload(retry + 1)}>
          {tx("Connection failed · Retry ")}
        </button>
      ) : (
        <p className="calculating" role="status">
          {tx("Calculating routes… ")}
        </p>
      )}
      <section className="tune">
        <header>
          <h2>{tx("Simulation controls")}</h2>
          <button
            onClick={() => {
              set({ ...initial });
              reload(retry + 1);
            }}
          >
            <RotateCcw />
            {tx(" Reset ")}
          </button>
        </header>
        <div className="settings">
          {(["river", "garden"] as const).map((k, j) => (
            <div key={k}>
              <label>
                <input
                  type="checkbox"
                  checked={s.enabled[j + 2]}
                  onChange={() => toggle(j + 2)}
                />
                {tx(j ? "Garden" : "River")}
                {tx(" Care Centre ")}
              </label>
              <div className="line">
                <button
                  aria-label={tx("Reduce " + k)}
                  disabled={!s[k]}
                  onClick={() => set({ ...s, [k]: s[k] - 1 })}
                >
                  <Minus />
                </button>
                {s[k]} {tx(s[k] === 1 ? "slot" : "slots")}
                <button
                  aria-label={tx("Increase " + k)}
                  disabled={s[k] >= 5}
                  onClick={() => set({ ...s, [k]: s[k] + 1 })}
                >
                  <Plus />
                </button>
              </div>
              <span>
                {tx(j ? "Small birds and raptors" : "Small birds only")}
              </span>
            </div>
          ))}
          <div>
            <b>{tx("Available volunteers")}</b>
            {["Asha · Small birds", "Dev · Both categories"].map((x, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={s.enabled[i]}
                  onChange={() => toggle(i)}
                />
                {tx(x)}
              </label>
            ))}
          </div>
        </div>
        <p>
          {tx(
            "Changes recalculate automatically. Projected holds stay in this lab. ",
          )}
        </p>
      </section>
    </>
  );
}
