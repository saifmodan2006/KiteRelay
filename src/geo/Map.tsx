import { useText } from "../translate";
import { useEffect, useRef, useState, useId, useMemo } from "react";
import {
  MapPin,
  Navigation,
  Hospital,
  UserRound,
  Maximize,
  LocateFixed,
  Layers,
  Plus,
  Minus,
  RotateCcw,
  MoveRight,
} from "lucide-react";
import {
  areas,
  places,
  inside,
  city,
  cluster,
  km,
  at,
  type Point,
  type Pin,
  type View,
  type Lines,
  type Cell,
} from "./core";
import { loadBase, tileURL, credit, type Engine } from "./render";
import { useWords } from "./locale";

export const initialView = { center: city, zoom: 11.1 };
import { Live } from "./live";
import { useContext as useLiveContext } from "react";
type Props = {
  pins: Pin[];
  select?: (id: string) => void;
  selected?: string;
  lines?: Lines[];
  heat?: Point[];
  cells?: Cell[];
  intensity?: number;
  light?: boolean;
  dark?: boolean;
  view?: View;
  follow?: (v: View) => void;
  pick?: (p: Point) => void;
  lang?: number;
  compact?: boolean;
  focus?: Point;
  privateMap?: boolean;
};
const empty: never[] = [];
function supported() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}
export default function GeoMap({
  pins,
  select,
  selected,
  lines = empty,
  heat = empty,
  cells = empty,
  intensity = 1,
  light = false,
  dark,
  view,
  follow,
  pick,
  lang,
  compact = false,
  privateMap = false,
  focus,
}: Props) {
  const tx = useText();
  const t = useWords(lang);
  const host = useRef<HTMLDivElement>(null),
    root = useRef<HTMLDivElement>(null),
    engine = useRef<Engine | null>(null);
  const [provider, providerSet] = useState(() =>
    light || !supported() ? "Leaflet" : "MapLibre",
  );
  const night = useLiveContext(Live).dark;
  dark ??= night;
  const [theme, toggle] = useState(dark),
    [tiles, online] = useState(false),
    [tools, expand] = useState(false),
    [boundaries, divide] = useState(false),
    [labels, label] = useState(true),
    [show, markers] = useState(true);
  const [ready, set] = useState(false),
    [tick, paint] = useState(0),
    [search, type] = useState(""),
    [message, notify] = useState("");
  const [measure, ruler] = useState<Point[] | null>(null);
  const [stack, group] = useState<Pin[]>([]);
  const id = useId(),
    current = useRef(
      view || {
        ...initialView,
        zoom: innerWidth < 820 ? 10.55 : initialView.zoom,
      },
    );
  const tap = (p: Point) => {
    if (measure) {
      ruler(measure.length === 2 ? [p] : [...measure, p]);
      return;
    }
    if (pick) {
      if (!inside(p)) {
        notify(t("Outside the demo area", "વિસ્તારની બહાર", "क्षेत्र के बाहर"));
        return;
      }
      pick(p.map((n) => +n.toFixed(3)) as Point);
      notify("");
    }
  };
  const handlers = useRef({ tap, follow });
  handlers.current = { tap, follow };
  const fallback = provider === "List";
  useEffect(() => {
    toggle(dark);
  }, [dark]);
  useEffect(() => {
    if (fallback) return;
    const node = root.current!;
    let live = true,
      frame = 0,
      resize: ResizeObserver | undefined;
    set(false);
    const fail = () => {
      if (!live) return;
      if (tiles) online(false);
      else providerSet(provider === "MapLibre" ? "Leaflet" : "List");
    };
    Promise.all([
      loadBase(),
      provider === "MapLibre" ? import("./gl") : import("./leaf"),
    ])
      .then(([data, mod]) => {
        if (!live) return;
        const instance = mod.start({
          root: node,
          data,
          view: current.current,
          tiles,
          fail,
          tap: (p) => handlers.current.tap(p),
          move: (v, end) => {
            if (!live) return;
            current.current = v;
            if (!frame)
              frame = requestAnimationFrame(() => {
                paint((n) => n + 1);
                frame = 0;
              });
            if (end) handlers.current.follow?.(v);
          },
        });
        engine.current = instance;
        resize = new ResizeObserver(() => {
          if (!live) return;
          instance.resize();
          paint((n) => n + 1);
        });
        resize.observe(node);
        set(true);
      })
      .catch(fail);
    return () => {
      live = false;
      resize?.disconnect();
      cancelAnimationFrame(frame);
      engine.current?.destroy();
      engine.current = null;
      node.replaceChildren();
    };
  }, [provider, tiles, fallback]);
  useEffect(() => {
    if (
      view &&
      ready &&
      (km(view.center, current.current.center) > 0.01 ||
        Math.abs(view.zoom - current.current.zoom) > 0.01)
    )
      engine.current?.view(view);
  }, [view, ready]);
  useEffect(() => {
    if (focus && ready)
      engine.current?.view({
        center: focus,
        zoom: Math.max(
          current.current.zoom,
          (root.current?.clientWidth || 0) < 520 ? 10.55 : 11.6,
        ),
      });
  }, [focus?.[0], focus?.[1], ready]);
  const allLines = useMemo(
    () =>
      measure?.length === 2
        ? [
            ...lines,
            {
              transfer: false,
              leg: {
                shape: measure,
                method: "Estimate",
                seconds: 0,
                km: km(measure[0], measure[1]),
              },
            },
          ]
        : lines,
    [measure, lines],
  );
  const signature = JSON.stringify([
    allLines,
    cells,
    heat,
    intensity,
    theme,
    boundaries,
  ]);
  useEffect(() => {
    if (ready)
      engine.current?.draw({
        lines: allLines,
        cells,
        heat,
        intensity,
        dark: theme,
        boundaries,
      });
  }, [signature, ready, provider]);
  useEffect(() => group([]), [selected, provider]);
  const project = (p: Point): Point => engine.current?.project(p) || [0, 0];
  const groups = useMemo(
    () => (ready && engine.current ? cluster(pins, project, selected) : []),
    [pins, tick, ready, selected],
  );
  function jump(center: Point, zoom = 13) {
    engine.current?.view({ center, zoom });
    follow?.({ center, zoom });
  }
  const zoom = (d: number) =>
    jump(
      current.current.center,
      Math.max(9, Math.min(16, current.current.zoom + d)),
    );
  function locate() {
    if (!navigator.geolocation) {
      notify(t("GPS unavailable", "GPS ઉપલબ્ધ નથી", "GPS उपलब्ध नहीं"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        const p: Point = [c.longitude, c.latitude];
        if (c.accuracy > 2000 || !inside(p)) {
          notify(
            t(
              "Outside area or low accuracy",
              "ઓછી ચોકસાઈ અથવા બહાર",
              "क्षेत्र से बाहर या कम सटीकता",
            ),
          );
          return;
        }
        const name = areas.reduce((a, b) =>
          km(p, places[a]) < km(p, places[b]) ? a : b,
        );
        notify(
          name +
            " · GPS ±" +
            Math.ceil(c.accuracy) +
            " m · " +
            t("Area only", "માત્ર વિસ્તાર", "केवल क्षेत्र"),
        );
        jump(places[name]);
        if (pick) pick(places[name].map((n) => +n.toFixed(3)) as Point);
      },
      () =>
        notify(
          t(
            "Location denied or unavailable",
            "સ્થાન ઉપલબ્ધ નથી",
            "स्थान उपलब्ध नहीं",
          ),
        ),
      { timeout: 8000, maximumAge: 60000 },
    );
  }
  return (
    <section
      ref={host}
      className={
        "atlas " + (theme ? "night " : "") + (compact ? "compact" : "")
      }
      aria-label={t("Ahmedabad map", "અમદાવાદ નકશો", "अहमदाबाद मानचित्र")}
    >
      <div className="mapbar">
        <button
          type="button"
          aria-label={t("Map tools", "નકશાનાં સાધનો", "मानचित्र उपकरण")}
          aria-expanded={tools}
          onClick={() => expand(!tools)}
        >
          <Layers />
          {t("Map", "નકશો", "नक्शा")}
        </button>
        <span>
          {provider} · {t("Demo", "ડેમો", "डेमो")}
        </span>
        <button
          type="button"
          title={t("Reset to Ahmedabad", "અમદાવાદ ફરી જુઓ", "अहमदाबाद देखें")}
          onClick={() => {
            jump(city, 11.1);
            group([]);
          }}
        >
          <RotateCcw />
        </button>
        <button
          type="button"
          title={t("Fullscreen map", "પૂર્ણ નકશો", "पूर्ण स्क्रीन")}
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : host.current?.requestFullscreen?.()
          }
        >
          <Maximize />
        </button>
      </div>
      {(tools || pick) && (
        <div className="maptools">
          <input
            aria-label={t("Find neighbourhood", "વિસ્તાર શોધો", "इलाका खोजें")}
            list={id}
            type="search"
            value={search}
            placeholder={t("Find a neighbourhood", "વિસ્તાર શોધો", "इलाका खोजें")}
            onChange={(e) => {
              const key = e.target.value;
              type(key);
              const p =
                places[
                  Object.keys(places).find(
                    (k) => k.toLowerCase() === key.trim().toLowerCase(),
                  ) || ""
                ];
              if (Array.isArray(p)) {
                jump(p);
                if (pick) tap(p);
              }
            }}
          />
          <datalist id={id}>
            {Object.keys(places).map((k) => (
              <option key={k} value={k}>
                {tx(k)}
              </option>
            ))}
          </datalist>
          <button
            type="button"
            title={t("Locate nearby area only", "નજીકનો વિસ્તાર", "नज़दीकी क्षेत्र")}
            onClick={locate}
          >
            <LocateFixed />
          </button>
          {tools && (
            <>
              <button
                type="button"
                onClick={() => engine.current?.fit(pins.map((p) => p.geo))}
              >
                {t("Fit all", "બધા", "सभी")}
              </button>
              <button
                type="button"
                disabled={!lines.length}
                onClick={() =>
                  engine.current?.fit(lines.flatMap((x) => x.leg.shape))
                }
              >
                {t("Fit routes", "માર્ગો", "मार्ग")}
              </button>
              <button type="button" onClick={() => toggle(!theme)}>
                {t("Light / dark", "દિવસ / રાત", "दिन / रात")}
              </button>
              <button
                type="button"
                aria-pressed={!!measure}
                onClick={() => ruler(measure ? null : [])}
              >
                {t("Measure", "માપો", "मापें")}
              </button>
              {!tiles && (
                <button
                  type="button"
                  aria-pressed={boundaries}
                  onClick={() => divide(!boundaries)}
                >
                  {t("Taluka boundaries", "તાલુકાની સીમાઓ", "तालुका सीमाएँ")}
                </button>
              )}
              <button
                type="button"
                aria-pressed={labels}
                onClick={() => label(!labels)}
              >
                {t("Labels", "નામ", "नाम")}
              </button>
              <button
                type="button"
                aria-pressed={show}
                onClick={() => markers(!show)}
              >
                {t("Pins", "ચિહ્નો", "चिह्न")}
              </button>
              {!light && (
                <button
                  type="button"
                  onClick={() =>
                    providerSet(
                      provider === "MapLibre"
                        ? "Leaflet"
                        : supported()
                          ? "MapLibre"
                          : "Leaflet",
                    )
                  }
                >
                  {t("Switch map", "નકશો બદલો", "नक्शा बदलें")}
                </button>
              )}
              {!privateMap && tileURL && credit && (
                <button
                  type="button"
                  aria-pressed={tiles}
                  onClick={() => online(!tiles)}
                >
                  {t("Online layer", "ઓનલાઇન", "ऑनलाइन")}
                </button>
              )}
            </>
          )}
        </div>
      )}
      {(message || measure) && (
        <div role="status">
          {measure
            ? measure.length === 2
              ? km(measure[0], measure[1]).toFixed(2) + " km"
              : t("Select two points", "બે સ્થાન પસંદ કરો", "दो बिंदु चुनें")
            : message}
        </div>
      )}
      {fallback ? (
        <div className="maplist">
          <p>
            {t(
              "Map unavailable. Choose a location or use the list.",
              "નકશો ઉપલબ્ધ નથી. યાદી વાપરો.",
              "मानचित्र उपलब्ध नहीं। सूची चुनें।",
            )}
          </p>
          {pins.map((p) => (
            <button type="button" key={p.id} onClick={() => select?.(p.id)}>
              {tx(p.title)}
            </button>
          ))}
          <button type="button" onClick={() => providerSet("Leaflet")}>
            {t("Retry", "ફરી પ્રયાસ", "फिर कोशिश")}
          </button>
        </div>
      ) : (
        <div className="viewport">
          <div ref={root} className="engine" key={provider + String(tiles)} />
          {!ready && (
            <div className="maploading">
              {t(
                "Loading local map…",
                "નકશો લોડ થાય છે…",
                "मानचित्र लोड हो रहा है…",
              )}
            </div>
          )}
          {ready &&
            labels &&
            areas.map((name) => {
              const [left, top] = project(places[name]);
              return (
                <span key={name} className="district" style={{ left, top }}>
                  {tx(name)}
                </span>
              );
            })}
          {ready &&
            lines.map(({ leg, transfer }, i) => {
              const [x, y] = project(at([leg], 0.55)),
                [a, b] = project(at([leg], 0.56));
              return (
                <MoveRight
                  key={i}
                  className="direction"
                  style={{
                    left: x,
                    top: y,
                    color: transfer ? "#08774f" : "#2460c0",
                    transform:
                      "translate(-50%,-50%) rotate(" +
                      Math.atan2(b - y, a - x) +
                      "rad)",
                  }}
                />
              );
            })}
          {show &&
            groups.map(({ items, x, y }) => {
              const p = items[0];
              return (
                <button
                  key={p.id}
                  type="button"
                  title={tx(p.title)}
                  aria-label={tx(
                    p.label +
                      (items.length > 1 ? " +" + (items.length - 1) : "") +
                      " · " +
                      p.title,
                  )}
                  className={
                    "pin pin-" +
                    p.kind +
                    " " +
                    p.tone.replaceAll(" ", "") +
                    (p.id === selected ? " chosen" : "")
                  }
                  style={{ left: x, top: y }}
                  onClick={() => {
                    if (measure) {
                      tap(p.geo);
                      return;
                    }
                    if (items.length > 1) {
                      group(items);
                      return;
                    }
                    select?.(p.id);
                  }}
                  onPointerDown={(e) => {
                    if (p.kind === "picker" && pick)
                      e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerUp={(e) => {
                    if (p.kind !== "picker" || measure || !pick) return;
                    const bounds = root.current!.getBoundingClientRect();
                    const unit = 360 / (512 * 2 ** current.current.zoom);
                    tap([
                      p.geo[0] + (e.clientX - bounds.left - x) * unit,
                      p.geo[1] -
                        (e.clientY - bounds.top - y) *
                          unit *
                          Math.cos((p.geo[1] * Math.PI) / 180),
                    ]);
                  }}
                >
                  {p.kind === "centre" ? (
                    <Hospital />
                  ) : p.kind === "volunteer" ? (
                    <UserRound />
                  ) : p.kind === "moving" ? (
                    <Navigation />
                  ) : (
                    <MapPin />
                  )}
                  {p.label}
                  {tx(items.length > 1 ? " +" + (items.length - 1) : "")}
                </button>
              );
            })}
          {measure?.map((p, i) => (
            <span
              key={i}
              className="district"
              style={{ left: project(p)[0], top: project(p)[1] }}
            >
              ● {i + 1}
            </span>
          ))}
          <div className="zoom">
            <button
              type="button"
              aria-label={t("Zoom in", "મોટું", "बड़ा")}
              onClick={() => zoom(1)}
            >
              <Plus />
            </button>
            <button
              type="button"
              aria-label={t("Zoom out", "નાનું", "छोटा")}
              onClick={() => zoom(-1)}
            >
              <Minus />
            </button>
            <b>{tx("↑ N")}</b>
          </div>
          {stack.length > 0 && (
            <div className="stack">
              <button type="button" onClick={() => group([])}>
                ×
              </button>
              {stack.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    jump(p.geo, 14);
                    select?.(p.id);
                    group([]);
                  }}
                >
                  {tx(p.title)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="credit">
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors · ODbL
        </a>{" "}
        {tiles && credit}
      </div>
      {tools && (
        <div className="mapkey">
          {t(
            "Pin = bird · person = volunteer · cross = slots · blue = pickup · green = transfer · dashed = estimate",
            "પિન પક્ષી · વ્યક્તિ સ્વયંસેવક · ક્રોસ કેન્દ્ર · વાદળી પિકઅપ · લીલો પરિવહન · તૂટેલી રેખા અંદાજ",
            "पिन पक्षी · व्यक्ति स्वयंसेवक · क्रॉस केंद्र · नीला पिकअप · हरा परिवहन · टूटी रेखा अनुमान",
          )}
        </div>
      )}
    </section>
  );
}
