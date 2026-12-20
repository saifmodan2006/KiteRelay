import { lazy, Suspense, useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Language, useWords } from "./geo/locale";
import { HomeHero } from "./HomeHero";
import { useText } from "./translate";

const Studio = lazy(() => import("./geo/Studio"));

export default function HostedDemo() {
  const [language, setLanguage] = useState(() =>
    ["en", "gu", "hi"].indexOf(
      sessionStorage.getItem("kiterelay-language") ?? "en",
    ),
  );
  const landing = location.pathname === "/";
  const tx = useText(language);
  const words = useWords(language);
  const start =
    location.pathname === "/simulation"
      ? 1
      : location.pathname === "/replay"
        ? 2
        : 0;
  useEffect(() => {
    const code = ["en", "gu", "hi"][language];
    document.documentElement.lang = code;
    sessionStorage.setItem("kiterelay-language", code);
  }, [language]);
  return (
    <Language.Provider value={language}>
      <header className="top">
        <div>
          <a className="brand" href="/">
            <img width="38" height="38" src="/kite.svg" alt="" />
            KiteRelay
          </a>
          <select
            className="globalLanguage"
            aria-label="Language"
            value={language}
            onChange={(event) => setLanguage(Number(event.target.value))}
          >
            <option value={0}>English</option>
            <option value={1}>ગુજરાતી</option>
            <option value={2}>हिन्दी</option>
          </select>
        </div>
      </header>
      {landing ? (
        <main className="landing">
          <HomeHero
            description={words(
              "During Gujarat’s kite festival, kite strings can injure birds. Explore how volunteers and treatment centres could coordinate rescues across Ahmedabad.",
              "ગુજરાતના પતંગોત્સવમાં પતંગની દોરીથી પક્ષીઓ ઘાયલ થઈ શકે છે. અમદાવાદમાં સ્વયંસેવકો અને સારવાર કેન્દ્રો કેવી રીતે મળીને બચાવ કરી શકે તે જુઓ.",
              "गुजरात के पतंग उत्सव में डोर से पक्षी घायल हो सकते हैं। देखें कि अहमदाबाद में स्वयंसेवक और उपचार केंद्र मिलकर बचाव कैसे कर सकते हैं।",
            )}
            notice={words(
              "This simulation uses synthetic data and cannot accept rescue reports.",
              "આ અનુકરણ કૃત્રિમ ડેટા વાપરે છે અને બચાવ અહેવાલ સ્વીકારતું નથી.",
              "यह सिमुलेशन कृत्रिम डेटा का उपयोग करता है और बचाव रिपोर्ट स्वीकार नहीं करता।",
            )}
          >
            <a className="primary" href="/compare">
              {tx("Compare routes")}
              <ArrowRight />
            </a>
            <a href="/simulation">{tx("Run Rescue Simulation")}</a>
          </HomeHero>
        </main>
      ) : (
        <main className="command">
          <div className="deskHead">
            <div>
              <h1>
                {
                  [
                    "Uttarayan bird rescue simulation",
                    "ઉત્તરાયણ પક્ષી બચાવ અનુકરણ",
                    "उत्तरायण पक्षी बचाव सिमुलेशन",
                  ][language]
                }
              </h1>
              <p>
                {
                  [
                    "Explore how dispatch decisions protect scarce treatment slots in Ahmedabad. This demo uses synthetic data and cannot accept rescue reports.",
                    "અમદાવાદમાં બચાવ માટે મર્યાદિત સારવાર ક્ષમતાનો ઉપયોગ કેવી રીતે કરવો તે જુઓ. આ નમૂનો કૃત્રિમ ડેટા વાપરે છે અને બચાવ અહેવાલ સ્વીકારતો નથી.",
                    "देखें कि अहमदाबाद में बचाव के फैसले सीमित उपचार क्षमता को कैसे सुरक्षित रखते हैं। यह उदाहरण कृत्रिम डेटा का उपयोग करता है और बचाव रिपोर्ट स्वीकार नहीं करता।",
                  ][language]
                }
              </p>
            </div>
          </div>
          <Suspense
            fallback={
              <p>{words("Loading…", "લોડ થઈ રહ્યું છે…", "लोड हो रहा है…")}</p>
            }
          >
            <Studio start={start} />
          </Suspense>
        </main>
      )}
      <footer className="foot">
        <b>KiteRelay</b>
        <a href="https://github.com/saifmodan2006/KiteRelay">GitHub</a>
      </footer>
    </Language.Provider>
  );
}
