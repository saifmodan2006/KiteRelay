# Run the local demonstration

Use this branch's checkout with Docker Compose v2, Python 3.12, Node 24 and Chromium. The initial install and image pull require connectivity. No cloud account, card, external tiles or keys are required.

## Windows PowerShell

~~~powershell
Set-Location C:\wemakedevs_aws\KiteRelay
docker compose up -d dynamodb
py -3.12 -m venv .venv
$env:Path="$pwd\.venv\Scripts;$env:Path"
python -m pip install -r requirements-dev.txt
npm ci
npm run build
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
python -m api.store
python -m uvicorn api.main:app --host 127.0.0.1 --port 8043
~~~

## Both platforms

In another repository terminal run npm exec vite -- preview --host 127.0.0.1 --port 4173 --strictPort. Open [the comparison](http://127.0.0.1:4173/#Geographical%20lab) and allow the worker to install. Use npm run dev on port 5173 for editing. After preparation, keep the cached Docker image, environment, dependencies and dist. Rehearse disconnected using docker compose up -d --pull never dynamodb and the same API and preview commands.

TABLE selects the local table (default KiteRelay), DYNAMO_URL its endpoint on 127.0.0.1 port 8042 and AWS_REGION defaults to ap-south-1. Set TABLE before initialization and serving. Use a fresh name to rehearse. Never set AWS_LAMBDA_FUNCTION_NAME locally. TEST_API=1 points Vite to the isolated test instance on 8045. See [routing](routing.md) and [layers](offline-map.md) for optional settings.

For storage failures check docker compose ps and /api/health. Check for competing port bindings. Stop servers with Ctrl+C and docker compose stop, preserving the volume.

## Rollback

Finish syncing pending reports. Stop feature servers. Use git worktree add --detach ../KiteRelay-baseline 6bab972 with a separate TABLE and browser origin. The old code cannot interpret geographic fields and replay. Keep this branch and its data for recovery.
