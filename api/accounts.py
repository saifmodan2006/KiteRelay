"""Single-process local identities. Provision from the OS account, never from HTTP."""

import hashlib
import json
import os
import secrets
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr

from . import store
from .geo import point, valid

directory = (
    Path(os.getenv("LOCALAPPDATA", Path.home() / ".local" / "share")) / "KiteRelay"
)
accounts = directory / "accounts.json"
roles = {
    "admin": ("admin", None),
    "dispatcher": ("dispatcher", None),
    "asha": ("volunteer", "V1"),
    "dev": ("volunteer", "V2"),
}
router = APIRouter(prefix="/api")
cookie = "kr_session"
lifetime = 8 * 3600
ttl = max(15, min(120, int(os.getenv("GPS_TTL", "60"))))
sessions = {}
failures = {}
lock = threading.RLock()
revision = 0


def digest(password, salt):
    return hashlib.scrypt(
        password.encode(),
        salt=bytes.fromhex(salt),
        n=2**15,
        r=8,
        p=3,
        maxmem=64 * 1024**2,
    ).hex()


def provision(path, passwords):
    records = {}
    for name, password in passwords.items():
        salt = secrets.token_hex(16)
        records[name] = dict(salt=salt, hash=digest(password, salt))
    with path.open("x", encoding="utf8") as file:
        json.dump(records, file)


def initialize():
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    if os.name != "nt":
        os.umask(0o077)
    if accounts.exists():
        raise SystemExit("Accounts exist. No changes made.")
    passwords = {name: secrets.token_urlsafe(20) for name in roles}
    with (directory / "first-login.txt").open("x", encoding="utf8") as file:
        for name, pw in passwords.items():
            print(name, pw, file=file)
    provision(accounts, passwords)
    print("Local accounts created in", directory)


def local(req):
    if (
        not store.local
        or not req.client
        or req.client.host not in ("::1", "127.0.0.1", "localhost")
    ):
        return False
    origin = req.headers.get("origin")
    try:
        return req.url.hostname in ("::1", "127.0.0.1", "localhost") and (
            not origin
            or (
                urlsplit(origin).netloc == req.headers.get("host")
                and urlsplit(origin).scheme
                == {"ws": "http", "wss": "https"}.get(req.url.scheme, req.url.scheme)
            )
        )
    except ValueError:
        return False


def pause_after():
    return min(35, ttl * 0.65)


def expire():
    global revision
    now = time.time()
    for sid, item in list(sessions.items()):
        if item.get("shareUntil", float("inf")) <= now:
            clear(item)
        if (
            item.get("web")
            and not item.get("paused")
            and now - item["last"] >= pause_after()
        ):
            item["paused"] = True
            revision += 1
        if item.get("fix") and (item["fix"]["expires"] <= now or item["until"] <= now):
            item.pop("fix")
            revision += 1
        if item["until"] <= now:
            sessions.pop(sid)


def identity(req):
    if not local(req):
        return None
    with lock:
        expire()
        return sessions.get(req.cookies.get(cookie))


def require(req, *allowed):
    item = identity(req)
    if not item or item["role"] not in allowed:
        raise HTTPException(403, "Sign in with an authorized account")
    return item


def profile(item):
    if not item:
        return {"role": "guest"}
    return {k: item[k] for k in ("role", "name", "volunteer", "until")}


class Login(BaseModel):
    name: str = Field(max_length=48)
    password: SecretStr = Field(max_length=256)


@router.post("/login")
def login(data: Login, request: Request, response: Response):
    if not local(request) or not accounts.is_file():
        raise HTTPException(403, "Local sign-in unavailable")
    key = data.name.strip().lower()
    bucket = key if key in roles else "unknown"
    with lock:
        now = time.time()
        recent = [t for t in failures.get(bucket, []) if t > now - 60]
        if len(recent) >= 6:
            raise HTTPException(429, "Wait a minute before retrying")
        failures[bucket] = [*recent, now]
    record = json.loads(accounts.read_text(encoding="utf8")).get(key)
    actual = digest(
        data.password.get_secret_value(), record["salt"] if record else "00" * 16
    )
    if not record or not secrets.compare_digest(actual, record["hash"]):
        raise HTTPException(401, "Invalid sign-in")
    role, volunteer = roles[key]
    sid = secrets.token_urlsafe(32)
    item = dict(name=key, role=role, volunteer=volunteer, until=time.time() + lifetime)
    with lock:
        expire()
        failures.pop(bucket, None)
        revoke(request)
        sessions[sid] = item
    response.set_cookie(
        cookie,
        sid,
        httponly=True,
        samesite="strict",
        secure=request.url.scheme == "https",
        max_age=lifetime,
        path="/api",
    )
    return profile(item)


def revoke(request):
    global revision
    old = sessions.pop(request.cookies.get(cookie), None)
    if old and ("fix" in old or old.get("paused")):
        revision += 1


