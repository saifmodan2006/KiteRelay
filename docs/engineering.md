# Engineering notes

The original release is documented below. See the [geospatial report](geospatial-report.md) for changes to API access, storage, maps, replay and the solver.

~~~mermaid
flowchart LR
  A[React client] --> B[IndexedDB outbox]
  B --> C{Same origin API}
  A --> C
  C -->|Local Vite proxy| D[FastAPI and Uvicorn]
  C -. Signed integration .-> E[API Gateway HTTP API]
  E -.-> F[Lambda via Mangum]
  D --> G[Commands and planner]
  F -.-> G
  G --> H[Boto3]
  H --> I[(DynamoDB Local)]
  H -. SAM target .-> J[(DynamoDB)]
~~~

Solid paths describe local execution. Dotted paths describe the prepared AWS configuration. No cloud resources were provisioned. Local infrastructure spend was ₹0.

## Assignment model

For incident i, eligible volunteer v and centre c, x(v,i,c) is binary. Each incident and volunteer can occur at most once. Sum over v,i for each c cannot exceed maximum minus occupied minus reserved. Eligibility requires confirmed availability within the last hour, matching category and an idle volunteer. Service zones are descriptive. Distance uses synthetic kilometres. There are no road or medical priority claims.

First maximize Σx, then minimize Σx × (distance(v,i) + distance(i,c)). Each leg is rounded to the nearest hundredth of a km. One volunteer and one slot are consumed per unit. Stable input order breaks exact ties.

The implementation splits each incident into in/out vertices connected by a unit edge. The network runs source → volunteers → incident in → incident out → centres → sink. Centre exits carry the remaining slot count. Bellman-Ford finds a cheapest residual path while one exists. Reverse edges let a new rescue refund an earlier decision. Integral capacities keep the flow integral. Starting with zero flow and nonnegative costs, successive shortest augmentations preserve minimum cost at each cardinality. No augmenting path implies maximum flow. Complexity is O((F+1)VE) time and O(V+E) residual storage for flow F. Enumerating and sorting UI alternatives adds O(Σ kᵢ log(kᵢ+1)) time and O(Σ kᵢ) space for kᵢ pairs per case.

Ordinary bipartite matching handles only one scarce resource directly. Enumerating subsets or using dynamic programming grows expensive with volunteer count. A general constraint solver would help if volunteers could only visit specific centres, a dependency this factorization cannot represent. Current compatibility factors independently by incident, so a small exact flow implementation suffices. Route cost can rise to serve an extra case. The baseline walks reports in creation order and chooses the cheapest currently feasible two-leg route.

## State and failure handling

A conditional Put seeds one board. Requests read consistently and apply a validated transition to a private snapshot. TransactWriteItems replaces the board only at the expected revision and creates a previously absent UUID receipt with request digest and result. On conflict, a retry checks the receipt before recomputing. New reports can retry a fresh snapshot. Human actions must match the revision they viewed. Receipt retention lasts for the table lifetime. Retrying a UUID with different content fails. Storage failure keeps queued reports locally. Automatic retries run on startup, reconnection and every 12 seconds while the page is open. An interrupted application can resume after an online installation of the built shell. Browser storage deletion or eviction can lose unsynced data. Do not clear it.

A confirmed assignment increments reserved and binds a volunteer. Closing an active resource, removing required capabilities or shrinking below usage fails. Reject, unassign, requeue and cancellation release active holds. Only accepted tasks can enter transit. Verification checks a six-digit code and state, converts one hold to occupied, releases the volunteer, removes the code and records verification and completion in one transaction. The intermediate event remains in history. Only discharge releases occupancy.

Duplicate review compares earlier actionable reports with the incoming report. Location contributes up to 35 points, losing one per 50 m. Recency starts at 20 and falls one per minute. Category contributes 25, whitespace-token Jaccard similarity up to 15 and active status 5. At 75 or more the report awaits human review. Links and scores persist on the report. A merge preserves the reference with a link to the parent. Separate releases the report to dispatch. Historical, cancelled, duplicate and pending-review cases are excluded as merge targets. Translated descriptions can score poorly across languages.

## HTTP contract

Open [interactive local docs](http://127.0.0.1:8043/docs) for model schemas. The cloud gateway only exposes /api paths.

| Method and path | Contents |
|---|---|
| GET /api/health | Table, storage mode, revision, report and slot counts from GetItem |
| GET /api/state | Complete demonstration board, events and fresh recommendations |
| POST /api/lab | river and garden capacities 0–5 and enabled array in order Asha, Dev, River, Garden. Returns two plans without writing |
| POST /api/preview | Read a versioned board and try an id, v and c on a private copy. Returns the number of other assignments and waiting references without writing. |
| POST /api/command | UUID key, action and fields below. Returns id and committed version |

Reports take zone, bird, description up to 160 characters and image boolean for a built-in illustration. Reconfirm takes a version and refreshes stale open demo resources without changing holds or closed resources. Other actions require id and version. Merge takes target. Assign takes v and c. Handover takes code. Resource takes available, supports and capacity. Separate, accept, reject, transit, requeue, unassign, cancel and discharge need no further fields. Invalid shapes return 422, conflicts or illegal transitions 409 and database service errors 503.

~~~json
{"action":"report","key":"64c00c04-bea8-4662-bd04-54be9ea437f4","bird":"Small bird","zone":"River West","description":"Bird near the railing","image":false}
~~~

## AWS and limits

Run `python stage.py` in a clean checkout and `cfn-lint template.yaml`. With SAM CLI and Docker installed, use `sam validate --lint` and `sam build --use-container` to prepare Linux dependencies. The template declares an IAM-authorized HTTP API, Python 3.12 Lambda, table-specific GetItem and PutItem permissions including transactional puts, and on-demand DynamoDB. The first signed read initializes the board. Local development supplies dummy credentials only to the configured local endpoint. Lambda uses its role. See [AWS SAM](https://github.com/aws/aws-sam-cli) and [DynamoDB Local](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBLocal.html).

A future operator must review cost, authorize deployment, supply a SigV4-capable same-origin proxy for the frontend, and host dist separately. No credentials belong in the browser. SAM build, cloud IAM and a deployed gateway have not been tested. Cloud usage could incur charges.

The [local role checks](privacy.md) restrict board access and codes to dispatchers and administrators. An anonymous reference is a lookup convenience. It provides no authorization. For real use, separate role permissions and citizen reads, enforce code attempt limits, expire codes, protect personal information, add rate limits and audit retention, and validate urgency and routing with practitioners. Polling is six seconds. Readiness is checked at planning and dispatch, with no automatic eviction of active assignments. One global revision creates contention. A 390,000-byte JSON guard rejects further writes before the DynamoDB item limit. Move to per-resource transactional rows, partitioned event streams and bounded optimization windows before scaling. Current reports use two categories, five zones and bundled pictures only.
