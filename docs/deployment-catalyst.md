# Catalyst AppSail simulator

The deployable candidate contains the existing multilingual geographical studio, synthetic scenarios and replay. AppSail can serve the React shell and FastAPI solver on one origin. The bundle contains no rescue command, login, GPS, database or AWS client code. Road mode uses labelled estimates with straight segments. Live rescue workflows stay in the [AWS local environment](aws-local.md).

## Build and check locally

Use Node 24, Python 3.12 and the development requirements. From the repository root:

```sh
npm ci
python tools/package_catalyst.py
npx playwright test -c catalyst.config.ts
```

The build produces `.catalyst-build/kiterelay-demo.zip` with Linux x86-64 wheels and a Git version marker. The preview test activates FastAPI and serves the local build. To run the AppSail startup entry point locally, set `X_ZOHO_CATALYST_LISTEN_PORT=8046` and run `python -m api.catalyst_demo`. The application listens on all interfaces in this mode. Use `python -m uvicorn api.catalyst_demo:app --host 127.0.0.1 --port 8046` for a loopback-only preview.

## Docker image

Build the ZIP first. Then build and test the container on Linux AMD64:

```sh
docker build --platform linux/amd64 -f Dockerfile.demo -t kiterelay-demo .
docker run --rm -p 127.0.0.1:8080:8080 kiterelay-demo
```

The image runs as a non-root user and contains the same stateless simulation as the ZIP. Its build context includes only the prepared archive. The server uses `X_ZOHO_CATALYST_LISTEN_PORT` when present and otherwise uses `PORT`, which defaults to `8080` in the container. Check `/api/health` to verify the embedded commit and readiness.

The [public demo](https://kiterelay-demo.onrender.com/) runs `modansaif/kiterelay-demo:54cc464` in Render’s Singapore region on a Free web service. The workspace has no payment card, and Render suspends free services when the applicable usage limits are reached. The service uses `/api/health` for readiness and may take a minute to wake after inactivity. [Docker Hub image](https://hub.docker.com/r/modansaif/kiterelay-demo/tags) · [Render Free plan](https://render.com/docs/free)

## Current deployments

The [Catalyst Production simulator](https://kiterelay-demo-50049249740.catalystappsail.in/) and the [Development simulator](https://kiterelay-demo-50049249740.development.catalystappsail.in/) serve the illustrated landing page at the root. The route comparison, guided simulation and replay use same-origin assets and solver requests. The [custom-domain rollout](custom-domain.md) is pending billing verification.

## Account gate and deployment

For a zero-spend rollout, verify student coverage for Production AppSail and domain mapping, including the remaining balance, expiry and hard suspension at the cap. See [costs](costs.md).

1. In the verified student organization, create a separate KiteRelay project. Confirm AppSail and managed Python 3.12 in the project’s India console.
2. In development, select Catalyst-managed AppSail, choose Python 3.12 and upload `kiterelay-demo.zip`. Use `python3 -m api.catalyst_demo` as the startup command. AppSail injects `X_ZOHO_CATALYST_LISTEN_PORT`. Start at 256 MB and default disk only if covered by the allowance. Review peak working memory before choosing a smaller allocation. The app requires no credentials or external routing configuration.
3. Verify `GET /api/health` returns `ready`, `simulation` and `storage: disabled`. Refresh `/compare`, `/simulation` and `/replay`. Confirm edits recalculate, estimates are labelled, mobile and translations are usable, and `/api/command`, `/api/login`, `/api/state` and GPS paths stay unavailable.
4. Save the tested archive and record the Git commit and development endpoint. Promote only after confirming that the exact production project has the student shutoff. Verify the Catalyst-provided HTTPS URL signed out and with the local server off. Compare observed usage to the account balance after the reporting delay.
5. If a promotion fails verification, disable the KiteRelay AppSail service. If a previously tested release exists, redeploy its archived bundle and confirm the health version and signed-out browser behavior. Leave the service disabled if billing eligibility or release safety is uncertain.

[Managed runtime deployment](https://docs.catalyst.zoho.com/en/serverless/help/appsail/catalyst-managed-runtimes/deploy-from-console/) · [AppSail configuration](https://docs.catalyst.zoho.com/en/serverless/help/appsail/appsail-configurations/)
