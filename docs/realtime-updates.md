# Delivery and recovery

~~~mermaid
sequenceDiagram
  participant A as Reporter
  participant S as FastAPI
  participant D as DynamoDB Local
  participant B as Operator
  A->>S: Command with UUID
  S->>D: Conditional board, receipt and replay frame
  D-->>S: Committed revision
  S-->>A: Reference
  B->>S: WebSocket /api/live
  S-->>B: Latest revision and event IDs
  B->>S: GET /api/state with planning settings
  S-->>B: Consistent snapshot and fresh plan
~~~

The local socket checks committed storage about every 1.25 seconds. It sends changed revisions. Event keys combine revision and ordinal. Several changes may coalesce. Clients refetch on gaps, cancel obsolete requests, ignore older revisions and poll every six seconds with since. Full reads about every 30 seconds refresh availability. Socket retries back off with jitter. Lambda retains HTTP polling. No API Gateway WebSocket infrastructure was created.

Operational writes require the displayed revision. Conflicts refresh the board. UUID receipts make retries safe, including legacy reports without geo or priority. Each conditional transaction writes the receipt, schema-2 board and one replay slot indexed modulo 64. The board retains at most 500 events. Its 390,000-byte payload guard and single partition limit throughput. Receipts persist. Replay checks revision numbers on up to 64 frames. It never writes back.
