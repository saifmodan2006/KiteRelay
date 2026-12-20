import { useEffect, useRef, useState } from "react";
import { api, stamp } from "../model";
import { useText } from "../translate";

type Grant = {
  consent: string;
  until: number;
  ttl: number;
  pauseAfter: number;
};
type Sample = {
  time: number;
  rounded: string;
  accuracy: number;
  expires: number;
};

function useScreenLock(enabled: boolean) {
  const [state, set] = useState("Screen wake lock off");
  const [retry, again] = useState(0);
  useEffect(() => {
    if (!enabled) {
      set("Screen wake lock off");
      return;
    }
    let live = true;
    let lock: WakeLockSentinel | undefined;
    async function acquire() {
      if (!navigator.wakeLock) {
        set("Screen wake lock unavailable");
        return;
      }
      set("Requesting screen wake lock…");
      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (!live) {
          await sentinel.release();
          return;
        }
        lock = sentinel;
        set(lock.released ? "Screen wake lock released" : "Screen kept awake");
        lock.addEventListener(
          "release",
          () => {
            if (live) set("Screen wake lock released");
          },
          { once: true },
        );
      } catch {
        if (live) set("Screen wake lock unavailable");
      }
    }
    void acquire();
    return () => {
      live = false;
      void lock?.release().catch(() => {});
    };
  }, [enabled, retry]);
  return { state, retry: () => again((x) => x + 1) };
}

// A lost connection can prevent withdrawal. Retry only the stop token, never a position.
function withdraw(g: Grant) {
  let timer = 0;
  let attempts = 0;
  const done = () => {
    window.clearTimeout(timer);
    window.removeEventListener("online", send);
  };
  async function send() {
    done();
    if (Date.now() >= g.until * 1000) return;
    try {
      const res = await fetch("/api/stop", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: g.consent }),
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok || res.status === 403) return;
    } catch {}
    if (++attempts < 6) {
      window.addEventListener("online", send, { once: true });
      if (navigator.onLine) timer = window.setTimeout(send, 5000);
      else timer = window.setTimeout(done, 120000);
    }
  }
  void send();
}

