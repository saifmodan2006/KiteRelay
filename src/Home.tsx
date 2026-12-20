import { useText } from "./translate";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  MapPin,
  Search,
  Route,
  ClipboardPenLine,
  Hospital,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";
import illustration from "./uttarayan.webp";
import mobile from "./uttarayan-mobile.webp";
import { Bird } from "./Lab";
import { api, type Row } from "./model";
import data from "./results.json";

type Go = (p: string) => void;
const steps = [
  {
    title: "Report a bird",
    icon: ClipboardPenLine,
    body: "Choose a demo location and describe what you see in English, Gujarati or Hindi. Keep the reference to follow the case.",
    page: "Report a bird",
  },
  {
    title: "Coordinate a pickup",
    icon: Route,
    body: "Review possible duplicates, match a volunteer and hold a compatible treatment slot before the journey begins.",
    page: "Operations",
  },
  {
    title: "Verify the handover",
    icon: Hospital,
    body: "The treatment centre checks a single-use code. The bird takes the reserved place and the volunteer becomes available again.",
    page: "Resources",
  },
];
function Decision({ go }: { go: Go }) {
  const tx = useText();
  const [plan, load] = useState<{ nearest: Row[]; relay: Row[] }>();
  const [mode, choose] = useState<"nearest" | "relay">("relay");
  const [failed, fail] = useState(false);
  useEffect(() => {
    api<typeof plan>("lab", {
      river: 1,
      garden: 1,
      enabled: [true, true, true, true],
    })
      .catch(() =>
        fetch("/scenarios.json")
          .then((r) => r.json())
          .then((data) => data.synthetic),
      )
      .then(load)
      .catch(() => fail(true));
  }, []);
  const rows = plan?.[mode];
  return (
    <section className="challenge">
      <div className="wrap split">
        <div>
          <small>{tx("Inside the dispatch lab")}</small>
          <h2>{tx("Two birds. One decision.")}</h2>
          <p>
            {tx(
              "Garden is closer to the small bird, but it’s the only centre that can treat a raptor. Each centre has one slot left. Which bird goes where? ",
            )}
          </p>
          <button onClick={() => go("Dispatch lab")} className="textLink">
            {tx("Open dispatch lab ")}
            <ArrowRight />
          </button>
        </div>
        <div className="experiment">
          <div className="switcher">
            {(["nearest", "relay"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={mode === k}
                onClick={() => choose(k)}
              >
                {tx(k === "nearest" ? "Nearest first" : "KiteRelay")}
              </button>
            ))}
          </div>
          <div aria-live="polite">
            {rows ? (
              <>
                {rows.map((x, j) => (
                  <div className="journey" key={x.id}>
                    <Bird raptor={!!j} />
                    <b>{tx(j ? "Raptor" : "Small bird")}</b>
                    <i />
                    <ArrowRight />
                    <span>{tx(x.pick ? x.pick.c + " Care" : "Waiting")}</span>
                  </div>
                ))}
                <p>
                  {rows.filter((r) => r.pick).length}
                  {tx(" of 2 assigned ·")}{" "}
                  {tx(
                    rows[1].pick
                      ? "Garden has room for the raptor."
                      : "The raptor needs Garden’s slot.",
                  )}
                </p>
              </>
            ) : (
              <p>
                {tx(
                  failed
                    ? "Reconnect to compare routes."
                    : "Calculating routes…",
                )}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
export function Home({ go }: { go: Go }) {
  const tx = useText();
  const total = (name: string) =>
    data.filter((x) => x.name === name).reduce((a, x) => a + x.assigned, 0);
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div className="intro">
            <small>
              <MapPin />
              {tx(" Ahmedabad, Gujarat ")}
              <span />
              {tx(" Uttarayan ")}
            </small>
            <h1>
              {tx("A lifeline for ")}
              <br />
              <em>{tx("injured birds.")}</em>
            </h1>
            <p>
              {tx(
                "During Gujarat’s kite festival, kite strings can injure birds. KiteRelay connects a report to a volunteer and a treatment centre with room to help. ",
              )}
            </p>
            <div className="actions">
              <button className="primary" onClick={() => go("Report a bird")}>
                {tx("Report a bird ")}
                <ArrowRight />
              </button>
              <button onClick={() => go("Track")}>
                <Search />
                {tx(" Track report ")}
              </button>
            </div>
            <div className="notice">
              <ShieldCheck />
              {tx("Simulation only. Reports do not reach live rescuers. ")}
            </div>
          </div>
          <picture style={{ display: "contents" }}>
            <source media="(max-width: 820px)" srcSet={mobile} />
            <img
              src={illustration}
              fetchPriority="high"
              width="1536"
              height="1024"
              alt={tx(
                "A black kite soars above Ahmedabad rooftops and paper kites at sunset",
              )}
            />
          </picture>
        </div>
      </section>
      <div className="geoPromo">
        <b>{tx("See both rescues on the Ahmedabad map")}</b>
        <button onClick={() => go("Geographical lab")}>
          {tx("Compare routes ")}
          <ArrowRight />
        </button>
        <button onClick={() => go("Simulation")}>
          {tx("Run Rescue Simulation")}
        </button>
      </div>
      <Decision go={go} />
      <section className="wrap steps">
        <small>{tx("How it works")}</small>
        <h2>{tx("From first sighting to care")}</h2>
        <div>
          {steps.map(({ title, icon: Icon, body, page }, j) => (
            <article key={title}>
              <Icon />
              <small>0{j + 1}</small>
              <h3>{tx(title)}</h3>
              <p>{tx(body)}</p>
              <button className="textLink" onClick={() => go(page)}>
                {tx(["Try the form", "See operations", "Explore resources"][j])}{" "}
                <ArrowUpRight />
              </button>
            </article>
          ))}
        </div>
      </section>
      <section className="proof">
        <div className="wrap split">
          <div>
            <small>{tx("Field notes · Synthetic benchmark")}</small>
            <h2>{tx("When does planning help?")}</h2>
            <p>
              {tx(
                "We ran both strategies on the same 1,200 simulated queues. They often tied. Across all queues, KiteRelay found",
              )}{" "}
              {tx(total("KiteRelay") - total("Nearest"))}
              {tx(" more assignments. ")}
            </p>
            <button className="textLink" onClick={() => go("Evidence")}>
              {tx("See the evidence ")}
              <ArrowRight />
            </button>
          </div>
          <div>
            {["KiteRelay", "Nearest"].map((n) => (
              <div className="bar" key={n}>
                <b>{tx(n)}</b>
                <span>
                  {tx(total(n).toLocaleString("en-US"))}
                  {tx(" assigned")}
                </span>
                <meter aria-label={tx(n)} value={total(n)} max={7600} />
              </div>
            ))}
            <p>{tx("7,600 simulated reports per strategy")}</p>
          </div>
        </div>
      </section>
      <section className="wrap questions">
        <h2>{tx("Before you report")}</h2>
        <details>
          <summary>{tx("Will a rescue team be sent?")}</summary>
          <p>
            {tx(
              "No. KiteRelay is a demonstration. For an actual incident, contact a local wildlife rescue service directly. Use only fictional details here. ",
            )}
          </p>
        </details>
        <details>
          <summary>{tx("What happens if I lose connection?")}</summary>
          <p>
            {tx(
              "Once the app has loaded, reports can be saved on this device. Return to the same browser and site when connected to sync. Keep the site data until you see confirmation. ",
            )}
          </p>
        </details>
        <details>
          <summary>{tx("How can I check a report?")}</summary>
          <p>
            {tx(
              "Use the reference shown after submission. No account or phone number is needed. Tracking shows each recorded step, including duplicate review and handover. ",
            )}
          </p>
          <button className="textLink" onClick={() => go("Track")}>
            {tx("Look up a report ")}
            <ArrowRight />
          </button>
        </details>
      </section>
    </>
  );
}
