import { useText } from "../translate";
import { useEffect, useRef, useState, createContext } from "react";
import { lazy, Suspense } from "react";
const FieldMap = lazy(() => import("./Map"));
import { api, stamp, type Point } from "../model";

import { useWords } from "./locale";
import { MapPin, LockKeyhole } from "lucide-react";
type Session = {
  role: "guest" | "volunteer" | "dispatcher" | "admin";
  name?: string;
  until?: number;
  volunteer?: string;
};
export const Role = createContext<Session["role"]>("guest");
export function useSession() {
  const [user, set] = useState<Session>({ role: "guest" });
  const [pending, wait] = useState(true);
  const [failed, fail] = useState(false);
  const generation = useRef(0);
  function change(u: Session) {
    generation.current++;
    set(u);
    fail(false);
    wait(false);
  }
  useEffect(() => {
    let live = true;
    async function read() {
      const n = generation.current;
      try {
        const u = await api<Session>("session");
        if (live && n === generation.current) change(u);
      } catch {
        if (live && n === generation.current) {
          fail(true);
          wait(false);
        }
      }
    }
    function expired() {
      change({ role: "guest" });
    }
    void read();
    const timer = setInterval(() => {
      if (
        location.hash.match(
          /Operations|Resources|Activity|Replay|Simulation|Geographical/,
        )
      )
        void read();
    }, 15000);
    window.addEventListener("kr-expired", expired);
    window.addEventListener("focus", read);
    const sync = (e: StorageEvent) => {
      if (e.key === "kr-auth") {
        expired();
        void read();
      }
    };
    window.addEventListener("storage", sync);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("kr-expired", expired);
      window.removeEventListener("focus", read);
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    if (user.until) {
      const timer = setTimeout(
        () => change({ role: "guest" }),
        Math.max(0, user.until * 1000 - Date.now()),
      );
      return () => clearTimeout(timer);
    }
  }, [user.until]);
  function signed(u: Session) {
    change(u);
    localStorage.setItem("kr-auth", crypto.randomUUID());
  }
  return {
    user,
    pending,
    failed,
    signed,
    async logout() {
      window.dispatchEvent(new Event("kr-logout"));
      try {
        signed(await api<Session>("logout", {}));
      } catch {
        fail(true);
      }
    },
  };
}
export function Gate({
  session,
  fieldOnly = false,
}: {
  session: ReturnType<typeof useSession>;
  fieldOnly?: boolean;
}) {
  const tx = useText();
  const t = useWords();
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  return (
    <form
      className="login"
      onSubmit={async (e) => {
        e.preventDefault();
        set(true);
        fail("");
        const fields = new FormData(e.currentTarget);
        try {
          session.signed(
            await api<Session>("login", Object.fromEntries(fields)),
          );
        } catch (err) {
          fail(
            String(err).includes("Wait a minute")
              ? t(
                  "Too many attempts. Retry in one minute.",
                  "એક મિનિટ પછી પ્રયાસ કરો.",
                  "एक मिनट बाद प्रयास करें।",
                )
              : t(
                  "Check your credentials and connection.",
                  "નામ, પાસવર્ડ અને જોડાણ ચકાસો.",
                  "नाम, पासवर्ड और कनेक्शन जाँचें।",
                ),
          );
        } finally {
          set(false);
        }
      }}
    >
      <LockKeyhole />
      <h2>
        {fieldOnly
          ? t("Volunteer sign in", "સ્વયંસેવક પ્રવેશ", "स्वयंसेवक लॉगिन")
          : t("Team sign in", "ટીમ પ્રવેશ", "टीम लॉगिन")}
      </h2>
      <p>
        {document.documentElement.hasAttribute("data-relay")
          ? t(
              "Cloudflare relays your sign-in and optional location updates to the dispatcher. Only sign in using a link from your team.",
              "Cloudflare તમારું લૉગિન અને વૈકલ્પિક સ્થાન સંયોજક સુધી પહોંચાડે છે. તમારી ટીમની લિંકથી જ પ્રવેશ કરો.",
              "Cloudflare लॉगिन और वैकल्पिक स्थान अपडेट डिस्पैचर तक पहुँचाता है। केवल अपनी टीम के लिंक से लॉगिन करें।",
            )
          : fieldOnly
            ? t(
                "Use your volunteer account. Location sharing is optional.",
                "સ્વયંસેવક ખાતું વાપરો. સ્થાન શેર કરવું વૈકલ્પિક છે.",
                "स्वयंसेवक खाते का उपयोग करें। स्थान साझा करना वैकल्पिक है।",
              )
            : t(
                "Use your local volunteer, dispatcher or administrator account.",
                "સ્વયંસેવક, સંયોજક કે સંચાલકનું સ્થાનિક ખાતું વાપરો.",
                "स्वयंसेवक, समन्वयक या प्रशासक के स्थानीय खाते का उपयोग करें।",
              )}
      </p>
      <label>
        {t("Username", "વપરાશકર્તા નામ", "उपयोगकर्ता नाम")}
        <input
          name="name"
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="username"
          required
          maxLength={48}
        />
      </label>
      <label>
        {t("Password", "પાસવર્ડ", "पासवर्ड")}
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={256}
        />
      </label>
      {error && <p role="alert">{tx(error)}</p>}
      <button className="primary" disabled={busy}>
        {t("Sign in", "પ્રવેશ કરો", "लॉगिन करें")}
      </button>
      {!fieldOnly && (
        <p>
          <a href="#Geographical%20lab">
            {t(
              "Explore the public simulation",
              "જાહેર અનુકરણ જુઓ",
              "सार्वजनिक सिमुलेशन देखें",
            )}{" "}
            →
          </a>
        </p>
      )}
    </form>
  );
}
type Field = {
  version: number;
  name: string;
  task: null | {
    status: string;
    id: string;
    c: string;
    bird: string;
    zone: string;
    geo: Point;
  };
};
export function FieldDesk() {
  const tx = useText();
  const t = useWords();
  const [field, set] = useState<Field>(),
    [sync, online] = useState(false),
    [busy, wait] = useState(false);
  const [sharing, share] = useState(false),
    [consent, check] = useState(false),
    [notice, tell] = useState(""),
    [status, permission] = useState("prompt"),
    [fix, last] = useState<{
      accuracy: number;
      time: number;
      rounded: string;
      expires: number;
    }>();
  const renewal = useRef<number | undefined>(undefined);
  const watch = useRef<number | undefined>(undefined),
    token = useRef(""),
    epoch = useRef(0);
  const [now, tick] = useState(Date.now());
  async function refresh() {
    try {
      set(await api<Field>("field"));
      online(true);
    } catch {
      online(false);
      stop();
    }
  }
  function withdraw(key: string) {
    if (key)
      void fetch("/api/stop", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: key }),
      }).catch(() => {});
  }
  function stop(message = "") {
    epoch.current++;
    if (watch.current !== undefined)
      navigator.geolocation.clearWatch(watch.current);
    watch.current = undefined;
    window.clearInterval(renewal.current);
    withdraw(token.current);
    token.current = "";
    check(false);
    share(false);
    last(undefined);
    tell(message);
  }
  useEffect(() => {
    const lost = () => {
      online(false);
      stop(
        t(
          "Offline. Sharing stopped.",
          "ઓફલાઇન. સ્થાન આપવાનું બંધ.",
          "ऑफ़लाइन। स्थान साझा करना बंद।",
        ),
      );
    };
    const leave = () => stop();
    const revoke = () => {
      if (token.current || watch.current !== undefined) stop();
    };
    window.addEventListener("kr-logout", revoke);
    window.addEventListener("kr-expired", revoke);
    const timer = setInterval(refresh, 6000),
      clock = setInterval(() => tick(Date.now()), 1000);
    let state: PermissionStatus | undefined,
      active = true;
    function update() {
      permission(state?.state || "prompt");
      if (state?.state === "denied")
        stop(t("Permission denied", "પરવાનગી નથી", "अनुमति नहीं मिली"));
    }
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((r) => {
        if (active) {
          state = r;
          state.addEventListener("change", update);
          update();
        }
      })
      .catch(() => {});
    void refresh();
    window.addEventListener("offline", lost);
    window.addEventListener("pagehide", leave);
    return () => {
      active = false;
      state?.removeEventListener("change", update);
      clearInterval(timer);
      clearInterval(clock);
      window.removeEventListener("offline", lost);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("kr-logout", revoke);
      window.removeEventListener("kr-expired", revoke);
      stop();
    };
  }, []);
  async function start() {
    if (!navigator.geolocation) {
      tell(t("GPS unavailable", "GPS ઉપલબ્ધ નથી", "GPS उपलब्ध नहीं"));
      return;
    }
    if (!consent || sharing || !navigator.onLine) return;
    const id = ++epoch.current;
    share(true);
    tell("");
    try {
      const r = await api<{ consent: string; ttl: number }>("consent", {});
      if (epoch.current !== id) {
        withdraw(r.consent);
        return;
      }
      token.current = r.consent;
      let sent = 0,
        sending = false;
      const submit = async (pos: GeolocationPosition) => {
        if (epoch.current !== id || sending || Date.now() - sent < 5000) return;
        const { longitude, latitude, accuracy } = pos.coords;
        if (accuracy > 250 || accuracy <= 0) {
          tell(
            t(
              "Waiting for better accuracy. Enable precise location.",
              "વધુ ચોકસાઈની રાહ છે. ચોક્કસ સ્થાન ચાલુ કરો.",
              "बेहतर सटीकता की प्रतीक्षा है। सटीक स्थान चालू करें।",
            ),
          );
          return;
        }
        tell("");
        sent = Date.now();
        sending = true;
        try {
          const { expires } = await api<{ expires: number }>("position", {
            consent: r.consent,
            geo: [+longitude.toFixed(3), +latitude.toFixed(3)],
            accuracy,
            timestamp: pos.timestamp / 1000,
          });
          if (epoch.current === id)
            last({
              time: pos.timestamp / 1000,
              rounded: latitude.toFixed(3) + ", " + longitude.toFixed(3),
              accuracy,
              expires,
            });
        } catch {
          if (epoch.current === id)
            stop(
              t(
                "Update failed. Sharing stopped.",
                "અપડેટ નિષ્ફળ. સ્થાન આપવાનું બંધ.",
                "अपडेट विफल। साझा करना बंद।",
              ),
            );
        } finally {
          sending = false;
        }
      };
      const denied = (error: GeolocationPositionError) => {
        if (epoch.current === id && error.code === error.PERMISSION_DENIED)
          stop(
            t(
              "GPS unavailable or denied",
              "GPS ઉપલબ્ધ નથી અથવા પરવાનગી નથી",
              "GPS अनुपलब्ध या अनुमति नहीं मिली",
            ),
          );
      };
      const options = {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000,
      };
      watch.current = navigator.geolocation.watchPosition(
        submit,
        denied,
        options,
      );
      // Stationary devices may not emit watch events. Never re-send an old fix.
      const interval = Math.min(15000, r.ttl * 400);
      renewal.current = window.setInterval(() => {
        if (
          epoch.current === id &&
          !sending &&
          Date.now() - sent >= interval - 500 &&
          document.visibilityState === "visible"
        )
          navigator.geolocation.getCurrentPosition(submit, denied, {
            ...options,
            timeout: interval - 500,
          });
      }, interval);
    } catch {
      if (epoch.current === id)
        stop(
          t(
            "Sharing unavailable. Check other sessions.",
            "અન્ય સત્ર ચકાસો.",
            "अन्य सत्र जाँचें।",
          ),
        );
    }
  }
  const b = field?.task;
  return (
    <div className="fieldDesk">
      <section>
        <h2>
          {field?.name} · {t("My assignment", "મારું કાર્ય", "मेरा काम")}
        </h2>
        {!sync && (
          <p role="alert">
            {t("Reconnecting", "ફરી જોડાઈ રહ્યું છે", "फिर जुड़ रहा है")}
          </p>
        )}
        {b ? (
          <>
            <h3>
              {b.id} · {tx(b.bird)}
            </h3>
            <p>
              {tx(b.zone)} → {b.c} · {tx(b.status)}
            </p>
            <Suspense>
              <FieldMap
                privateMap
                light
                compact
                focus={b.geo}
                pins={[
                  {
                    id: b.id,
                    geo: b.geo,
                    label: b.id.slice(-3),
                    kind: "case",
                    tone: b.status,
                    title: b.id + " · " + tx(b.status),
                  },
                ]}
              />
            </Suspense>
            {(b.status === "Assigned"
              ? ["accept", "reject"]
              : b.status === "Accepted"
                ? ["transit"]
                : []
            ).map((action) => (
              <button
                key={action}
                disabled={!sync || busy}
                onClick={async () => {
                  wait(true);
                  try {
                    await api("command", {
                      action,
                      id: b.id,
                      version: field.version,
                      key: crypto.randomUUID(),
                    });
                  } catch {
                    tell(
                      t(
                        "Check the refreshed assignment",
                        "કાર્ય ફરી તપાસો",
                        "काम दोबारा जाँचें",
                      ),
                    );
                  } finally {
                    await refresh();
                    wait(false);
                  }
                }}
              >
                {action === "accept"
                  ? t("Accept", "સ્વીકારો", "स्वीकारें")
                  : action === "reject"
                    ? t("Reject", "નકારો", "अस्वीकार")
                    : t("Start transit", "પરિવહન શરૂ કરો", "यात्रा शुरू करें")}
              </button>
            ))}
          </>
        ) : (
          <p>{t("No assignment", "કામ બાકી નથી", "कोई काम नहीं")}</p>
        )}
      </section>
      <section>
        <MapPin />
        <h2>{t("Device location", "ઉપકરણનું સ્થાન", "डिवाइस का स्थान")}</h2>
        <p>
          {t(
            "Dispatchers and administrators can see your approximate position (about 100 m). Each fix replaces the last and expires within two minutes. No location history. Leaving this view stops sharing.",
            "સંયોજક અને સંચાલક અંદાજિત સ્થાન (લગભગ ૧૦૦ મીટર) જોઈ શકે છે. નવું સ્થાન જૂનાને બદલે છે અને બે મિનિટમાં ભૂંસાઈ જાય છે. ઇતિહાસ રહેતો નથી. અહીંથી નીકળતાં શેરિંગ બંધ થશે.",
            "समन्वयक और प्रशासक अनुमानित स्थान (लगभग 100 मीटर) देख सकते हैं। नया स्थान पुराने को बदलता है और दो मिनट में मिटता है। इतिहास नहीं रखा जाता। यह पृष्ठ छोड़ने पर साझा करना बंद होगा।",
          )}
        </p>
        {document.documentElement.hasAttribute("data-relay") && (
          <p className="relayNotice">
            {t(
              "This internet link uses Cloudflare to relay sign-in and location data to the dispatch laptop. Your mobile data plan applies.",
              "આ ઇન્ટરનેટ લિંક Cloudflare દ્વારા લૉગિન અને સ્થાનની માહિતી સંયોજકના લેપટોપ પર મોકલે છે. મોબાઇલ ડેટાનો ખર્ચ થઈ શકે છે.",
              "इस इंटरनेट लिंक से लॉगिन और स्थान की जानकारी Cloudflare के ज़रिए डिस्पैचर के लैपटॉप तक जाती है। मोबाइल डेटा शुल्क लग सकता है।",
            )}
          </p>
        )}
        <p>
          {t("Permission", "પરવાનગી", "अनुमति")} ·{" "}
          {status === "granted"
            ? t("Granted", "મંજૂર", "स्वीकृत")
            : status === "denied"
              ? t("Denied", "નામંજૂર", "अस्वीकृत")
              : t("Ask", "પૂછો", "पूछें")}
        </p>
        {sharing ? (
          <>
            <p>
              {t(
                "Keep this page open and your screen awake. Outside Ahmedabad, only tracking is available.",
                "આ પાનું ખુલ્લું અને સ્ક્રીન ચાલુ રાખો. અમદાવાદ બહાર ફક્ત સ્થાન જોઈ શકાય છે.",
                "पेज खुला और स्क्रीन चालू रखें। अहमदाबाद के बाहर केवल स्थान देखा जा सकता है।",
              )}
            </p>
            <strong className="sharing" role="status">
              {t(
                "Location sharing on",
                "સ્થાન શેર થઈ રહ્યું છે",
                "स्थान साझा करना चालू",
              )}
            </strong>
            <p>
              {fix && fix.expires * 1000 > now
                ? "GPS ±" +
                  Math.ceil(fix.accuracy) +
                  " m · " +
                  stamp(fix.time) +
                  " · " +
                  fix.rounded
                : t(
                    "Waiting for a fresh fix",
                    "નવા સ્થાનની રાહ",
                    "नए स्थान की प्रतीक्षा",
                  )}
            </p>
            <button className="primary" onClick={() => stop()}>
              {t("Stop sharing", "શેર કરવાનું બંધ કરો", "साझा करना बंद करें")}
            </button>
          </>
        ) : (
          <>
            <label>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => check(e.target.checked)}
              />
              {t(
                "I consent to sharing my approximate location",
                "હું અંદાજિત સ્થાન શેર કરવા સંમત છું",
                "मैं अनुमानित स्थान साझा करने के लिए सहमत हूँ",
              )}
            </label>
            <button disabled={!consent || !sync} onClick={start}>
              {t("Start sharing", "શેર કરવાનું શરૂ કરો", "साझा करना शुरू करें")}
            </button>
          </>
        )}
        {notice && <p role="alert">{notice}</p>}
      </section>
    </div>
  );
}
