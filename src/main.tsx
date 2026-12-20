import { useEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Menu, Plus, ArrowLeft, RefreshCw } from "lucide-react";
import { Lab } from "./Lab";
import { Citizen, useOutbox } from "./Citizen";
import { Live, useLive } from "./geo/live";
import { Language } from "./geo/locale";
const Studio = lazy(() => import("./geo/Studio"));
const Operations = lazy(() =>
  import("./Operations").then((m) => ({ default: m.Operations })),
);
const Resources = lazy(() =>
  import("./Operations").then((m) => ({ default: m.Resources })),
);
const Activity = lazy(() =>
  import("./Operations").then((m) => ({ default: m.Activity })),
);
import { api } from "./model";
import data from "./results.json";
import "@fontsource-variable/inter/index.css";
import "@fontsource/noto-sans-gujarati/gujarati-400.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import { Home } from "./Home";

import "./style.css";
import "./festival.css";
import "./geo/geo.css";
function Evidence() {
  const [health, H] = useState<{
    storage: string;
    revision: number;
    table: string;
    reports: number;
    holds: number;
    occupied: number;
  }>();
  const [reading, busy] = useState(false);
  const [group, filter] = useState("All");
  const [failed, fail] = useState(false);
  function read() {
    busy(true);
    fail(false);
    api<NonNullable<typeof health>>("health")
      .then(H)
      .catch(() => fail(true))
      .finally(() => busy(false));
  }
  useEffect(() => {
    read();
  }, []);
  return (
    <>
      <small>Evidence · Seed 2026</small>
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
        <button disabled={reading} onClick={read}>
          <RefreshCw /> {reading ? "Reading storage…" : "Refresh storage"}
        </button>
      </section>
      <p>
        1,200 simulations · 400 per workload · Same birds, order, distances,
        eligibility and slots in each pair.
      </p>
      <div className="tabs">
        {["All", "Normal", "Scarce", "Overloaded"].map((g) => (
          <button key={g} aria-pressed={g === group} onClick={() => filter(g)}>
            {g}
          </button>
        ))}
      </div>
      {data
        .filter(
          (r) =>
            r.name === "KiteRelay" && (group === "All" || group === r.group),
        )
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
  "Home",
  "Geographical lab",
  "Simulation",
  "Replay",
];
const route = () =>
  pages.find((p) => encodeURI(p) === location.hash.slice(1)) || "Home";
function App() {
  const [page, P] = useState(route),
    [menu, M] = useState(false),
    [msg, F] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    document.title = page + " · KiteRelay";
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") M(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [page]);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => F(""), 5500);
    return () => clearTimeout(t);
  }, [msg]);
  const go = (p: string) => {
    location.hash = p;
    M(false);
    F("");
  };
  const { s, offline, refresh, options } = useLive(page, F);
  const [language, setLang] = useState(Number(localStorage.opsLang || 0));
  const [dark, setDark] = useState(localStorage.night === "1");
  const out = useOutbox(refresh);
  useEffect(() => {
    const hash = () => {
      P(route());
      M(false);
      F("");
      scrollTo(0, 0);
    };
    window.addEventListener("hashchange", hash);

    return () => {
      window.removeEventListener("hashchange", hash);
    };
  }, []);
  async function act(action: string, fields: Record<string, unknown>) {
    if (offline || !navigator.onLine) {
      F("Offline · refresh before dispatch");
      return false;
    }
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
    <Language.Provider value={language}>
      <Live.Provider value={{ ...options, dark, pending: out.pending.length }}>
        <div className={dark && page !== "Home" ? "consoleNight" : ""}>
          <header className="top">
            <div>
              <button
                aria-label="KiteRelay home"
                className="brand"
                onClick={() => go("Home")}
              >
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
                {["Home", ...pages.slice(0, 7)].map((p) => (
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
          <main
            className={
              page === "Home"
                ? "landing"
                : pages.indexOf(page) >= 8 || page === "Operations"
                  ? "command"
                  : ""
            }
            inert={saving}
            aria-busy={saving}
          >
            {page !== "Home" &&
              page !== "Operations" &&
              pages.indexOf(page) < 8 && (
                <button className="back" onClick={() => go("Home")}>
                  <ArrowLeft /> Home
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
            {(page === "Operations" || pages.indexOf(page) >= 8) && (
              <div className="deskHead">
                <div>
                  <small>
                    Ahmedabad · {["Simulation", "અનુકરણ", "सिमुलेशन"][language]}
                  </small>
                  <h1>
                    {page !== "Operations"
                      ? [
                          "Geographical Dispatch Lab",
                          "ભૌગોલિક પ્રયોગ",
                          "भौगोलिक प्रयोग",
                        ][language]
                      : [
                          "Live Rescue Command Centre",
                          "બચાવ નિયંત્રણ કેન્દ્ર",
                          "बचाव नियंत्रण केंद्र",
                        ][language]}
                  </h1>
                </div>
                <div className="quick">
                  {page === "Operations" ? (
                    <button onClick={() => go("Geographical lab")}>
                      {["Compare routes", "સરખાવો", "तुलना"][language]}
                    </button>
                  ) : (
                    <button onClick={() => go("Operations")}>Operations</button>
                  )}
                  <select
                    aria-label="Language"
                    value={language}
                    onChange={(e) => {
                      localStorage.opsLang = e.target.value;
                      setLang(+e.target.value);
                    }}
                  >
                    <option value={0}>English</option>
                    <option value={1}>ગુજરાતી</option>
                    <option value={2}>हिन्दी</option>
                  </select>
                  <button
                    onClick={() => {
                      localStorage.night = dark ? "0" : "1";
                      setDark(!dark);
                    }}
                  >
                    {dark ? "☀" : "◐"} {["Theme", "થીમ", "थीम"][language]}
                  </button>
                  <button
                    title="Fullscreen"
                    onClick={() =>
                      document.fullscreenElement
                        ? document.exitFullscreen()
                        : document.documentElement.requestFullscreen?.()
                    }
                  >
                    ⛶
                  </button>
                </div>
              </div>
            )}
            <Suspense fallback={<p>Loading…</p>}>
              {pages.indexOf(page) >= 8 ? (
                <Studio key={page} start={pages.indexOf(page) - 8} />
              ) : page === "Home" ? (
                <Home go={go} />
              ) : page === pages[0] ? (
                <Lab go={go} />
              ) : page === pages[4] ? (
                <Evidence />
              ) : page === pages[5] || page === pages[6] ? (
                <Citizen track={page === pages[5]} out={out} go={go} />
              ) : !s ? (
                <p>Connecting to the board…</p>
              ) : page === pages[1] ? (
                <Operations s={s} act={act} />
              ) : page === pages[2] ? (
                <Resources s={s} act={act} />
              ) : (
                <>
                  <Activity s={s} />
                </>
              )}
            </Suspense>
          </main>
          <footer className="foot">
            <b>KiteRelay</b>
            <span>Ahmedabad, Gujarat · Simulation only</span>
            <a href="https://github.com/saifmodan2006/KiteRelay">
              GitHub repository ↗
            </a>
          </footer>
        </div>
      </Live.Provider>
    </Language.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("/sw.js")
    .catch((error) => console.warn("Offline shell unavailable", error));
}