export function WebTracking({ connected }: { connected: boolean }) {
  const tx = useText();
  const [consent, check] = useState(false),
    [pending, wait] = useState(false);
  const [grant, setGrant] = useState<Grant>(),
    [sample, last] = useState<Sample>();
  const [visible, show] = useState(document.visibilityState === "visible");
  const [permission, permit] = useState("prompt"),
    [warning, warn] = useState("");
  const [now, tick] = useState(Date.now()),
    [awake, keep] = useState(true);
  const key = useRef<Grant | undefined>(undefined),
    epoch = useRef(0),
    seq = useRef(0),
    sent = useRef(0);
  const started = useRef(0),
    lastSeen = useRef(0);
  const enabled = !!grant && visible && connected && now < grant.until * 1000;
  const wake = useScreenLock(enabled && awake);

  function stop(reason = "") {
    epoch.current++;
    const g = key.current;
    key.current = undefined;
    if (g) withdraw(g);
    check(false);
    wait(false);
    setGrant(undefined);
    last(undefined);
    warn(reason);
  }
  async function start() {
    if (!consent || pending || grant || !connected || !visible) return;
    if (!navigator.geolocation) {
      warn("GPS unavailable");
      return;
    }
    const n = ++epoch.current;
    wait(true);
    warn("");
    check(false);
    try {
      const g = await api<Grant>("consent", { web: true });
      if (n !== epoch.current || !g.until || !g.pauseAfter) {
        withdraw(g);
        if (n === epoch.current)
          stop("Sharing unavailable. Check other sessions.");
        return;
      }
      key.current = g;
      seq.current = 0;
      sent.current = 0;
      lastSeen.current = 0;
      started.current = Date.now();
      tick(Date.now());
      setGrant(g);
      wait(false);
    } catch {
      if (n === epoch.current)
        stop("Sharing unavailable. Check other sessions.");
    }
  }

  useEffect(() => {
    let p: PermissionStatus | undefined,
      live = true;
    const revoke = () => stop();
    const change = () => {
      tick(Date.now());
      show(document.visibilityState === "visible");
    };
    const update = () => {
      if (!p) return;
      permit(p.state);
      if (
        p.state === "denied" ||
        (p.state === "prompt" && key.current && sent.current > 0)
      )
        stop("Location permission withdrawn. Sharing stopped.");
    };
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((s) => {
        if (!live) return;
        p = s;
        p.addEventListener("change", update);
        update();
      })
      .catch(() => {});
    document.addEventListener("visibilitychange", change);
    for (const event of ["pagehide", "kr-expired", "kr-logout"])
      window.addEventListener(event, revoke);
    return () => {
      live = false;
      p?.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", change);
      for (const event of ["pagehide", "kr-expired", "kr-logout"])
        window.removeEventListener(event, revoke);
      stop();
    };
  }, []);
  useEffect(() => {
    if (!grant) return;
    const clock = () => {
      tick(Date.now());
      last((old) =>
        old && old.expires * 1000 <= Date.now() ? undefined : old,
      );
      if (key.current === grant && Date.now() >= grant.until * 1000)
        stop("Consent expired. Start again to share.");
    };
    clock();
    const timer = setInterval(clock, 1000);
    return () => clearInterval(timer);
  }, [grant, visible]);

  useEffect(() => {
    if (!grant || grant !== key.current) return;
    const g = grant;
    let live = true,
      sending = false,
      watch: number | undefined;
    const current = () =>
      live && key.current === g && Date.now() < g.until * 1000;
    const available = () =>
      current() && navigator.onLine && document.visibilityState === "visible";
    function pause() {
      if (!current() || !navigator.onLine) return;
      void fetch("/api/pause", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: g.consent, seq: ++seq.current }),
      }).catch(() => {});
    }
    if (!enabled) {
      pause();
      return;
    }
    warn(sent.current ? "Waiting to reconnect with a fresh reading…" : "");
    let lastTry = 0;
    const interval = Math.min(15000, g.ttl * 400);
    const options = {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: Math.min(12000, interval - 500),
    };
    const fail = (error: GeolocationPositionError) => {
      if (!current()) return;
      if (error.code === error.PERMISSION_DENIED)
        stop("Location permission withdrawn. Sharing stopped.");
      else warn("GPS interrupted. Retrying…");
    };
    async function submit(pos: GeolocationPosition) {
      const time = Date.now();
      if (
        !available() ||
        sending ||
        time - sent.current < 5000 ||
        time - lastTry < 4000
      )
        return;
      const { longitude, latitude, accuracy } = pos.coords;
      if (!Number.isFinite(accuracy) || accuracy > 250 || accuracy <= 0) {
        warn("Waiting for better accuracy. Enable precise location.");
        return;
      }
      if (
        pos.timestamp <= lastSeen.current ||
        time - pos.timestamp >= g.pauseAfter * 1000 ||
        pos.timestamp > time + 5000
      )
        return;
      lastSeen.current = pos.timestamp;
      lastTry = time;
      sending = true;
      try {
        const res = await fetch("/api/position", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(9000),
          body: JSON.stringify({
            consent: g.consent,
            seq: ++seq.current,
            geo: [+longitude.toFixed(3), +latitude.toFixed(3)],
            accuracy,
            timestamp: pos.timestamp / 1000,
          }),
        });
        if (!current()) return;
        if ([401, 403].includes(res.status)) {
          stop("Consent expired. Start again to share.");
          return;
        }
        if (!res.ok) throw Error();
        const { expires } = await res.json();
        if (!available()) return;
        sent.current = time;
        warn("");
        last({
          time: pos.timestamp / 1000,
          rounded: latitude.toFixed(3) + ", " + longitude.toFixed(3),
          accuracy,
          expires,
        });
      } catch {
        if (current()) {
          warn("Upload interrupted. Retrying with a fresh reading…");
          pause();
        }
      } finally {
        sending = false;
      }
    }
    function locate() {
      if (!available() || sending || Date.now() - sent.current < interval - 500)
        return;
      try {
        navigator.geolocation.getCurrentPosition(submit, fail, options);
      } catch {
        warn("GPS interrupted. Retrying…");
      }
    }
    // Reacquire only after the previous upload's minimum interval. Discard cached fixes.
    const resume = window.setTimeout(
      () => {
        try {
          if (available())
            watch = navigator.geolocation.watchPosition(submit, fail, options);
        } catch {
          warn("GPS interrupted. Retrying…");
        }
      },
      Math.max(0, sent.current + 5100 - Date.now()),
    );
    const timer = window.setInterval(locate, interval);
    return () => {
      live = false;
      window.clearTimeout(resume);
      window.clearInterval(timer);
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
    };
  }, [grant, enabled]);

  const fresh = sample && sample.expires * 1000 > now;
  const late =
    grant &&
    now - (sample ? sample.time * 1000 : started.current) >=
      grant.pauseAfter * 1000;
  const message = !grant
    ? warning
    : !connected
      ? "Offline. Sharing paused. Reconnecting…"
      : !visible
        ? "Page hidden. Sharing paused."
        : warning || (late ? "GPS interrupted. Retrying…" : "");
  const stale = !!message || !!late;
  return (
    <div className="webTracking">
      <p>
        {tx("Permission")} ·{" "}
        {tx(
          permission === "granted"
            ? "Granted"
            : permission === "denied"
              ? "Denied"
              : "Ask",
        )}
      </p>
      {!grant && !pending && (
        <>
          <p>
            {tx(
              "For up to one hour, this page will keep the screen awake if supported and automatically resume with fresh GPS when visible and connected. Leaving the page ends sharing.",
            )}
          </p>
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => check(e.target.checked)}
            />
            {tx("I consent to sharing my approximate location")}
          </label>
          <button disabled={!consent || !connected || !visible} onClick={start}>
            {tx("Start sharing")}
          </button>
        </>
      )}
      {(pending || grant) && (
        <>
          <strong className="sharing" role="status">
            {tx(
              pending
                ? "Connecting…"
                : stale
                  ? "Tracking interrupted"
                  : fresh
                    ? "Location sharing on"
                    : "Waiting for a fresh fix",
            )}
          </strong>
          {grant && (
            <>
              <div className="gpsReadout">
                {fresh ? (
                  <>
                    <b>
                      {tx(stale ? "Last known" : "Last update")} ·{" "}
                      <time
                        dateTime={new Date(sample.time * 1000).toISOString()}
                      >
                        {stamp(sample.time)} IST
                      </time>
                    </b>
                    <span>
                      GPS ±{Math.ceil(sample.accuracy)} m · {sample.rounded}
                    </span>
                  </>
                ) : (
                  <span>
                    {tx(
                      sent.current
                        ? "Last location expired"
                        : "Waiting for a fresh fix",
                    )}
                  </span>
                )}
                <small>
                  {tx("Consent ends")} · {stamp(grant.until)} IST
                </small>
              </div>
              <p role="status">{tx(wake.state)}</p>
              <button aria-pressed={awake} onClick={() => keep(!awake)}>
                {tx(awake ? "Turn off wake lock" : "Keep screen awake")}
              </button>
              {enabled &&
                awake &&
                wake.state !== "Screen kept awake" &&
                wake.state !== "Requesting screen wake lock…" && (
                  <button onClick={wake.retry}>{tx("Retry wake lock")}</button>
                )}
            </>
          )}
          <button className="primary" onClick={() => stop()}>
            {tx("Stop sharing")}
          </button>
        </>
      )}
      {message && (
        <p className="gpsWarning" role="alert">
          {tx(message)}
        </p>
      )}
    </div>
  );
}
