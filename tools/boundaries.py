"""Attach only complete OSM taluka rings exported by osmium."""

import json
from pathlib import Path

src = Path(".mapcache/divisions.geojson")
dest = Path("public/ahmedabad.geojson")
base = json.loads(dest.read_text("utf8"))
features = [f for f in base["features"] if f["properties"]["kind"] != "boundary"]
for f in json.loads(src.read_text("utf8"))["features"]:
    properties = f["properties"]
    if properties.get("admin_level") != "6" or f["geometry"]["type"] != "MultiPolygon":
        continue
    rings = [
        [[round(x, 5), round(y, 5)] for x, y in ring]
        for polygon in f["geometry"]["coordinates"]
        for ring in polygon
    ]
    features.append(
        dict(
            type="Feature",
            properties=dict(kind="boundary", name=properties["name"]),
            geometry=dict(type="MultiLineString", coordinates=rings),
        )
    )
assert any(f["properties"]["kind"] == "boundary" for f in features)
dest.write_text(
    json.dumps(
        dict(type="FeatureCollection", features=features), separators=(",", ":")
    ),
    encoding="utf8",
)
