import secrets
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from .geo import Priority, haversine, point, valid
from .planner import BUSY, FRESH, WAIT, block, distance, free

ZONES = {
    "Garden East": [6, 3],
    "Old City": [7, 6],
    "River West": [2, 6],
    "North Gate": [4, 1],
    "Lake Road": [9, 4],
}


class Command(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    geo: tuple[float, float] | None = None
    priority: Priority = "Normal"
    key: UUID
    action: Literal[
        "report",
        "merge",
        "separate",
        "assign",
        "accept",
        "reject",
        "transit",
        "handover",
        "cancel",
        "requeue",
        "unassign",
        "resource",
        "discharge",
        "reconfirm",
    ]
    version: int = -1
    id: str = ""
    bird: Literal["Small bird", "Raptor"] = "Small bird"
    zone: Literal[
        "Garden East", "Old City", "River West", "North Gate", "Lake Road"
    ] = "Garden East"
    description: str = Field(default="", max_length=160)
    image: bool = False
    target: str = ""
    v: str = ""
    c: str = ""
    code: str = ""
    available: bool = True
    capacity: int = Field(default=1, ge=0, le=20)
    supports: list[Literal["Small bird", "Raptor"]] = Field(
        default_factory=list, max_length=2
    )


def require(ok, message="Invalid transition"):
    if not ok:
        raise ValueError(message)


def get(items, i):
    for x in items:
        if x["id"] == i:
            return x
    raise ValueError("Unknown reference")


def similarity(a, b):
    def words(x):
        return set(x["description"].casefold().split())

    p, q = words(a), words(b)
    parts = dict(
        location=max(
            0,
            35
            - (
                round(100 * haversine(point(a), point(b)))
                if a.get("geo") or b.get("geo")
                else distance(a, b)
            )
            // 5,
        ),
        time=max(0, 20 - abs(a["created"] - b["created"]) // 60),
        category=25 * int(a["bird"] == b["bird"]),
        words=round(15 * len(p & q) / max(1, len(p | q))),
        active=5 * int(a["status"] in WAIT | BUSY),
    )
    return dict(id=a["id"], score=sum(parts.values()), parts=parts)


def change(s, m, now):
    a = m.action
    cases, vs, cs = s["cases"], s["volunteers"], s["centres"]
    i = m.id
    detail = ""
    if a == "report":
        require(bool(m.description), "Describe the incident")
        i = "KR-" + m.key.hex[:12].upper()
        require(all(b["id"] != i for b in cases), "Reference collision")
        b = dict(
            id=i,
            created=now,
            description=m.description,
            zone=m.zone,
            bird=m.bird,
            xy=ZONES[m.zone],
            image=m.image,
        )
        if m.geo is not None:
            require(valid(m.geo), "Outside demonstration area")
            b.update(
                geo=[round(x, 3) for x in m.geo],
                locationSource="demo",
                coordinateSystem="WGS84",
            )
        b["priority"] = m.priority
        matches = [similarity(x, b) for x in cases if x["status"] in WAIT | BUSY]
        b["related"] = [x for x in matches if x["score"] >= 75]
        b["status"] = "Under review" if b["related"] else "Reported"
        cases.append(b)
        detail = b["status"]
    elif a == "reconfirm":
        stale = [r for r in vs + cs if r["open"] and now - r["updated"] >= FRESH]
        require(stale, "No stale demo resources")
        for r in stale:
            r["updated"] = now
        i = "Roster"
        detail = "Demo availability confirmed for " + ", ".join(r["id"] for r in stale)
    elif a in {"resource", "discharge"}:
        r = get(vs + cs, i)
        if a == "discharge":
            require(r.get("occupied", 0) > 0)
            r["occupied"] -= 1
        else:
            require(m.supports, "Select capabilities")
            if r in cs:
                require(
                    m.capacity >= r["occupied"] + r["reserved"], "Slots already in use"
                )
                r["max"] = m.capacity
            for b in cases:
                if b["status"] in BUSY and i in (b["v"], b["c"]):
                    require(
                        m.available and b["bird"] in m.supports,
                        "Requeue this assignment first",
                    )
            r.update(open=m.available, supports=m.supports, updated=now)
        detail = f"{r['name']} · " + ("available" if r["open"] else "offline")
    else:
        b = get(cases, i)
        old = b["status"]
        if a in {"merge", "separate"}:
            require(old == "Under review")
            if a == "merge":
                get(b["related"], m.target)
                require(
                    get(cases, m.target)["status"] in WAIT | BUSY,
                    "Target no longer active",
                )
                b["parent"] = m.target
                detail = m.target
            b["status"] = "Duplicate" if a == "merge" else "Reported"
        elif a == "assign":
            require(old in WAIT)
            v, c = get(vs, m.v), get(cs, m.c)
            require(
                not block(v, b, now) and not block(c, b, now),
                "Resource unavailable or stale",
            )
            c["reserved"] += 1
            v["task"] = i
            b.update(
                status="Assigned",
                v=m.v,
                c=m.c,
                code=f"{secrets.randbelow(1000000):06d}",
            )
            detail = f"{m.v} → {m.c}"
        elif a in {"accept", "transit"}:
            require(old == ("Assigned" if a == "accept" else "Accepted"))
            b["status"] = "Accepted" if a == "accept" else "In transit"
        else:
            require(old in BUSY or (a == "cancel" and old in WAIT | {"Under review"}))
            if a == "reject":
                require(old == "Assigned")
            if a == "handover":
                require(
                    old == "In transit" and b["code"] == m.code,
                    "Invalid handover code or state",
                )
                get(cs, b["c"])["occupied"] += 1
                s["events"].append(
                    dict(id=i, at=now, action="Handover verified", detail=b["c"])
                )
            if old in BUSY:
                get(vs, b.pop("v"))["task"] = None
                get(cs, b.pop("c"))["reserved"] -= 1
                del b["code"]
            b["status"] = {
                "reject": "Requeued",
                "requeue": "Requeued",
                "unassign": "Unassigned",
                "cancel": "Cancelled",
                "handover": "Completed",
            }[a]
        detail = b["status"] + " " + detail
    require(all(free(c) >= 0 and c["reserved"] >= 0 for c in cs))
    s["events"].append(dict(id=i, at=now, action=a, detail=detail.strip()))
    s["version"] += 1
    return dict(id=i, version=s["version"])
