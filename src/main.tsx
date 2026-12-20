import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Menu, Plus, ArrowLeft, RefreshCw } from "lucide-react";
import { Lab } from "./Lab";
import { Citizen, useOutbox } from "./Citizen";
import { History, Operations, Resources } from "./Operations";
import { api, type Board } from "./model";
import data from "./results.json";
import "@fontsource-variable/inter/index.css";
import "@fontsource/noto-sans-gujarati/gujarati-400.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "./style.css";
function Evidence() {
  const [health, H] = useState<{
    storage: string;
    revision: number;
    table: string;
    reports: number;
    holds: number;
    occupied: number;
  }>();
  const [failed, fail] = useState(false);
  function read() {
    fail(false);
    api<NonNullable<typeof health>>("health")
      .then(H)
      .catch(() => fail(true));
  }
  useEffect(() => {
    read();
  }, []);
  return (
    <>
      <small>Benchmark · Seed 2026</small>
      <h1>Where capacity matters</h1>
      <section className="evidence">
        <small>Storage inspection · Boto3 GetItem</small>
        {failed ? (
          <p>Read failed</p>
        ) : health ? (
          <>
            <h2>
              {health.storage} · revision {health.revision}
            </h2>
            <p>
              Table {health.table} · {health.reports} reports · {health.holds}{" "}
              reserved · {health.occupied} occupied
            </p>
          </>
        ) : (
          <p>Reading…</p>
        )}
        <button onClick={read}>Refresh storage</button>
      </section>
      <p>
        1,200 simulations · 400 per workload · Same birds, order, distances,
        eligibility and slots in each pair.
      </p>
      {data
        .filter((r) => r.name === "KiteRelay")
        .map((r) => (
          <section className="evidence" key={r.group}>
            <h2>{r.group}</h2>
            {data
              .filter((x) => x.group === r.group)
              .map((x) => (
                <div key={x.name}>
                  <b>
                    {x.name} · {x.rate}%
                  </b>
                  <meter aria-label={x.name} max={100} value={x.rate} />
                  <p>
                    {x.assigned} assigned · {x.waiting} waiting · {x.mean} km
                    mean route · {x.ms} ms per plan · {x.over} capacity breaches
                    · {x.double} conflicts
                  </p>
                </div>
              ))}
            <b>
              KiteRelay assigned more in {r.win}, tied in {r.tie} and assigned
              fewer in {r.loss}. Mean routes were longer in {r.longer}.
            </b>
          </section>
        ))}
      <p>
        Each batch has 3, 6 or 10 reports with six volunteers and three centres.
        Distance is synthetic. Timing includes explanations and depends on
        hardware. Results do not estimate real outcomes.
      </p>
      <a
        download="results.json"
        href={
          "data:application/json," + encodeURIComponent(JSON.stringify(data))
        }
      >
        View measured data
      </a>
    </>
  );
}
const pages = [
  "Dispatch lab",
  "Operations",
  "Resources",
  "Activity",
  "Evidence",
  "Track",
  "Report a bird",
];
const route = () =>
  pages.find((p) => p === decodeURI(location.hash.slice(1))) || pages[0];
function App() {
  const [page, P] = useState(route),
    [menu, M] = useState(false),
    [s, S] = useState<Board>(),
    [offline, O] = useState(false),
    [msg, F] = useState("");
  const [saving, setSaving] = useState(false);
  const go = (p: string) => {
    location.hash = p;
    M(false);
    F("");
  };
  async function refresh() {
    try {
      const next = await api<Board>("state");
      S((old) => (old && old.version > next.version ? old : next));
      O(false);
    } catch {
      O(true);
    }
  }
  const out = useOutbox(refresh);
  useEffect(() => {
    const hash = () => {
      P(route());
      M(false);
      F("");
      scrollTo(0, 0);
    };
    window.addEventListener("hashchange", hash);
    refresh();
    const timer = setInterval(refresh, 6000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("hashchange", hash);
    };
  }, []);
  async function act(action: string, fields: Record<string, unknown>) {
    try {
      setSaving(true);
      await api("command", {
        action,
        version: s?.version,
        key: crypto.randomUUID(),
        ...fields,
      });
      await refresh();
      F("Saved · " + action);
      return true;
    } catch (e) {
      F(String(e));
      await refresh();
      return false;
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <header className="top">
        <div>
          <button className="brand" onClick={() => go(pages[0])}>
            <img width="38" height="38" src="/kite.svg" alt="" />
            KiteRelay
          </button>
          <button
            className="menu"
            aria-expanded={menu}
            onClick={() => M(!menu)}
          >
            <Menu /> Menu
          </button>
          <nav className={menu ? "open" : ""}>
            {pages.map((p) => (
              <button
                key={p}
                aria-current={page === p ? "page" : undefined}
                onClick={() => go(p)}
              >
                {p === pages[6] && <Plus />}
                {p}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main inert={saving} aria-busy={saving}>
        {page !== pages[0] && (
          <button className="back" onClick={() => go(pages[0])}>
            <ArrowLeft /> Dispatch lab
          </button>
        )}
        {(offline || out.pending.length > 0 || out.error) && (
          <button
            className="warning"
            onClick={() => {
              refresh();
              out.flush();
            }}
          >
            <RefreshCw />
            {offline ? "Server unavailable · " : ""}
            {out.pending.length} pending · {out.error || "Retry"}
          </button>
        )}
        {msg && (
          <button role="status" className="toast" onClick={() => F("")}>
            {msg} ×
          </button>
        )}
        {page === pages[0] ? (
          <Lab go={go} />
        ) : page === pages[4] ? (
          <Evidence />
        ) : page === pages[5] || page === pages[6] ? (
          <Citizen track={page === pages[5]} s={s} out={out} go={go} />
        ) : !s ? (
          <p>Connecting to the board…</p>
        ) : page === pages[1] ? (
          <Operations s={s} act={act} />
        ) : page === pages[2] ? (
          <Resources s={s} act={act} />
        ) : (
          <>
            <h1>Activity</h1>
            <History s={s} />
          </>
        )}
      </main>
      <footer className="foot">
        KiteRelay · Ahmedabad, Gujarat · Synthetic demonstration only · No live
        rescues
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("/sw.js")
    .catch((error) => console.warn("Offline shell unavailable", error));
}
