# Run the local demonstration

Use this branch's checkout with Docker Compose v2, Python 3.12, Node 24 and Chromium. The initial install and image pull require connectivity. No cloud account, card, external tiles or keys are required.

## Restart this Windows installation

With Docker running, run `./tools/start-local.ps1` from the repository, then start Vite in a second terminal as described below. This reuses the existing kiterelay-db container on port 8042 and starts the local routing service when the graph exists. Do not start a second database on the same port. Keep the graph in .mapcache. Start with [account details and consent](privacy.md).

## Windows PowerShell on a clean installation

~~~powershell
Set-Location C:\wemakedevs_aws\KiteRelay
docker compose up -d dynamodb
py -3.12 -m venv .venv
$env:Path="$pwd\.venv\Scripts;$env:Path"
python -m pip install -r requirements-dev.txt
npm ci
npm run build
python -m api.accounts  # first setup only
python -m api.store
python -m uvicorn api.main:app --host 127.0.0.1 --port 8043
~~~

## Linux

~~~bash
cd KiteRelay
docker compose up -d dynamodb
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
npm ci
npm run build
python -m api.accounts  # first setup only
python -m api.store
python -m uvicorn api.main:app --host 127.0.0.1 --port 8043
~~~

## Both platforms

For roads, [build the graph and start OSRM](routing.md) before starting the API. Set `$env:OSRM_URL="http://127.0.0.1:5000"` in PowerShell or `export OSRM_URL=http://127.0.0.1:5000` in bash. The Windows restart script handles this automatically. If skipped, the API returns labelled estimates.

In another repository terminal run npm exec vite -- preview --host 127.0.0.1 --port 4173 --strictPort. Open [the comparison](http://127.0.0.1:4173/#Geographical%20lab) and allow the worker to install. Use npm run dev on port 5173 for editing. After preparation, keep the cached Docker image, environment, dependencies and dist. Rehearse disconnected using docker compose up -d --pull never dynamodb and the same API and preview commands.

TABLE selects the local table (default KiteRelay), DYNAMO_URL its endpoint on 127.0.0.1 port 8042 and AWS_REGION defaults to ap-south-1. Set TABLE before initialization and serving. Use a fresh name to rehearse. Never set AWS_LAMBDA_FUNCTION_NAME locally. TEST_API=1 points Vite to the isolated test instance on 8045. See [routing](routing.md) and [layers](offline-map.md) for optional settings.

For storage failures check docker compose ps and /api/health. Check for competing port bindings. Stop servers with Ctrl+C and docker compose stop, preserving the volume.

## Rollback

Finish syncing pending reports. Stop feature servers. Use git worktree add --detach ../KiteRelay-baseline 6bab972 with a separate TABLE and browser origin. The old code cannot interpret geographic fields and replay. Keep this branch and its data for recovery.
