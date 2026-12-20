import { useText } from "../translate";
import { useEffect, useRef, useState, createContext } from "react";
import { lazy, Suspense } from "react";
const FieldMap = lazy(() => import("./Map"));
import { WebTracking } from "./WebTracking";
import { api, type Point } from "../model";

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
  const [notice, tell] = useState("");
  const version = useRef(0);
  async function refresh() {
    const n = ++version.current;
    if (!navigator.onLine) {
      online(false);
      return;
    }
    try {
      const data = await api<Field>("field");
      if (n === version.current) {
        set(data);
        online(true);
      }
    } catch {
      if (n === version.current) online(false);
    }
  }
  useEffect(() => {
    const lost = () => {
      version.current++;
      online(false);
    };
    const resume = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    void refresh();
    const timer = setInterval(refresh, 6000);
    window.addEventListener("offline", lost);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", resume);
    return () => {
      version.current++;
      clearInterval(timer);
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);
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
            "Dispatchers and administrators can see your approximate position (about 100 m). Each fix replaces the last and expires within two minutes. No location history. Last known readings are labelled during interruptions.",
            "સંયોજક અને સંચાલક અંદાજિત સ્થાન (લગભગ ૧૦૦ મીટર) જોઈ શકે છે. નવું સ્થાન જૂનાને બદલે છે અને બે મિનિટમાં ભૂંસાઈ જાય છે. ઇતિહાસ રહેતો નથી. વિક્ષેપ વખતે છેલ્લું સ્થાન બતાવાશે.",
            "समन्वयक और प्रशासक अनुमानित स्थान (लगभग 100 मीटर) देख सकते हैं। नया स्थान पुराने को बदलता है और दो मिनट में मिटता है। इतिहास नहीं रखा जाता। रुकावट के दौरान अंतिम ज्ञात स्थान दिखेगा।",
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
        <WebTracking connected={sync} />
        {notice && <p role="alert">{notice}</p>}
      </section>
    </div>
  );
}
