import logging
import time
from uuid import uuid4

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from mangum import Mangum
from pydantic import BaseModel, Field

from . import records, store
from .domain import Command, change
from .planner import example, plan

app = FastAPI(title="KiteRelay")
handler = Mangum(app, lifespan="off")


@app.exception_handler(records.StorageError)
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


@app.get("/api/state")
def state():
    s = store.read()
    now = int(time.time())
    return dict(**s, now=now, plan=plan(s, now))


@app.post("/api/command")
def command(m: Command):
    try:
        return store.execute(m)
    except ValueError as e:
        raise HTTPException(409, str(e)) from e


class Preview(BaseModel):
    version: int
    id: str
    v: str
    c: str


@app.post("/api/preview")
def preview(m: Preview):
    """Plan against a private snapshot. No receipt or reservation is written."""
    snapshot = store.read()
    if snapshot["version"] != m.version:
        raise HTTPException(409, "Board changed. Refresh the plan.")
    now = int(time.time())
    try:
        change(snapshot, Command(key=uuid4(), action="assign", **m.model_dump()), now)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc
    rows = plan(snapshot, now)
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
