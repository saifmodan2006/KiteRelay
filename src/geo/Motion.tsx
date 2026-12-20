import { useEffect, useState } from "react";
import { at, minutes } from "./core";
import type { Leg, Point } from "../model";
import { useWords } from "./locale";
export function useClock(duration: number) {
  const [frame, seek] = useState(0),
    [playing, play] = useState(false),
    [rate, speed] = useState(1);
  useEffect(() => {
    if (!playing) return;
    const started = performance.now(),
      initial = frame;
    let id = 0,
      last = 0;
    const step = (now: number) => {
      const t = Math.min(
        1,
        initial + (Math.max(0, now - started) * rate) / Math.max(1, duration),
      );
      if (
        t === 1 ||
        now - last >
          (matchMedia("(prefers-reduced-motion: reduce)").matches ? 750 : 50)
      ) {
        seek(t);
        last = now;
      }
      if (t < 1) id = requestAnimationFrame(step);
      else play(false);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing, rate, duration]);
  return {
    frame,
    playing,
    rate,
    speed,
    play,
    seek,
    to: (n: number) => {
      play(false);
      seek(Math.max(0, Math.min(1, n)));
    },
  };
}
export function Transport({
  clock,
  step = 0.1,
}: {
  clock: ReturnType<typeof useClock>;
  step?: number;
}) {
  const t = useWords();
  return (
    <div className="transport">
      <button
        title={t("Restart", "ફરી શરૂ", "फिर शुरू")}
        onClick={() => clock.to(0)}
      >
        ↺
      </button>
      <button
        title={t("Previous", "પાછળ", "पिछला")}
        onClick={() => clock.to(clock.frame - step)}
      >
        ‹
      </button>
      <button
        onClick={() => {
          if (clock.frame >= 1) clock.seek(0);
          clock.play(!clock.playing);
        }}
      >
        {clock.playing
          ? t("Pause", "રોકો", "रोकें")
          : clock.frame > 0 && clock.frame < 1
            ? t("Resume", "ચાલુ", "जारी रखें")
            : t("Play", "શરૂ", "चलाएँ")}
      </button>
      <button
        title={t("Next", "આગળ", "अगला")}
        onClick={() => clock.to(clock.frame + step)}
      >
        ›
      </button>
      <select
        aria-label={t("Speed", "ઝડપ", "गति")}
        value={clock.rate}
        onChange={(e) => clock.speed(+e.target.value)}
      >
        {[0.5, 1, 2, 5, 10].map((n) => (
          <option key={n} value={n}>
            {n}×
          </option>
        ))}
      </select>
      <input
        aria-label={t("Progress", "પ્રગતિ", "प्रगति")}
        type="range"
        min={0}
        max={1000}
        value={Math.round(clock.frame * 1000)}
        onChange={(e) => clock.to(+e.target.value / 1000)}
      />
    </div>
  );
}
export function Motion({
  route,
  move,
}: {
  route: Leg[];
  move: (p?: Point) => void;
}) {
  const total = route.reduce((a, b) => a + b.seconds, 0);
  const clock = useClock(Math.max(8000, total * 20));
  const t = useWords();
  useEffect(() => {
    move(clock.frame ? at(route, clock.frame) : undefined);
  }, [clock.frame]);
  useEffect(() => () => move(undefined), []);
  return (
    <div className="motion">
      <strong>
        {t("Movement preview", "ગતિ પૂર્વદર્શન", "गति पूर्वावलोकन")} ·{" "}
        {Math.round(clock.frame * 100)}%
      </strong>
      <div>
        {clock.frame === 1
          ? t(
              "Arrived · verify separately",
              "પહોંચ્યા · પુષ્ટિ અલગ કરો",
              "पहुँचे · अलग से पुष्टि करें",
            )
          : clock.frame * total < route[0].seconds
            ? t("To pickup", "બચાવ માટે", "पक्षी तक")
            : t("Collected → centre", "કેન્દ્ર તરફ", "केंद्र की ओर")}{" "}
        · ~{minutes(total * (1 - clock.frame))} min
      </div>
      <Transport clock={clock} />
    </div>
  );
}
