# Verification on 20 December 2026

Windows, Intel Core i7-8665U, Python 3.12.10, Node 24.21.0, Vite 8.4.4, Chromium 161.0.8219.4. Use the [setup](zero-cost-setup.md) and activate the virtual environment on PATH. Tests require the local database on 8042. Tests create isolated tables. Do not set AWS_LAMBDA_FUNCTION_NAME.

~~~sh
npm ci
npx playwright install chromium
npm run lint
npm run build
npm test
python -m pytest
ruff check api tests tools
ruff format --check api tests tools
python benchmark.py
python -m tools.performance
python stage.py
cfn-lint template.yaml
docker compose --profile routing config --quiet
~~~

With the Python environment active and preview running, use node tools/browser-perf.mjs. For the isolated capture use npx playwright test -c command.config.ts. See [demo](simulation.md).

## Remote access

The mobile browser test moves from Ahmedabad to Mumbai and checks the world view and withdrawal. Backend tests exercise worldwide fixes, planner exclusion and volunteer login through the HTTPS forwarding boundary. A local stand-in checks the connector lifecycle using a real loopback socket. No public link, AWS endpoint or cellular handset was used.

## Catalyst simulator candidate

`npm run build:catalyst` and `npx playwright test -c catalyst.config.ts` run separately from the rescue desk. The two local browser tests cover the same-origin solver, estimated routes, API isolation, oversized input handling, map attribution, mobile deep links, language selection and an offline reload of the synthetic preset. The [Render preview](https://kiterelay-demo.onrender.com/) also passed the public health and navigation checks. Its synthetic fixture assigned one case with nearest-first and two with KiteRelay, with estimated routes. A rescue command returned HTTP 405. A browser smoke test on the default Catalyst Production URL loaded the illustrated landing page and returned the expected route comparison. The custom hostname and physical handsets still require verification. See [deployment status](deployment-catalyst.md).

## Website GPS

The web tests cover consent, wake-lock controls, loss of visibility, interrupted uploads, timestamped last-known readings, fresh fixes after reconnecting, offline withdrawal, permission loss, expiry and dispatcher status. They use Chromium with simulated positions, controlled visibility and network events, a clock for expiry and wake-lock substitutes for forced release and unsupported browsers. API tests verify ordering of pause events and samples, stale coordinate removal, routing exclusions and server-side expiry.

## Android volunteer tests

The optional [Android emulator exercise](android.md) uses an isolated database, temporary credentials, the real HTTPS gateway and injected GPS positions. It runs separately from Pytest and Playwright.

[Wi-Fi test configuration](mobile.md) covers certificate validation, access restrictions and live position updates using simulated GPS. The mobile service uses a separate HTTPS port from the laptop. Do not expose the development server.

## Results

- Original baseline passed 9 Python tests and 5 Playwright tests. The routing, access and mobile suite runs 27 Python tests and 16 Playwright tests. Set OSRM_URL as described in [setup](zero-cost-setup.md) for real road assertions. Leave it unset to exercise fallback. Test accounts and tables are isolated. Browser tests use simulated GPS and check withdrawal, offline consent reset and Gujarati and Hindi layouts from 320 to 1440 pixels. One additional recording test passed on the capture build. No skipped tests. The original scenario results matched all non-timing fields of src/results.json after regeneration.
- Python covers the original assignment and capacity races, duplicate retries, invalid transitions, handover, discharge, stale resources, Lambda adapter and exhaustive optimization. Added tests cover coordinates, fallback, rejected geometry, simulated OSRM responses, event delivery, origin rejection, private data filtering, scenario isolation, pack regeneration, replay and exhaustive distance/time objectives with and without priority.
- Browser coverage includes keyboard focus, synthetic lab controls, citizen reporting, stale retry and lost reply, bilingual outbox recovery, reload without connectivity, filters, tracking, capacity workflow, synchronized maps, edits, replay at 10×, map selection across windows, aggregate CSV download, engine switch, measurement, device-area lookup with simulated permission, context fallback and a failed base fetch. A playback timing regression was fixed by clamping elapsed frame time to zero.
- Widths in the original layout suite were 320, 360, 390, 412, 768, 1024, 1366, 1440 and 1920 CSS pixels. axe checks at 390 and 1366 on the original screens plus a wide comparison passed their configured tags. This does not certify every panel, dark theme, translation, screen reader or physical device.
- npm ci, Prettier, TypeScript, production build, Ruff, staging, Compose config and template lint passed. npm reported zero vulnerabilities on install. Vite warns about large chunks and Lucide client directives. Two Python warnings concern the Starlette httpx test client and Mangum event-loop access.
- Lighthouse 13.9.1 on local production Home scored 93 performance, 100 accessibility and 100 best practices. LCP was 1.6 s. One lab run, before final minor dashboard updates. No score claimed for operator views.

## Measured stress runs

Seed 2026. Python uses 50 compatible volunteers and 20 centres, four slots each. Measurements include all alternative pairs. In-memory only. No persistence, OSRM or network time. The same 1,000-report case initially took 20.82 s with queue relaxation before caching leg costs and indexing the residual graph. Runs varied with local load.

| Incidents | Legs | Haversine matrix ms | Plan ms | Assigned |
|---:|---:|---:|---:|---:|
| 10 | 700 | 2.66 | 11.46 | 10 |
| 100 | 7,000 | 38.69 | 504.50 | 50 |
| 500 | 35,000 | 274.12 | 3,321.74 | 50 |
| 1,000 | 70,000 | 409.12 | 6,920.43 | 50 |

Browser fixtures intercept the board response with generated points, 50 volunteers and 20 centres, excluding solver work. Local headless Chromium with software WebGL, service worker blocked, 1440 × 960. Home hero visible at 219 ms. Canvas, first marker DOM and map idle times are cumulative from navigation. Interaction includes Playwright click and two animation frames. Filtering includes 125 ms debounce. Heap is the sampled main-page JS value after filtering, excluding worker and GPU allocations. Single observations, not peak memory or percentiles.

| Incidents | Canvas ms | Markers ms | Idle ms | Zoom ms | Filter ms | JS MiB |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 553 | 573 | 1244 | 159 | 241 | 22.9 |
| 100 | 670 | 697 | 1460 | 165 | 294 | 26.5 |
| 500 | 852 | 907 | 1911 | 227 | 422 | 19.8 |
| 1,000 | 970 | 1002 | 1696 | 477 | 784 | 29.1 |

## Bundle and offline limits

Vite reports entry 370.35 kB (119.85 gzip), MapLibre adapter 990.69 (263.00), worker 505.96 raw, Leaflet 149.86 (43.85), command views 26.62 (9.45), studio 15.03 (6.01), map controller 12.15 (5.23). Local GeoJSON 1,513,833 bytes and generated presets 87,639 bytes. Service worker precaching trades network transfer on first install for offline availability. It does not make private state available after a disconnected reload. The 1,000-case measurement is neither a storage guarantee nor a production throughput test.
