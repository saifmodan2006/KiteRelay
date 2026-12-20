import Dexie, { type Table } from "dexie";
import { useEffect, useState, lazy, Suspense } from "react";
import { api, birds, type Board, stamp } from "./model";
import { Bird } from "./Lab";
import { anchors } from "./geo/core";
import type { Point } from "./model";
const Picker = lazy(() => import("./geo/Picker"));
const zones = [
  "Garden East",
  "Old City",
  "River West",
  "North Gate",
  "Lake Road",
];
const copy = [
  [
    "Report a bird",
    "Use fictional observations only. No names or phone numbers.",
    "Demo area",
    "Bird category",
    "Small bird",
    "Raptor",
    "What can you see?",
    "Include sample illustration",
    "Send report",
    "Saved on device",
    "Report received",
    "Track report",
    "Reference",
    "Look up",
    "No matching report",
    "Waiting to sync",
    "Retry",
    "Garden East",
    "Old City",
    "River West",
    "North Gate",
    "Lake Road",
  ],
  [
    "પક્ષીની જાણ કરો",
    "માત્ર કાલ્પનિક માહિતી લખો. નામ કે ફોન નંબર ન લખો.",
    "વિસ્તાર",
    "પક્ષીનો પ્રકાર",
    "નાનું પક્ષી",
    "શિકારી પક્ષી",
    "શું દેખાય છે?",
    "નમૂનાનું ચિત્ર ઉમેરો",
    "અહેવાલ મોકલો",
    "ઉપકરણ પર સાચવ્યું",
    "અહેવાલ મળ્યો",
    "સ્થિતિ જુઓ",
    "સંદર્ભ નંબર",
    "શોધો",
    "અહેવાલ મળ્યો નથી",
    "મોકલવાનું બાકી",
    "ફરી પ્રયાસ કરો",
    "પૂર્વ બગીચો",
    "જૂનું શહેર",
    "પશ્ચિમ નદી",
    "ઉત્તર દરવાજો",
    "તળાવ માર્ગ",
  ],
  [
    "पक्षी की सूचना दें",
    "केवल काल्पनिक विवरण दें। नाम या फ़ोन नंबर न लिखें।",
    "क्षेत्र",
    "पक्षी का प्रकार",
    "छोटा पक्षी",
    "शिकारी पक्षी",
    "आपको क्या दिख रहा है?",
    "उदाहरण चित्र जोड़ें",
    "रिपोर्ट भेजें",
    "डिवाइस पर सहेजा गया",
    "रिपोर्ट मिली",
    "स्थिति देखें",
    "संदर्भ संख्या",
    "खोजें",
    "रिपोर्ट नहीं मिली",
    "भेजना बाकी",
    "फिर कोशिश करें",
    "पूर्व बगीचा",
    "पुराना शहर",
    "पश्चिम नदी",
    "उत्तरी द्वार",
    "झील मार्ग",
  ],
];
const statuses = [
  "Reported",
  "Under review",
  "Assigned",
  "Accepted",
  "In transit",
  "Handover verified",
  "Completed",
  "Duplicate",
  "Cancelled",
  "Requeued",
  "Unassigned",
];
const translations = [
  statuses,
  [
    "નોંધાઈ",
    "સમીક્ષા હેઠળ",
    "સોંપ્યું",
    "સ્વીકાર્યું",
    "રસ્તામાં",
    "હસ્તાંતરણ ચકાસ્યું",
    "પૂર્ણ",
    "સમાન અહેવાલ",
    "રદ",
    "ફરી કતારમાં",
    "બાકી",
  ],
  [
    "दर्ज",
    "समीक्षा में",
    "सौंपा गया",
    "स्वीकार किया",
    "रास्ते में",
    "हस्तांतरण सत्यापित",
    "पूरा",
    "एक जैसी रिपोर्ट",
    "रद्द",
    "फिर कतार में",
    "लंबित",
  ],
];
type Pending = {
  key: string;
  zone: string;
  bird: string;
  description: string;
  image: boolean;
  action: "report";
};
const db = new Dexie("kiteRelay") as Dexie & {
  pending: Table<Pending, string>;
};
db.version(1).stores({ pending: "key" });
const ref = (key: string) =>
  "KR-" + key.replaceAll("-", "").slice(0, 12).toUpperCase();
