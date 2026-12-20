# KiteRelay geospatial delivery

**Local demonstration build · 20 December 2026 · Saif Modan**

Open [Compare routes](http://127.0.0.1:4173/#Geographical%20lab). Choose B2 on either map. In the default synthetic case nearest-first gives B1 the one specialist slot. KiteRelay assigns B1 to River and B2 to Garden. Both strategies respect capacity. The installed OSRM graph returned road geometry for all eight legs. Total driving distance increases from 5.57 km for one case to 20.36 km for two. Select Distance to reproduce the 4.01 km and 16.27 km straight-line estimates. The calculation is reproducible through the scenario endpoint and bundled solver output.

## Start and demonstrate

[Exact PowerShell and Linux commands](zero-cost-setup.md) include offline restart, environment, recovery and rollback. Production preview runs at http://127.0.0.1:4173 with the API on 8043 and DynamoDB Local on 8042. Development runs on localhost:5173. These origins have separate browser storage. The existing local table retained revision 0 with two reports and no holds or occupied slots. The seeded roster aged beyond an hour. Review it and use Reconfirm demo availability in Operations before trying assignments. The lab and recording are independent.

Run Rescue Simulation starts the 77-second walkthrough. The [90-second script and instructions](simulation.md) accompany KiteRelay-Command.mp4 in the repository root, H.264, 1440 × 1060, exactly 90 seconds, 5,990,392 bytes, captioned without narration. The MP4 and raw WebM remain local per the repository ignore rules. Existing videos were preserved. Screenshots and captions are versioned. Evidence was captured against an isolated board before final small dashboard and performance changes.

## Acceptance findings

| Area | Verified behavior | Boundaries |
|---|---|---|
| Existing experience | Home, original lab, activity, evidence, reporting, tracking, operator actions and outbox tests pass | Original benchmark remains Cartesian |
| Hybrid maps | Shared [architecture](map-architecture.md), local Ahmedabad features, markers, clusters, overlays, search, fit, measurement, theme and mobile controls | Direct Leaflet adapter instead of a second React wrapper. Incomplete place coverage and no authoritative ward boundaries |
| Citizen | Leaflet, pin adjustment, coordinates, GPS area suggestion, confirmation, priority and offline receipts | Demo only. No raw volunteer tracking |
| Operations | Queue and markers, KPIs, resource inspection, committed-event notifications, route previews, reservations, release and verification | Local authenticated console. Alerts are transient. No push service |
| Costs | [Distance, time, priority and road providers](routing.md), exact integral flow, comparisons and counterfactuals | Local Ahmedabad driving graph tested. Invalid or missing routes use estimates. No traffic model |
| Synchronization | Socket revision notifications, reconciliation, polling fallback and second-window reporting | Local process checks storage periodically. No managed socket deployment |
| Analytics | [Density, area summaries, response percentiles, resource history, CSV, coverage and relocation](geographical-analytics.md) | Approximate grid and first retained assignment delay. Moving a marker in coverage is a preview |
| Simulation | Ten presets, editable resources, synchronized comparisons, motion controls, generated handovers, read-only demo and operational replay | Demo outage presets illustrate fallback. Real disconnection was tested separately. Interpolation is synthetic |
| Offline | Local app works without external internet after installation. Cached reports, retry and offline lab playback passed | Solver edits need the local API. No persistent private board cache |
| Accessibility | Tested responsive widths, focus and automated contrast/name checks. English, Gujarati and Hindi citizen flows and translated map controls. Light and dark controls | Gujarati and Hindi layouts tested across nine screens at four widths. Names, identifiers and user content are preserved. No native-speaker or physical-device audit |
| Privacy | [Redacted tracking, replay and loopback restrictions](privacy.md) | Local admin, dispatcher and assignment-scoped volunteer accounts. Consent, rounded updates and withdrawal tested with browser-simulated GPS |
| AWS and cost | Local DynamoDB, IAM-protected SAM template, Lambda adapter test, staging and lint retained. No cloud actions or charges | No deployment, cloud integration test or paid infrastructure. OSRM runs locally. Remote tiles were not tested |

## Engineering changes

- Backend commit **126867b** adds api/geo.py and changes api/domain.py, main.py, planner.py and store.py. Schema 2 adds optional WGS84 positions, priority, revision event IDs and rolling redacted snapshots. [Delivery details](realtime-updates.md) cover conditional writes, preserved UUID receipts and old data. Existing records gain display anchors at read time. No migration or new table is needed.
- Client commit **dbd8443** adds src/geo core, render, leaf, gl, Map, Desk, Motion, Picker, Studio, live, analysis, locale, styles and places. Changes cover React navigation, Home, Lab, Citizen, Operations, model, manifest, offline worker, Vite proxy, package files and notices.
- Assets include public/ahmedabad.geojson and scenarios.json. [Source queries and attribution](geospatial-data.md) document the ODbL data. tools/extract.py, scenes.py, performance.py and browser-perf.mjs cover reproducibility. Tests include test_api.py, test_geo.py, flow.spec.ts and geo.spec.ts. Compose gains an optional routing profile. Documentation and media include README, docs, tests/command.spec.ts, command.config.ts, tools/render_demo.py and geo-demo.srt.
- Added runtime packages include Leaflet 1.9.4 (BSD-2-Clause), MapLibre GL JS 6.23.0 (BSD-3-Clause), Turf along and distance 7.5.1 (MIT), local websockets 17.4 (BSD-3-Clause) and HTTPX 0.29.0 (BSD-3-Clause) with HTTP transport dependencies. Leaflet and GeoJSON type definitions are MIT. See public/notices.txt and lock files. No commercial services required.
- Branch **feature/geospatial-live-rescue-command-centre** starts at 6bab972. Use git log --oneline 6bab972..HEAD and git diff --name-status 6bab972..HEAD for the exact final commit and file inventory. All changes are local. No merge, push or deployment.

## Validation and readiness

[Full validation, measured timings, environment and bundle sizes](testing.md). 20 Python tests and 12 Playwright tests passed with OSRM. Three API checks and a browser route comparison passed again without OSRM. The separate recording predates local authentication. The 1,200 original paired workloads reproduced every non-timing field. At 1,000 incidents the measured plan took 6.92 s and the latest synthetic UI check filtered in 876 ms. Both need further work before high-volume use. No full-scale storage or sustained load test was performed.

**Hackathon** — ready for a supervised local walkthrough with the installed assets. Start with the two-map difference, then show a handover, offline retry and replay. **Production** — unsuitable for emergency operations. Priorities are production identity management, privacy review, verified partner data and routing, durable event storage beyond a single board, operational monitoring, load testing, native-language review and field validation.

## Captured evidence

[Command centre](geo/command.png) · [Ahmedabad and routes](geo/routes.png) · [Incident selection](geo/selection.png) · [Reporting](geo/citizen.png) · [Movement](geo/movement.png) · [Capacity](geo/capacity.png) · [Heatmap](geo/heatmap.png) · [Coverage](geo/coverage.png) · [Comparison](geo/comparison.png) · [Replay](geo/replay.png) · [Mobile](geo/mobile.png) · [Offline](geo/offline.png) · [Simulation](geo/simulation.png)
