"""Coordinates in this module are always [longitude, latitude] in WGS84."""

import math
import os
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from typing import Literal

import httpx
from pydantic import BaseModel, Field, model_validator

# Fictional scene anchors, independent of the legacy benchmark's Cartesian axes.
ANCHORS = {
    "Garden East": [72.529, 23.040],
    "Old City": [72.588, 23.025],
    "River West": [72.559, 23.022],
    "North Gate": [72.548, 23.097],
    "Lake Road": [72.606, 23.006],
    "V1": [72.507, 23.056],
    "V2": [72.605, 23.045],
    "Garden": [72.536, 23.032],
    "River": [72.567, 23.009],
}
Mode = Literal["geographic", "time", "road", "synthetic"]
Priority = Literal["Normal", "High", "Critical"]


def valid(p):
    return (
        len(p) == 2
        and all(type(x) in (float, int) and math.isfinite(x) for x in p)
        and 72.428 <= p[0] <= 72.7
        and 22.945 <= p[1] <= 23.155
    )


def point(r):
    return r.get("geo") or ANCHORS.get(r["id"]) or ANCHORS[r["zone"]]


def haversine(a, b):
    x, y = map(math.radians, a)
    u, v = map(math.radians, b)
    h = (
        math.sin((v - y) / 2) ** 2
        + math.cos(y) * math.cos(v) * math.sin((u - x) / 2) ** 2
    )
    return 12742.0176 * math.asin(min(1, math.sqrt(h)))


class Node(BaseModel):
    geo: tuple[float, float]
    supports: list[Literal["Small bird", "Raptor"]] = Field(
        default_factory=list, max_length=2
    )
    bird: Literal["Small bird", "Raptor"] = "Small bird"
    priority: Priority = "Normal"
    capacity: int = Field(ge=0, le=30, default=1)
    open: bool = True

    @model_validator(mode="after")
    def bounds(self):
        if not valid(self.geo):
            raise ValueError("Outside Ahmedabad demo extent")
        return self


class Scenario(BaseModel):
    cases: list[Node] = Field(max_length=30)
    volunteers: list[Node] = Field(max_length=12)
    centres: list[Node] = Field(max_length=6)

    def board(self):
        def make(r, i, kind):
            d = r.model_dump()
            name = {
                "B": f"Case {i + 1}",
                "V": ["Asha", "Dev"][i] if i < 2 else f"Volunteer {i + 1}",
                "C": ["River", "Garden"][i] if i < 2 else f"Centre {i + 1}",
            }[kind]
            return dict(
                **d,
                id=name if kind == "C" else f"{kind}{i + 1}",
                name=name,
                zone="Simulation" if kind != "C" else "",
                created=0,
                updated=0,
                xy=[0, 0],
                status="Reported",
                max=r.capacity,
                occupied=0,
                reserved=0,
                description="Synthetic",
                related=[],
            )

        return {
            k: [make(x, i, t) for i, x in enumerate(getattr(self, k))]
            for k, t in zip(["cases", "volunteers", "centres"], "BVC")
        }


def parse_osrm(payload):
    if payload.get("code") != "Ok":
        raise ValueError("No route")
    route = payload["routes"][0]
    shape = route["geometry"]["coordinates"]
    if not 2 <= len(shape) <= 10000 or not all(valid(p) for p in shape):
        raise ValueError("Invalid geometry")
    if not all(
        type(route[k]) in (int, float) and 0 <= route[k] < 500000
        for k in ("distance", "duration")
    ):
        raise ValueError("Invalid metrics")
    return dict(
        km=route["distance"] / 1000,
        seconds=route["duration"],
        shape=shape,
        method="OSRM",
    )


def uncached_road(url, a, b):
    path = f"{a[0]},{a[1]};{b[0]},{b[1]}"
    r = httpx.get(
        f"{url}/route/v1/driving/{path}?overview=simplified&geometries=geojson",
        timeout=1.2,
        trust_env=False,
    )
    r.raise_for_status()
    return parse_osrm(r.json())


road = lru_cache(maxsize=256)(uncached_road)
pool = ThreadPoolExecutor(max_workers=4)


def routing(s, mode, speed, *, use_osrm=True):
    from .planner import distance

    if mode == "synthetic":
        return distance, {}
    url = os.getenv("OSRM_URL", "").rstrip("/") if use_osrm else ""
    private = {tuple(v["geo"]) for v in s["volunteers"] if "expires" in v}
    legs = {}
    pairs = {
        (x["id"], y["id"]): (tuple(point(x)), tuple(point(y)))
        for b in s["cases"]
        if b["status"] not in ("Completed", "Duplicate", "Cancelled")
        for x, y in (
            [
                (v, b)
                for v in s["volunteers"]
                if not v.get("outsideArea") and not v.get("gpsPaused")
            ]
            + [(b, c) for c in s["centres"]]
        )
    }

    def calc(pair):
        a, b = pair
        if mode == "road" and url and len(pairs) <= 48:
            try:
                if a in private:
                    if url != "http://127.0.0.1:5000":
                        raise ValueError("GPS requires local routing")
                    return uncached_road(url, a, b)
                return road(url, a, b)
            except (
                httpx.HTTPError,
                ValueError,
                KeyError,
                TypeError,
                IndexError,
                AttributeError,
            ):
                pass
        km = haversine(a, b)
        return dict(km=km, seconds=km * 3600 / speed, shape=[a, b], method="Estimate")

    values = (
        pool.map(calc, pairs.values())
        if mode == "road" and url
        else map(calc, pairs.values())
    )
    for (a, b), leg in zip(pairs, values):
        legs[a + "/" + b] = leg

    def metric(a, b):
        leg = legs[a["id"] + "/" + b["id"]]
        return round(leg["km"] * 100 if mode == "geographic" else leg["seconds"])

    return metric, legs
