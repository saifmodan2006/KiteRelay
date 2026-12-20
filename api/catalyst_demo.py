"""Same-origin AppSail simulator. Rescue routes and account storage are excluded."""

import os
from pathlib import Path
from typing import Literal

import uvicorn
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse
from pydantic import ValidationError
from starlette.middleware.gzip import GZipMiddleware
from starlette.staticfiles import StaticFiles

from .geo import Scenario
from .simulation import compare

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist-catalyst"
VERSION = ROOT / "release.txt"
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=4)


@app.middleware("http")
async def response_headers(request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path == "/api" or path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    elif path.startswith("/assets/") and response.status_code in (200, 206, 304):
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    else:
        response.headers["Cache-Control"] = "no-cache"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "geolocation=(), camera=(), microphone=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; worker-src 'self' blob:; "
        "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
    )
    return response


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
    async for chunk in request.stream():
        if len(body) + len(chunk) > 16_384:
            raise HTTPException(413, "Scenario is too large")
        body.extend(chunk)
    try:
        model = Scenario.model_validate_json(body)
    except ValidationError as exc:
        raise HTTPException(422, "Invalid scenario") from exc
    return compare(model, mode, speed, priority, use_osrm=False)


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
        port=int(os.environ["X_ZOHO_CATALYST_LISTEN_PORT"]),
        access_log=False,
        limit_concurrency=32,
        timeout_keep_alive=5,
        timeout_graceful_shutdown=10,
    )
