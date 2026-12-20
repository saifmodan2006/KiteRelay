# KiteRelay architecture

## AWS local hackathon

```mermaid
flowchart LR
    Web[React and Vite] --> API[FastAPI rescue API]
    Web --> Outbox[IndexedDB report outbox]
    Outbox --> API
    Field[Volunteer HTTPS portal] --> API
    API --> Planner[Capacity-aware minimum-cost maximum flow]
    API -->|Boto3 conditional transaction| DB[(DynamoDB Local)]
    API -->|Optional| Road[Ahmedabad OSRM]
    SAM[SAM Local and Mangum] -->|Synthetic test only| DB
```

A browser shares revisions with the operator API. The planner compares nearest-first with maximum feasible assignments, then minimizes route cost at that coverage. A successful assignment binds a volunteer and reserves centre capacity. The DynamoDB commit stores the revision, replay frame and receipt together. The Docker Compose data volume persists across restarts. The SAM exercise uses a separate disposable database. See [AWS Local](aws-local.md), [database](database.md), [mobile](mobile.md) and [private data](privacy.md).

## Public simulator

```mermaid
flowchart LR
    Visitor[Public browser] -->|Same-origin HTTPS| App[FastAPI simulator on Render]
    App --> Assets[Vite demo assets and synthetic scenario pack]
    App --> Plan[Shared planner with estimated routes]
    Assets -->|Static shell and presets only| Cache[Browser service worker]
```

The simulator has a separate server entry point and builds the existing geographical studio. The [public Render service](https://kiterelay-demo.onrender.com/) pulls a versioned Docker Hub image that contains only the simulator. Solver edits are request-scoped and guided simulation state is held in the browser. The same implementation serves the [Catalyst Production simulator](https://kiterelay-demo-50049249740.catalystappsail.in/) as a Python AppSail service. See [deployment](deployment-catalyst.md) and [costs](costs.md).
