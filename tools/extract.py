"""Normalize manually acquired Overpass responses. Never fetch external tiles."""

import json
from collections import defaultdict
from pathlib import Path

groups = defaultdict(list)
places = {}
for file in ("osm", "places"):
    for e in json.loads(Path(".mapcache/" + file + ".json").read_text(encoding="utf8"))[
        "elements"
    ]:
        tag = e["tags"]
        name = tag.get("name:en", tag.get("name"))
        if (e["type"] == "node" or file == "places") and name and name.isascii():
            pos = e.get("center", e)
            if (
                "lon" in pos
                and 72.428 <= pos["lon"] <= 72.7
                and 22.945 <= pos["lat"] <= 23.155
            ):
                places.setdefault(name, [round(pos["lon"], 5), round(pos["lat"], 5)])
        if "geometry" not in e:
            continue
        pts = [[round(p["lon"], 5), round(p["lat"], 5)] for p in e["geometry"] if p]
        if len(pts) < 2:
            continue
        if "highway" in tag:
            key = (
                "bridge"
                if tag.get("bridge") == "yes"
                else "street"
                if tag["highway"] == "tertiary"
                else "major"
            )
            if name and (
                "Ellis" in name or "SG Highway" in name or "Ashram Road" in name
            ):
                places.setdefault(name, pts[len(pts) // 2])
        elif "waterway" in tag:
            key = "river"
        elif pts[0] == pts[-1] and len(pts) > 3:
            key = "park" if "leisure" in tag else "water"
        else:
            continue
        groups[key].append(pts)
features = []
for key, g in groups.items():
    poly = key in ("water", "park")
    features.append(
        dict(
            type="Feature",
            properties={"kind": key},
            geometry=dict(
                type="MultiPolygon" if poly else "MultiLineString",
                coordinates=[[p] for p in g] if poly else g,
            ),
        )
    )
for name, data in (
    ("ahmedabad.geojson", dict(type="FeatureCollection", features=features)),
    ("places.json", dict(sorted(places.items()))),
):
    Path(("src/geo/" if name == "places.json" else "public/") + name).write_text(
        json.dumps(data, separators=(",", ":")), encoding="utf8"
    )
print(len(places), [(key, len(g)) for key, g in groups.items()])
