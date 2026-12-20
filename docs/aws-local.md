# AWS local verification

Use the existing [zero-cost setup](zero-cost-setup.md) for the browser workflow, Docker Compose volume, local accounts and OSRM. `STORAGE_PROVIDER=dynamodb_local` explicitly selects the local endpoint and dummy credentials. The provisionable SAM template selects `dynamodb` for its IAM-backed cloud configuration. The local demonstration overrides the template in a temporary environment and uses no AWS account.

With the project virtual environment active, Docker running and AWS SAM CLI installed, run:

```sh
python -m tools.sam_demo
```

Pass `--sam /path/to/sam` if the SAM CLI is outside `PATH`. The script stages a temporary copy, validates the template, and uses the official Linux image for `sam build --use-container`. It starts a separate DynamoDB Local container with the Compose image digest and connects the Lambda container over a temporary Docker network. A citizen submits a synthetic report through FastAPI. The dispatcher plan selects a volunteer and centre, and the assignment writes a DynamoDB transaction. Both commands are replayed with the same UUIDs. The included API Gateway event invokes the Mangum Lambda handler in a separate container, where it reads the persisted revision and verifies one reservation. The script cleans up its own container and network. The first run may download public container images.

No `sam deploy` is needed. The [sample event](../tools/sam-health-event.json) contains only local metadata.

Verified on Docker Desktop with SAM CLI 1.175.0. The Lambda handler returned revision 4 from a separate container and showed one treatment slot reserved after replay. On the Windows bind mount the first successful invocation took about 43 seconds, so the exercise passes a 90-second timeout to SAM Local. The template’s default is 15 seconds.
