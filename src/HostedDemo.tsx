import { useEffect, useState } from "react";
import { Language } from "./geo/locale";
import Studio from "./geo/Studio";

export default function HostedDemo() {
  const [language, setLanguage] = useState(0);
  const start =
    location.pathname === "/simulation"
      ? 1
      : location.pathname === "/replay"
        ? 2
        : 0;
  useEffect(() => {
    document.documentElement.lang = ["en", "gu", "hi"][language];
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
        <Studio start={start} />
      </main>
      <footer className="foot">
        <b>KiteRelay</b>
        <a href="https://github.com/saifmodan2006/KiteRelay">GitHub</a>
      </footer>
    </Language.Provider>
  );
}
