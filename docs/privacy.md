# Access and privacy

Use fictional data only. Sign out before handing over a shared browser. Use separate browser profiles for simultaneous roles. Keep the full app and data services on loopback. Only the separate [Android volunteer portal](mobile.md) supports a private Wi-Fi address. The optional [internet relay](remote.md) uses a separate volunteer gateway. Never expose the Vite proxy through a tunnel or public reverse proxy.

Reporting accepts a fictional pin rounded to three decimal places. Tracking uses a reference and returns category, status, creation time, optional parent, reduced events and coordinates rounded to two places. It omits descriptions, volunteer coordinates, codes and the board. References can be guessed and rounding alone cannot guarantee anonymity. Heatmaps, replay, resource edits and operational actions belong to the trusted console. Replay omits codes, images, text descriptions and duplicate comparisons. CSV aggregates by area.

## Local accounts

Run `python -m api.accounts` once from the activated environment. It refuses to overwrite an existing account file. Open [Operations](http://127.0.0.1:4173/#Operations) with the generated username and password. Windows stores the initial plaintext handoff in `%LOCALAPPDATA%/KiteRelay/first-login.txt`. Linux uses `~/.local/share/KiteRelay/first-login.txt`. Move passwords into your password manager and remove the handoff. Protect that directory and never commit it. The API reads salted scrypt hashes from accounts.json. For a local reset, stop the API, move the existing files into protected storage, provision fresh accounts and restart. This rotates all four passwords.

| Account | Access |
|---|---|
| Guest | Report, track by reference and experiment with public simulations |
| asha or dev | Own V1 or V2 assignment, accept, reject, start transit and optional GPS |
| dispatcher | Operational board, previews, assignment, review, handover and private replay |
| admin | Dispatcher permissions plus resource changes, reconfirmation and discharge |

The API checks the volunteer assignment and board revision before a transition. Peer, host and supplied origin must be local. Login limits attempts to six per minute per account. A random HttpOnly cookie scoped to /api uses SameSite Strict and expires after eight hours. Sign-out or restarting the single API process invalidates the session. Keep the loopback host free of untrusted software. Local HTTP cookies lack transport encryption. Production requires independent identity management and HTTPS. The SAM template requires signed API calls and the remote operator check uses OPERATOR_ARN. Local sessions and GPS are unavailable in Lambda.

## Location controls

The [Android companion](android.md) uses an explicit, time-limited opt-in. Its notification stays visible while sharing, including when the screen locks. Stop using the notification or app. An Android consent token expires within one hour. A fix expires at the earlier of its ordinary deadline and the session cutoff. Browser and native sign-ins are independent. Signing out of another client does not stop an active phone shift.

The citizen Locate control suggests an area from a single reading. For volunteer updates, sign in as asha or dev, check the consent box, press Start sharing and grant browser permission. The [browser watch](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition) runs only on the field screen. Stop sharing withdraws consent. A web grant lasts at most one hour in the current page. Hiding the tab or losing connectivity pauses collection. While that same consent is valid, a visible, connected page requests a fresh reading automatically. No coordinates are queued for upload. Stop sharing, signing out, leaving the field view, reloading, permission withdrawal or expiry ends sharing. If offline, the page retries withdrawal when the connection returns. A network outage can delay removal until the fix expires.

The dispatcher sees an in-app interruption alert on a pause signal or after a silent gap of 35 seconds (65% of the fix lifetime if shorter). Until expiry the last known position is labelled with its IST timestamp. The planner skips interrupted volunteers. A fresh update clears the warning. A stopped session removes its location without retaining a trail.

The browser rounds coordinates to three decimal places before sending and limits updates to one per five seconds. The API checks the session, consent token, age, global coordinate bounds and reported accuracy of at most 250 m. Dispatchers and admins see the latest rounded fix. The server keeps it in memory for 60 seconds by default, configurable with GPS_TTL from 15 to 120 seconds. If interrupted, the marker disappears at expiry. A stopped session returns to the fictional roster. GPS never updates the persisted roster, public tracker or replay. Out-of-area fixes appear only for tracking and are excluded from new assignments and routing. Local routing from a GPS origin uses only uncached loopback OSRM or estimates. Accuracy is device reported and rounding cannot guarantee anonymity.

IndexedDB holds pending reports. Session storage holds drafts. Use a test profile and clear site data only after sync. Before public use require authenticated roles, object-level grants, private tracking tokens, audit review, retention rules, rate limits and deployed privacy testing.
