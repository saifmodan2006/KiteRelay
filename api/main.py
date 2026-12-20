import logging
import time

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from mangum import Mangum
from pydantic import BaseModel, Field

from . import store
from .domain import Command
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
