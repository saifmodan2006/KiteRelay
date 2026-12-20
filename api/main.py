import asyncio
import json
import logging
import os
import time
from urllib.parse import urlparse
from uuid import uuid4

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import (
    FastAPI,
    HTTPException,
    Query,
    Request,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from mangum import Mangum
from pydantic import BaseModel, Field

from . import store
from .domain import Command, change
from .geo import Mode, Scenario, point, routing
from .planner import example, plan

app = FastAPI(title="KiteRelay")
handler = Mangum(app, lifespan="off")


@app.exception_handler(BotoCoreError)
@app.exception_handler(ClientError)
async def unavailable(request, error):
    logging.exception("DynamoDB unavailable")
    return JSONResponse({"detail": "Storage unavailable"}, 503)


@app.get("/api/health")
def health():
    board = store.read()
    return {
        "table": store.table,
        "reports": len(board["cases"]),
        "holds": sum(c["reserved"] for c in board["centres"]),
        "occupied": sum(c["occupied"] for c in board["centres"]),
        "storage": "DynamoDB Local" if store.local else "DynamoDB",
        "revision": board["version"],
    }


def operator(request):
    # Only the local simulation console is privileged. No remote operational login.
    if not store.local:
        iam = (
            request.scope.get("aws.event", {})
            .get("requestContext", {})
            .get("authorizer", {})
            .get("iam", {})
        )
        return bool(iam.get("userArn") and iam["userArn"] == os.getenv("OPERATOR_ARN"))
    allowed = {"127.0.0.1", "localhost", "::1"}
    if request.client is None or request.client.host not in allowed:
        return False
    origin = request.headers.get("origin")
    return request.url.hostname in allowed and (
        not origin or urlparse(origin).hostname in allowed
    )


def protect(request):
    if not operator(request):
        raise HTTPException(403, "Local simulation console only")


def decorate(s, mode, speed, priority):
    now = int(time.time())
    for b in s["cases"] + s["volunteers"] + s["centres"]:
        b["geo"] = point(b)
    metric, legs = routing(s, mode, speed)
    rows = plan(s, now, metric=metric, priority=priority)
    for r in rows:
        if r["pick"]:
            r["why"] = (
                r["why"].split("Minimum total")[0]
                + ("Priority then " if priority else "")
                + (
                    "minimum travel time"
                    if mode in ("time", "road")
                    else "minimum distance"
                )
                + " at maximum coverage."
            )
    return dict(
        **s,
        now=now,
        plan=rows,
        legs=legs,
        mode=mode,
        speed=speed,
        priorityMode=priority,
    )


@app.get("/api/state")
def state(
    request: Request,
    mode: Mode = "geographic",
    speed: int = Query(24, ge=5, le=80),
    priority: bool = False,
    since: int = -1,
):
    protect(request)
    s = store.read()
    if since == s["version"]:
        return {"unchanged": True, "version": since}
    return decorate(s, mode, speed, priority)


@app.get("/api/track/{ref}")
def track(ref: str):
    s = store.read()
    b = next((x for x in s["cases"] if x["id"] == ref), None)
    if not b:
        return {"cases": [], "events": []}
    events = [
        dict(
            id=ref,
            at=e["at"],
            action=e["action"],
            detail=e["detail"].split(" · ")[0].split(" V")[0]
            if e["action"] != "Handover verified"
            else "",
        )
        for e in s["events"]
        if e["id"] == ref
    ]
    safe = {k: b[k] for k in ("id", "parent", "status", "created", "bird") if k in b}
    safe["geo"] = [round(v, 2) for v in point(b)]
    return {"cases": [safe], "events": events}


@app.get("/api/replay")
def replay(request: Request):
    protect(request)
    end = store.read()["version"]
    frames = []
    for rev in range(max(1, end - 63), end + 1):
        item = store.item(f"replay-{rev % 64}")
        if item:
            f = json.loads(item["payload"]["S"])
            if f["version"] == rev:
                for b in f["cases"] + f["volunteers"] + f["centres"]:
                    b["geo"] = point(b)
                frames.append(f)
    return frames


@app.websocket("/api/live")
async def live(ws: WebSocket):
    if not store.local or not operator(ws):
        await ws.close(code=1008)
        return
    await ws.accept()
    last = -1
    try:
        while True:
            board = await run_in_threadpool(store.read)
            if board["version"] != last:
                last = board["version"]
                await ws.send_json(
                    dict(
                        version=last,
                        events=[
                            {k: e[k] for k in ("uid", "action", "id", "at", "revision")}
                            for e in board["events"]
                            if e.get("revision") == last
                        ],
                    )
                )
            try:
                await asyncio.wait_for(ws.receive_text(), timeout=1.25)
            except asyncio.TimeoutError:
                pass
    except WebSocketDisconnect:
        return


@app.post("/api/command")
def command(m: Command, request: Request):
    if m.action != "report":
        protect(request)
    try:
        return store.execute(m)
    except ValueError as e:
        raise HTTPException(409, str(e)) from e


@app.post("/api/scenario")
def compare(
    m: Scenario,
    mode: Mode = "geographic",
    speed: int = Query(24, ge=5, le=80),
    priority: bool = False,
):
    if mode == "synthetic":
        raise HTTPException(422, "Use the original lab for Cartesian examples")
    board = m.board()
    metric, legs = routing(board, mode, speed)
    rows = plan(board, 0, False, metric, priority)
    for row in rows:
        if row["pick"]:
            row["why"] = (
                row["why"].split("Minimum total")[0]
                + ("Priority, then " if priority else "")
                + ("minimum distance" if mode == "geographic" else "minimum time")
                + " at maximum coverage."
            )
    return dict(
        **board,
        legs=legs,
        nearest=plan(board, 0, True, metric),
        relay=rows,
        mode=mode,
        speed=speed,
    )


class Preview(BaseModel):
    version: int
    id: str
    v: str
    c: str


@app.post("/api/preview")
def preview(
    m: Preview,
    request: Request,
    mode: Mode = "geographic",
    speed: int = Query(24, ge=5, le=80),
    priority: bool = False,
):
    """Plan against a private snapshot. No receipt or reservation is written."""
    protect(request)
    snapshot = store.read()
    if snapshot["version"] != m.version:
        raise HTTPException(409, "Board changed. Refresh the plan.")
    now = int(time.time())
    try:
        change(snapshot, Command(key=uuid4(), action="assign", **m.model_dump()), now)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc
    rows = decorate(snapshot, mode, speed, priority)["plan"]
    return {
        "remaining": sum(bool(r["pick"]) for r in rows),
        "waiting": [r["id"] for r in rows if not r["pick"]],
    }


class Lab(BaseModel):
    river: int = Field(ge=0, le=5, default=1)
    garden: int = Field(ge=0, le=5, default=1)
    enabled: list[bool] = Field(min_length=4, max_length=4)


@app.post("/api/lab")
def lab(m: Lab):
    s = example(0)
    for r, on in zip(s["volunteers"] + s["centres"], m.enabled):
        r["open"] = on
    for c, n in zip(s["centres"], [m.river, m.garden]):
        c["max"] = n
    return dict(nearest=plan(s, 0, True), relay=plan(s, 0))
