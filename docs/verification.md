# Verification and benchmark

For the current feature branch see [geographical test results](testing.md). This page records the original benchmark and checks.

Verified locally on Windows, Intel Core i7-8665U, Python 3.12 and Node 24.21.0. [Hosted Ubuntu CI](https://github.com/saifmodan2006/KiteRelay/actions/runs/50606707970) passed for commit a2eda8f. Local development used the pinned amazon/dynamodb-local image, a persistent volume and port 8042. CI used Compose. The demo API starts on 8043. Tests use isolated tables. An abruptly killed test server may leave a BrowserTest-prefixed local table.

## Repeat the checks

Start the database and activate the environment as in the README. Run from the repository root.

~~~bash
ruff check api tests benchmark.py stage.py
npm run lint
python stage.py
cfn-lint template.yaml
python -m pytest -q
npm run build
npx playwright install chromium --only-shell
npm test
~~~

On a clean Linux machine add --with-deps to browser installation. Ports 8045 and 4181 must be free. Set SHOTS=1 when intentionally updating the eight screenshots. Tests use a Chromium browser and CSS viewports. They do not emulate native phones, Safari or assistive devices.

- Nine pytest cases passed. Includes 100 small workloads compared to exhaustive enumeration of feasible option combinations, an isolated route preview with no committed write, stale availability, simultaneous requests, command-key reuse, two competing last-slot bookings, rejected invalid transitions, atomic handover and Lambda HTTP API v2 invocation. Mangum produced event-loop deprecation warnings. No live cloud call was involved.
- Five Playwright flows passed. The first exercises lab changes and keyboard focus, checks horizontal overflow on eight screens at 320×568, 360×800, 390×844, 412×915, 768×1024, 1366×768 and 1920×1080, and runs axe WCAG 2.0/2.1 A and AA tags at 390 and 1366 widths. No violations were returned in those scans. The second covers human duplicate review through discharge, including rejection, override, requeue and a wrong code. The third submits Gujarati offline and interrupts the Hindi POST after the server succeeds, asserts matching keys and counts one stored incident. The fourth reloads the cached shell while offline and confirms pending data survives. The fifth checks search, filters, observation shortcuts and reference copying.
- TypeScript, Vite production build, Prettier, Ruff and cfn-lint passed. SAM CLI and a cloud deployment were not exercised. Local API checks used Boto3 and DynamoDB Local. The template's signed cloud path needs separate verification.
- Lighthouse 13.9.1 mobile on the production homepage at http://127.0.0.1:4173/ measured 97 performance, 100 accessibility and 100 best practices. FCP 0.76 s, LCP 1.51 s, total blocking time 206 ms and CLS 0.00046. An earlier run during screen recording scored 77 for performance. The new mobile asset is 68 KB versus 344 KB on desktop. Recording load also differed between runs. Local scores vary by device and network. Compact [audit summary](lighthouse.json).

~~~bash
npm exec vite -- preview --host 127.0.0.1
# separate terminal
npx lighthouse@13.9.1 http://127.0.0.1:4173/ --chrome-flags="--headless" --only-categories=performance,accessibility,best-practices
~~~

## Workload and interpretation

Run `python benchmark.py` to print JSON. To replace the snapshot run `python benchmark.py > src/results.json` in a UTF-8 shell, then format and rebuild. Seed 2026 controls inputs. Timing varies. The normal, scarce and overloaded batches each have 400 independent scenarios with 3, 6 and 10 ordered cases respectively, six volunteers and three centres. Locations are uniform integer pairs from 0 to 10. Birds have equal category probability. Resources sample the two capability profiles equally. Each has a 12% offline probability and 10% stale probability. Each centre starts with three slots less zero or one occupied and zero or one reserved, sampled independently. Scarcity is relative to workload.

Both planners see the identical snapshot without mutations. Timing alternates execution order, uses perf_counter_ns, and includes feasibility checks, alternative generation and explanations. Excludes network, DB, rendering and input generation. Each selected edge is checked for compatibility. Excess simultaneous volunteer uses and slots are counted. Mean distance divides summed leg cost by assigned cases. Waiting counts and assignment rates use all reports. The solver gained 28, 44 and 2 assignments respectively. It used more time on average in all groups. Overload often exhausted both strategies. No outcome label, real route, injury severity, arrival stream or delayed volunteer response enters this static experiment.

## Five review questions

| Perspective | Review and response | Remaining risk |
|---|---|---|
| Design | Repositioned overlapping mobile pins, grouped repeated locations and wrapped long table names. | No field usability study or professional translation review. |
| Engineering | Tested replay after commit, stale revisions and offline reload. Guarded the UI while saving. | Single-board contention, client storage eviction and retention limits. |
| AWS | Inspected a consistent read, tested transactions and a Lambda event, linted IAM-protected SAM. | No hosted verification or load test. |
| Judging | Start with a visible counterexample, show a tie, prove recovery and show AWS in the recording. | Eligibility, upload and final submission remain owner tasks. |
| Interview | Compare exact residual optimization against exhaustive search and a reproducible greedy baseline. | Real urgency and centre-specific volunteer constraints would change the model. |
