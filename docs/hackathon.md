# Winter Hacks submission draft

**KiteRelay | Saving a specialist treatment slot during Uttarayan**

During Ahmedabad’s winter kite festival, multiple injured birds can need care at the same time. KiteRelay helps citizens report and track synthetic incidents, dispatchers review duplicates and allocate teams, volunteers accept transfers, and treatment centres verify handover. When a small bird can go to either centre but a raptor needs the only specialist slot, nearest-first can leave the raptor waiting. KiteRelay maximizes feasible assignments before minimizing route cost.

React and FastAPI provide the multilingual desk, map, playback and offline outbox. Boto3 and DynamoDB Local provide conditional transactions and idempotent retries. AWS SAM Local exercises the packaged Mangum Lambda handler. The [public Render demo](https://kiterelay-demo.onrender.com/) exposes the synthetic route comparison, guided simulation and replay. The same simulator is available on [Catalyst Production](https://kiterelay-demo-50049249740.catalystappsail.in/). The custom domain is pending billing verification.

In 1,200 reproducible synthetic scenarios, KiteRelay assigned 3,818 of 7,600 cases, compared with 3,744 for nearest-first, with 73 wins and 1,127 ties on assignment count. Both implementations recorded zero overbookings and zero double assignments in these runs. A real rescue rollout would require durable hosted authorization, privacy review and verification with partner centres. See [results and methodology](../README.md#what-changed-in-the-benchmark) and [source repository](https://github.com/saifmodan2006/KiteRelay).

OpenAI Codex assisted with implementation, research, testing, documentation and demo preparation. Impeccable and UI/UX Pro Max informed design review. OpenAI ImageGen created the landing illustration. Maps are credited to [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). See the [project license](../LICENSE) and [third-party notices](../public/notices.txt).

## 2:30 recording script

| Time | Narration and screen action |
| --- | --- |
| 0:00–0:15 | Open Home. “During Ahmedabad’s winter kite festival, several injured birds can need treatment at once. KiteRelay is a synthetic rescue desk for the volunteers and centres coordinating that response.” |
| 0:15–0:35 | Open the dispatch lab. “Only Garden can accept a raptor. Nearest-first fills its specialist slot with a small bird. KiteRelay sends the small bird to River and keeps Garden available for the raptor.” |
| 0:35–0:55 | Switch to Gujarati, queue a synthetic report offline, then reconnect. “The report stays in the browser after a reload. A retry reuses the request ID, and the dispatch desk shows related reports for human review.” |
| 0:55–1:20 | Review the duplicate, open the recommended route and confirm an assignment. “The planner considers volunteer skills, centre capacity and route cost. Confirming a case reserves the volunteer and treatment slot together.” |
| 1:20–1:40 | Open the volunteer portal using simulated GPS. Accept, show the position and sharing stop control, then verify the handover. “The volunteer chooses when to share. The dispatcher can see whether a location is current. Handover converts the reservation into an occupied slot.” |
| 1:40–2:10 | Record `python -m tools.sam_demo`, with images warmed. Condense waiting time in the edit. “Boto3 writes the synthetic report and reservation to real DynamoDB Local. Replaying the command returns the same result. SAM Local invokes the Lambda-compatible handler in a separate container and reads the persisted revision.” |
| 2:10–2:25 | Show the benchmark and the [public simulator](https://kiterelay-demo.onrender.com/). “Across 1,200 synthetic trials, KiteRelay assigned 74 more cases. The geographic demo lets you change the same capacity constraints.” |
| 2:25–2:30 | “KiteRelay helps coordinators allocate scarce rescue capacity while keeping each handover traceable.” |

The event deadline is midnight IST at the end of 20 December 2026. The organizers require a public repository, a public or unlisted YouTube video under three minutes, and a short writeup covering the problem, build and AWS use. A local build using AWS tools can qualify, and the video must show the AWS integration. The first repository commit is dated within the official build window. The owner still needs to verify enrollment with AWS Builder Center, confirm check-in and upload and submit the video after review. [Event overview](https://www.wemakedevs.org/aws/winter) · [Event rules](https://www.wemakedevs.org/aws/winter/rules)
