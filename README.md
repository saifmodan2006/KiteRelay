# KiteRelay

**Every report deserves a coordinated response.**

A simulated bird rescue desk for Uttarayan in Ahmedabad. Built by Saif Modan, Full Stack AI Engineer, Ahmedabad, Gujarat, for [AWS × WeMakeDevs Winter Hacks 2026](https://www.wemakedevs.org/aws/winter).

![A black kite above Ahmedabad and the interactive dispatch comparison](docs/home.png)

Start on **Home** to explore the demo. Try the nearest-first switch, follow a sample report with KR-101, or open the full lab to change availability.

![Nearest-first leaves the raptor waiting. KiteRelay routes the small bird to River and the raptor to Garden.](docs/lab.png)

A small bird can go to either centre. Only Garden accepts the raptor. Sending the small bird to the nearest centre uses the only specialist slot. KiteRelay compares the entire queue before anyone commits a reservation. Increase Garden’s capacity in **Dispatch lab** and watch both strategies tie.

[Jivdaya’s description of its Ahmedabad hospital and Uttarayan work](https://www.jivdayatrust.org/contact/) grounds the seasonal problem. KiteRelay explores the coordination step between reporting and hospital intake. Resource constraints, observations and names are synthetic. There is no affiliation, rescue service or live dispatch here. **Never enter personal details or real incidents.**

## Live Rescue Command Centre

This feature branch includes a [two-map comparison](http://127.0.0.1:4173/#Geographical%20lab), [77-second simulation](http://127.0.0.1:4173/#Simulation), [replay](http://127.0.0.1:4173/#Replay) and [operator desk](http://127.0.0.1:4173/#Operations). Use the [Windows or Linux setup](docs/zero-cost-setup.md) from this checkout.

![Two dispatch strategies in Ahmedabad](docs/geo/comparison.png)

On the installed Ahmedabad OSRM graph, nearest first assigns one bird over 5.57 km. KiteRelay assigns both over 20.36 km. With the Distance setting the corresponding straight-line estimates are 4.01 and 16.27 km. Compare B2, increase Garden capacity or close River. Edits in this lab leave the board alone. [Travel assumptions](docs/routing.md) explain why dashed routes can understate real journeys.

- [Command centre](docs/live-command-centre.md) · [Analytics](docs/geographical-analytics.md) · [Demo script](docs/simulation.md)
- [Renderer design](docs/map-architecture.md) · [Realtime updates](docs/realtime-updates.md) · [Offline operation](docs/offline-map.md)
- [Access limits](docs/privacy.md) · [Verification](docs/testing.md) · [Delivery report](docs/geospatial-report.md)

Map geometry and labels © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0. [Sources and reproduction](docs/geospatial-data.md). All operational data are fictional. Keep the console on loopback. Volunteers can explicitly share a short-lived approximate location. See [sign-in and consent](docs/privacy.md).

## AWS local and Catalyst simulator

Try the [public dispatch simulator](https://kiterelay-demo.onrender.com/) on Render. It runs the same synthetic React and FastAPI demo packaged for AppSail, using the [KiteRelay Docker image](https://hub.docker.com/r/modansaif/kiterelay-demo/tags). The free service sleeps between visits and can take a minute to wake. The [Catalyst Production simulator](https://kiterelay-demo-50049249740.catalystappsail.in/) opens the illustrated landing page. The [custom-domain rollout](docs/custom-domain.md) is pending billing verification.

The [architecture](docs/architecture.md) covers the rescue desk and simulator. Run [the SAM Local exercise](docs/aws-local.md) for a full DynamoDB report, planner decision and reservation verified by a Lambda invocation. See the [storage guarantees](docs/database.md), [security boundaries](docs/security.md) and [Winter Hacks submission kit](docs/hackathon.md).

## Volunteer phone

The [volunteer website](docs/mobile.md) offers a screen wake lock, automatic reconnection and timestamped last-known positions. Browser sharing is opt-in for up to one hour. Switching apps or locking the screen pauses browser GPS. The dispatcher sees an interruption alert until fresh GPS returns or the session ends.

For separate networks see [mobile-data tracking](docs/remote.md). The optional [Android Wi-Fi portal](docs/mobile.md) connects a volunteer to the laptop dispatcher over HTTPS. The launcher keeps the full board, API and database on loopback. Mobile access is off until explicitly started.

## Run locally

Use Docker Compose v2, Python 3.12 and Node 24. The browser and API run on the same origin through Vite. No AWS account or paid service is required.

~~~bash
# From the feature branch working directory
docker compose up -d
python -m venv .venv
# macOS/Linux
source .venv/bin/activate
# Windows PowerShell instead: .\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
npm ci
python -m api.accounts  # once per operating system user
python -m api.store
python -m uvicorn api.main:app --port 8043
~~~

In another terminal in the repository run `npm run dev` and open [localhost:5173](http://localhost:5173). For offline reloads use `npm run build` followed by `npm exec vite -- preview --host 127.0.0.1` and visit [127.0.0.1:4173](http://127.0.0.1:4173). Allow the first online visit to cache assets. Each origin has its own outbox. Stay on the same origin until pending submissions sync.

DynamoDB Local listens on 127.0.0.1:8042. A named volume persists the board. Stop with `docker compose down`. To rehearse on a clean board, set TABLE to a fresh name **before** initialization and serving, e.g. `$env:TABLE="Practice02"` in PowerShell. Sync the existing queue first. Settings in [.env.example](.env.example) are environment variables.

## Try it

1. Compare both plans. Disable Dev or close Garden. The preview never mutates the operational board.
2. In **Report a bird**, choose a language, use Garden East and submit “Caught in string” near the start of a fresh session. Save the reference. **Track** shows the timeline.
3. Sign in as admin with the generated credentials. In **Operations → Review**, compare reports. Merge the new one into KR-101 or keep both. In Active, select KR-101 and compare routes. Preview V1 / Garden to see which case would lose a slot. Confirm the V1 / River recommendation.
4. **Resources** shows a busy volunteer and one held slot. Use **Reconfirm demo availability** if the roster was untouched for an hour, or update resources individually. Return to Operations and accept, start transit and verify the displayed demo code. A rejected offer returns to the queue. A completed transfer occupies a slot until discharge.
5. Inspect **Activity** and **Evidence**. Refresh storage to read the committed revision from DynamoDB.

![Operations desk with case queue, selected route and coordinator actions](docs/geo/command.png)

<p><img src="docs/report-mobile.png" width="30%" alt="Mobile reporting form with language switcher"> <img src="docs/lab-mobile.png" width="30%" alt="Strategy comparison on a phone"> <img src="docs/operations-mobile.png" width="30%" alt="Mobile response workspace"></p>

## What changed in the benchmark?

Across 1,200 paired synthetic scenarios (7,600 incidents), the planner assigned **3,818** vs **3,744** nearest-first. It won 73 scenarios, tied 1,127 and lost none on count. Its mean route was longer in 55 scenarios. Both strategies recorded zero overbookings and zero double assignments. These results describe this generator alone.

| Workload | Nearest assigned | KiteRelay assigned | Mean km nearest / planned | Mean ms nearest / planned |
|---|---:|---:|---:|---:|
| Normal | 904 / 1,200 | 932 / 1,200 | 8.217 / 7.954 | 0.0887 / 0.2961 |
| Scarce | 1,337 / 2,400 | 1,381 / 2,400 | 8.711 / 7.422 | 0.1474 / 0.6252 |
| Overloaded | 1,503 / 4,000 | 1,505 / 4,000 | 8.991 / 6.465 | 0.2266 / 1.0246 |

Rounded. See [full measurements](src/results.json), [methodology and verification](docs/verification.md) and [the solver](api/planner.py).

## Engineering guide

- [Architecture, optimizer, API contracts, AWS preparation and limits](docs/engineering.md)
- [Tests, benchmarks and review](docs/verification.md)
- [Walkthrough, submission copy and interview guide](docs/demo.md)
- [Dependency decisions and acknowledgements](docs/credits.md) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)

OpenAI Codex assisted with research, design, code, testing, documentation and browser recording. Impeccable and UI/UX Pro Max informed the redesign. OpenAI ImageGen created the landing illustration. Dispatch decisions use deterministic code. Cloud deployment and event submission are separate steps.