@router.post("/logout")
def logout(request: Request, response: Response):
    if not local(request):
        raise HTTPException(403)
    with lock:
        revoke(request)
    response.delete_cookie(cookie, path="/api")
    return profile(None)


@router.get("/session")
def session(request: Request):
    return profile(identity(request))


@router.get("/field")
def field(request: Request):
    item = require(request, "volunteer")
    board = store.read()
    v = next(v for v in board["volunteers"] if v["id"] == item["volunteer"])
    b = next((b for b in board["cases"] if b["id"] == v.get("task")), None)
    return dict(
        version=board["version"],
        name=v["name"],
        task=dict(
            geo=point(b), **{k: b[k] for k in ("id", "status", "bird", "c", "zone")}
        )
        if b
        else None,
    )


class Sharing(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    background: bool = False
    web: bool = False


@router.post("/consent")
def begin(request: Request, grant: Sharing | None = None):
    with lock:
        item = require(request, "volunteer")
        if any(
            x.get("consent")
            and x["volunteer"] == item["volunteer"]
            and x is not item
            and x.get("last", 0) > time.time() - ttl
            for x in sessions.values()
        ):
            raise HTTPException(409, "Another session is sharing")
        for x in sessions.values():
            if x["volunteer"] == item["volunteer"]:
                clear(x)
        item["consent"] = secrets.token_urlsafe(20)
        item["last"] = time.time()
        background = bool(grant and grant.background)
        if grant and grant.web:
            item["web"] = True
            item["seq"] = 0
        if background or item.get("web"):
            item["shareUntil"] = min(item["until"], item["last"] + 3600)
        return dict(
            consent=item["consent"],
            ttl=ttl,
            background=background,
            until=item.get("shareUntil"),
            pauseAfter=pause_after(),
        )


def clear(item):
    global revision
    item.pop("consent", None)
    item.pop("shareUntil", None)
    item.pop("web", None)
    item.pop("seq", None)
    paused = item.pop("paused", False)
    if item.pop("fix", None) or paused:
        revision += 1


class Consent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    consent: str = Field(max_length=64)


class Pause(Consent):
    seq: int = Field(gt=0)


@router.post("/pause")
def pause(data: Pause, request: Request):
    global revision
    with lock:
        item = require(request, "volunteer")
        if not item.get("web") or item.get("consent") != data.consent:
            raise HTTPException(403, "Location sharing is off")
        if data.seq > item["seq"]:
            item["seq"] = data.seq
            item["paused"] = True
            revision += 1
        return {"paused": bool(item.get("paused"))}


class Fix(Consent):
    seq: int = Field(default=0, ge=0)
    geo: tuple[float, float]
    accuracy: float = Field(gt=0, le=250)
    timestamp: float = Field(allow_inf_nan=False)


@router.post("/position")
def position(data: Fix, request: Request):
    global revision
    with lock:
        item = require(request, "volunteer")
        if item.get("consent") != data.consent:
            raise HTTPException(403, "Location sharing is off")
        now = time.time()
        lon, lat = data.geo
        if not (
            -180 <= lon <= 180 and -90 <= lat <= 90 and -5 <= now - data.timestamp < ttl
        ):
            raise HTTPException(422, "Invalid location")
        if item.get("fix") and now - item["last"] < 4:
            raise HTTPException(429, "Too frequent")
        if item.get("web"):
            if data.seq <= item["seq"] or now - data.timestamp >= pause_after():
                raise HTTPException(409, "Fresh reading required")
            item["seq"] = data.seq
            item["paused"] = False
        item["fix"] = dict(
            geo=[round(x, 3) for x in data.geo],
            outsideArea=not valid(data.geo),
            accuracy=round(data.accuracy),
            locationUpdatedAt=int(data.timestamp),
            expires=min(
                min(now, data.timestamp) + ttl, item.get("shareUntil", item["until"])
            ),
        )
        item["last"] = now
        revision += 1
        timer = threading.Timer(ttl + 1, cleanup)
        timer.daemon = True
        timer.start()
        return {"expires": item["fix"]["expires"]}


def cleanup():
    with lock:
        expire()


@router.post("/stop")
def stop(data: Consent, request: Request):
    with lock:
        item = require(request, "volunteer")
        if item.get("consent") == data.consent:
            clear(item)
    return {"stopped": True}


def locations():
    with lock:
        expire()
        return revision, {
            x["volunteer"]: {
                **x.get("fix", {}),
                **({"gpsPaused": True} if x.get("paused") else {}),
            }
            for x in sessions.values()
            if "fix" in x or x.get("paused")
        }


def check_assignment(volunteer):
    current = locations()[1].get(volunteer, {})
    if current.get("gpsPaused"):
        raise ValueError("GPS interrupted")
    if current.get("outsideArea"):
        raise ValueError("Volunteer outside service area")


if __name__ == "__main__":
    initialize()
