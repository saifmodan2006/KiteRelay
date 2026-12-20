import { useState } from "react";
import GeoMap from "./Map";
import { area, inside, type Point } from "./core";
import { useWords } from "./locale";
export default function Picker({
  value,
  set,
  reset,
  lang,
  locked = false,
}: {
  value: Point;
  set?: (p: Point) => void;
  reset?: () => void;
  lang: number;
  locked?: boolean;
}) {
  const t = useWords(lang);
  const [input, change] = useState(""),
    [error, fail] = useState(false);
  return (
    <div className="picker">
      <p>
        {locked
          ? t("Approximate area only", "અંદાજિત વિસ્તાર", "अनुमानित क्षेत्र")
          : t(
              "Tap or drag the pin. Use only a fictional location. GPS selects the nearest area.",
              "પિન ખસેડો અથવા નકશા પર ટૅપ કરો. માત્ર કાલ્પનિક સ્થળ વાપરો. GPS નજીકનો વિસ્તાર પસંદ કરે છે.",
              "पिन खींचें या मानचित्र पर टैप करें। केवल काल्पनिक स्थान चुनें। GPS नज़दीकी क्षेत्र चुनता है।",
            )}
      </p>
      <GeoMap
        light
        compact
        lang={lang}
        pick={set}
        focus={value}
        pins={[
          {
            id: "site",
            kind: "picker",
            label: area(value),
            geo: value,
            title: area(value),
            tone: "Normal",
          },
        ]}
      />
      {!locked && (
        <>
          <div className="quick">
            <span>
              {value[1].toFixed(3)}, {value[0].toFixed(3)} · ~100 m
            </span>
            <button type="button" onClick={reset}>
              {t("Reset pin", "પિન ફરી ગોઠવો", "पिन रीसेट")}
            </button>
          </div>
          <details>
            <summary>
              {t("Manual coordinates", "સ્થાનાંક દાખલ કરો", "निर्देशांक दर्ज करें")}
            </summary>
            <label>
              {t("Latitude, longitude", "અક્ષાંશ, રેખાંશ", "अक्षांश, देशांतर")}
              <input
                placeholder="23.040, 72.529"
                value={input}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                const p = input.split(",").reverse().map(Number) as Point;
                fail(!inside(p));
                if (inside(p)) set?.(p);
              }}
            >
              {t("Apply", "લાગુ કરો", "लागू करें")}
            </button>
            {error && (
              <p role="alert">
                {t(
                  "Check Ahmedabad bounds",
                  "અમદાવાદની સીમા તપાસો",
                  "अहमदाबाद सीमा जाँचें",
                )}
              </p>
            )}
          </details>
        </>
      )}
    </div>
  );
}
