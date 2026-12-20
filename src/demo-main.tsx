import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter/index.css";
import "@fontsource/noto-sans-gujarati/gujarati-400.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "./style.css";
import "./festival.css";
import "./geo/geo.css";
import HostedDemo from "./HostedDemo";

createRoot(document.getElementById("root")!).render(<HostedDemo />);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("/sw.js")
    .catch((error) => console.warn("Offline shell unavailable", error));
}