let syncing = false;
export function useOutbox(refresh: () => void) {
  const [pending, set] = useState<string[]>([]),
    [error, warn] = useState("");
  async function flush() {
    if (syncing) return;
    syncing = true;
    try {
      const rows = await db.pending.toArray();
      set(rows.map((r) => ref(r.key)));
      warn("");
      for (const row of rows) {
        try {
          await api("command", row);
          await db.pending.delete(row.key);
          refresh();
        } catch {
          warn("Pending reports retained · Retry available");
        }
      }
      set((await db.pending.toArray()).map((r) => ref(r.key)));
    } catch {
      warn("Device storage unavailable");
    } finally {
      syncing = false;
    }
  }
  useEffect(() => {
    flush();
    window.addEventListener("online", flush);
    const t = setInterval(flush, 12000);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", flush);
    };
  }, []);
  return {
    pending,
    error,
    flush,
    async save(row: Pending) {
      await db.pending.add(row);
      set((p) => [...p, ref(row.key)]);
      await flush();
    },
  };
}
export function Citizen({
  track,
  out,
  go,
}: {
  track: boolean;

  out: ReturnType<typeof useOutbox>;
  go: (p: string) => void;
}) {
  const [lang, L] = useState(Number(localStorage.lang || 0)),
    t = copy[lang];
  const [draft, D] = useState<{
    geo?: Point;
    priority?: string;
    zone: string;
    bird: string;
    description: string;
    image: boolean;
  }>(
    JSON.parse(sessionStorage.draft || "null") || {
      zone: zones[0],
      bird: birds[0],
      description: "",
      image: false,
    },
  );
  const [copied, C] = useState("");
  const [id, I] = useState(localStorage.last || ""),
    [lookup, Q] = useState(id),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    sessionStorage.draft = JSON.stringify(draft);
  }, [draft]);
  const [s, snapshot] = useState<Pick<Board, "cases" | "events">>();
  const [lost, unavailable] = useState(false);
  const queued = out.pending.includes(lookup);
  useEffect(() => {
    snapshot(undefined);
    if (!track || !lookup || queued) return;
    let live = true;
    const read = () =>
      api<Pick<Board, "cases" | "events">>(
        "track/" + encodeURIComponent(lookup),
      )
        .then((x) => {
          if (live) {
            snapshot(x);
            unavailable(false);
          }
        })
        .catch(() => {
          if (live) unavailable(true);
        });
    read();
    const timer = setInterval(read, 5000);
    window.addEventListener("online", read);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("online", read);
    };
  }, [track, lookup, queued]);
  const b = s?.cases.find((x) => x.id === lookup);
  const tr = (status: string) =>
    translations[lang][statuses.indexOf(status)] || status;
  return (
    <section className="citizen" lang={["en", "gu", "hi"][lang]}>
      <div className="tabs">
        {["English", "ગુજરાતી", "हिन्दी"].map((l, j) => (
          <button
            key={l}
            aria-pressed={lang === j}
            onClick={() => {
              L(j);
              localStorage.lang = j;
            }}
          >
            {l}
          </button>
        ))}
      </div>
      <h1>{t[track ? 11 : 0]}</h1>
      {track && !lookup && (
        <p>
          {
            [
              "Enter the reference from your report, or try KR-101 to follow a sample case.",
              "તમારો સંદર્ભ નંબર દાખલ કરો અથવા ઉદાહરણ માટે KR-101 વાપરો.",
              "अपनी रिपोर्ट का संदर्भ डालें या उदाहरण के लिए KR-101 आज़माएँ।",
            ][lang]
          }
        </p>
      )}
      {track ? (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              Q(id.trim().toUpperCase());
            }}
          >
            <label>
              {t[12]}
              <input
                placeholder="KR-101"
                required
                value={id}
                onChange={(e) => I(e.target.value)}
              />
            </label>
            <button className="primary">{t[13]}</button>
          </form>
          <div className="recent">
            {(JSON.parse(localStorage.references || "[]") as string[])
              .filter((k) => k !== lookup)
              .map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    I(k);
                    Q(k);
                  }}
                >
                  {k}
                </button>
              ))}
          </div>
          {lookup && (
            <section aria-live="polite">
              <div className="reference">
                <h2>{lookup}</h2>
                {(b || out.pending.includes(lookup)) && navigator.clipboard && (
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(lookup);
                        C(lookup);
                      } catch {
                        C("error");
                      }
                    }}
                  >
                    {copied === lookup
                      ? ["Copied", "કૉપિ થઈ", "कॉपी हुई"][lang]
                      : ["Copy", "કૉપિ કરો", "कॉपी करें"][lang]}
                  </button>
                )}
              </div>
              {copied === "error" && (
                <p role="alert">
                  {
                    [
                      "Select the reference to copy it.",
                      "સંદર્ભ નંબર પસંદ કરો.",
                      "संदर्भ संख्या चुनें।",
                    ][lang]
                  }
                </p>
              )}
              {out.pending.includes(lookup) ? (
                t[9]
              ) : b ? (
                <>
                  <p>
                    {t[10]} · {tr(b.status)}
                  </p>
                  <Suspense>
                    <Picker value={b.geo} locked lang={lang} />
                  </Suspense>
                  {b.parent && (
                    <button
                      onClick={() => {
                        I(b.parent!);
                        Q(b.parent!);
                      }}
                    >
                      {b.parent}
                    </button>
                  )}
                  <ol className="history">
                    {!s?.events.some(
                      (e) => e.id === lookup && e.action === "report",
                    ) && (
                      <li>
                        {stamp(b.created)} · {tr("Reported")}
                      </li>
                    )}
                    {s?.events
                      .filter((e) => e.id === lookup)
                      .map((e, j) => (
                        <li key={j}>
                          {stamp(e.at)} ·{" "}
                          {tr(
                            statuses.find((q) => e.detail.startsWith(q)) ||
                              e.action,
                          )}
                        </li>
                      ))}
                  </ol>
                </>
              ) : s ? (
                t[14]
              ) : lost ? (
                ["Offline · retrying", "ઓફલાઇન", "ऑफ़लाइन"][lang]
              ) : (
                "…"
              )}
            </section>
          )}
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!draft.description.trim() || busy) return;
            B(true);
            const key = crypto.randomUUID();
            try {
              await out.save({ ...draft, action: "report", key });
              localStorage.last = ref(key);
              localStorage.references = JSON.stringify(
                [
                  ...new Set([
                    ref(key),
                    ...JSON.parse(localStorage.references || "[]"),
                  ]),
                ].slice(0, 8),
              );
              I(ref(key));
              Q(ref(key));
              D({
                ...draft,
                geo: undefined,
                priority: "Normal",
                description: "",
                image: false,
              });
              go("Track");
            } catch {
              E("Could not save. Keep this tab open and retry.");
            } finally {
              B(false);
            }
          }}
        >
          <p>{t[1]}</p>
          <label>
            {t[2]}
            <select
              value={draft.zone}
              onChange={(e) =>
                D({ ...draft, geo: undefined, zone: e.target.value })
              }
            >
              {zones.map((z, i) => (
                <option key={z} value={z}>
                  {t[17 + i]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {["Demo priority", "ડેમો અગ્રતા", "डेमो प्राथमिकता"][lang]}
            <select
              value={draft.priority || "Normal"}
              onChange={(e) => D({ ...draft, priority: e.target.value })}
            >
              {["Normal", "High", "Critical"].map((v, i) => (
                <option key={v} value={v}>
                  {
                    [
                      v,
                      ["સામાન્ય", "ઉચ્ચ", "ગંભીર"][i],
                      ["सामान्य", "उच्च", "गंभीर"][i],
                    ][lang]
                  }
                </option>
              ))}
            </select>
          </label>
          <details className="pinform" open={!!draft.geo}>
            <summary>
              {["Choose on map", "નકશા પર પસંદ કરો", "मानचित्र पर चुनें"][lang]}
            </summary>
            <Suspense>
              <Picker
                lang={lang}
                value={draft.geo || anchors[zones.indexOf(draft.zone)]}
                set={(geo) => D({ ...draft, geo })}
                reset={() => D({ ...draft, geo: undefined })}
              />
            </Suspense>
          </details>
          {draft.geo && (
            <label>
              <input type="checkbox" required key={draft.geo.join(",")} />
              {
                [
                  "Confirm demo location",
                  "ડેમો સ્થળની પુષ્ટિ કરો",
                  "डेमो स्थान की पुष्टि करें",
                ][lang]
              }
            </label>
          )}
          <fieldset>
            <legend>{t[3]}</legend>
            <div className="pair">
              {birds.map((b, j) => (
                <button
                  type="button"
                  key={b}
                  aria-pressed={draft.bird === b}
                  onClick={() => D({ ...draft, bird: b })}
                >
                  <Bird raptor={!!j} />
                  {t[4 + j]}
                </button>
              ))}
            </div>
          </fieldset>
          <label htmlFor="observations">{t[6]}</label>
          <div className="suggestions">
            {[
              ["Caught in string", "On the ground", "Unable to fly"],
              ["દોરીમાં ફસાયું", "જમીન પર છે", "ઊડી શકતું નથી"],
              ["धागे में फँसा", "ज़मीन पर है", "उड़ नहीं पा रहा"],
            ][lang].map((text) => (
              <button
                key={text}
                type="button"
                disabled={
                  draft.description.includes(text) ||
                  draft.description.length + text.length + 2 > 160
                }
                onClick={() =>
                  D({
                    ...draft,
                    description: [draft.description.trim(), text]
                      .filter(Boolean)
                      .join(". "),
                  })
                }
              >
                {text}
              </button>
            ))}
          </div>
          <div>
            <textarea
              id="observations"
              required
              maxLength={160}
              value={draft.description}
              onChange={(e) => D({ ...draft, description: e.target.value })}
            />
          </div>
          <label>
            <input
              type="checkbox"
              checked={draft.image}
              onChange={(e) => D({ ...draft, image: e.target.checked })}
            />
            {t[7]}
          </label>
          <button
            className="primary"
            disabled={busy || !draft.description.trim()}
          >
            {t[8]}
          </button>
          <p role="alert">{error}</p>
        </form>
      )}
      {out.pending.length > 0 && (
        <div>
          <p>
            {t[15]} · {out.pending.join(", ")}
          </p>
          <button onClick={out.flush}>{t[16]}</button>
        </div>
      )}
    </section>
  );
}
