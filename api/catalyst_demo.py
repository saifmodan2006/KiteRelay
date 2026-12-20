"""Same-origin AppSail simulator. Rescue routes and account storage are excluded."""

import os
from pathlib import Path
from typing import Literal

import uvicorn
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import ValidationError
from starlette.datastructures import MutableHeaders
from starlette.middleware.gzip import GZipMiddleware
from starlette.requests import ClientDisconnect
from starlette.staticfiles import StaticFiles

from .geo import Scenario
from .simulation import compare

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist-catalyst"
VERSION = ROOT / "release.txt"
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=4)


class DemoHeaders:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        async def send_headers(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                path = scope["path"]
                if path == "/api" or path.startswith("/api/"):
                    headers["Cache-Control"] = "no-store"
                elif path.startswith("/assets/") and message["status"] in (
                    200,
                    206,
                    304,
                ):
                    headers["Cache-Control"] = "public, max-age=31536000, immutable"
                else:
                    headers["Cache-Control"] = "no-cache"
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "no-referrer"
                headers["Permissions-Policy"] = (
                    "geolocation=(), camera=(), microphone=()"
                )
                headers["Content-Security-Policy"] = (
                    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                    "img-src 'self' data: blob:; worker-src 'self' blob:; "
                    "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
                )
            await send(message)

        await self.app(scope, receive, send_headers)


app.add_middleware(DemoHeaders)


@app.get("/api/health")
def health():
    if not (DIST / "index.html").is_file() or not (DIST / "scenarios.json").is_file():
        raise HTTPException(503, "Demo bundle unavailable")
    return {
        "status": "ready",
        "mode": "simulation",
        "storage": "disabled",
        "version": VERSION.read_text(encoding="utf-8").strip()
        if VERSION.is_file()
        else "local",
    }


@app.post("/api/scenario")
async def scenario(
    request: Request,
    mode: Literal["geographic", "time", "road"] = "geographic",
    speed: int = Query(24, ge=5, le=80),
    priority: bool = False,
):
    if (
        request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        != "application/json"
    ):
        raise HTTPException(415, "Expected JSON")
    body = bytearray()
    try:
        async for chunk in request.stream():
            if len(body) + len(chunk) > 16_384:
                raise HTTPException(413, "Scenario is too large")
            body.extend(chunk)
    except ClientDisconnect as exc:
        raise HTTPException(400, "Incomplete scenario") from exc
    try:
        model = Scenario.model_validate_json(body)
    except ValidationError as exc:
        raise HTTPException(422, "Invalid scenario") from exc
    return await run_in_threadpool(
        compare, model, mode, speed, priority, use_osrm=False
    )


@app.api_route("/", methods=["GET", "HEAD"])
@app.api_route("/compare", methods=["GET", "HEAD"])
@app.api_route("/simulation", methods=["GET", "HEAD"])
@app.api_route("/replay", methods=["GET", "HEAD"])
def demo():
    return FileResponse(DIST / "index.html", media_type="text/html")


@app.api_route("/manifest.webmanifest", methods=["GET", "HEAD"])
def manifest():
    return FileResponse(
        DIST / "manifest.webmanifest", media_type="application/manifest+json"
    )


app.mount("/", StaticFiles(directory=DIST, check_dir=False), name="demo-assets")


if __name__ == "__main__":
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=int(os.getenv("X_ZOHO_CATALYST_LISTEN_PORT") or os.environ["PORT"]),
        access_log=False,
        limit_concurrency=32,
        timeout_keep_alive=5,
        timeout_graceful_shutdown=10,
    )
