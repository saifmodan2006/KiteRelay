import json
from itertools import product
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from api import geo, store
from api.main import app
from api.planner import block, example, plan
from tests.test_api import client, fresh, isolated, send  # noqa: F401
from tools.scenes import dataset, inputs


def test_legacy_and_bounds():
    before = store.read()
    s = client.get("/api/state").json()
    assert s["cases"][0]["geo"] == geo.ANCHORS["Garden East"]
    assert store.read() == before
    for p in [[23, 72], [181, 0], [72.51, 90]]:
        send("report", 409, geo=p, description="test")
    assert geo.haversine([0, 0], [0, 1]) == pytest.approx(111.195, abs=0.001)
    assert not geo.valid([float("nan"), 23])
    assert client.get("/api/state?speed=0").status_code == 422
    assert client.get("/api/state?since=0").json()["unchanged"]
    assert block(dict(locationUpdatedAt=0), {}, 3600) == "location stale"


def test_private_stream_and_redacted_replay():
    other = TestClient(app)
    for endpoint in ["state", "replay"]:
        assert other.get("/api/" + endpoint).status_code == 403
    assert (
        client.get("/api/state", headers={"Origin": "https://example.org"}).status_code
        == 403
    )
    assert (
        other.post(
            "/api/command", json=dict(action="assign", key=str(uuid4()))
        ).status_code
        == 403
    )
    with client.websocket_connect("ws://localhost/api/live") as sock:
        assert sock.receive_json()["version"] == 0
        result = send(
            "report",
            geo=[72.57671, 23.0919],
            description="private notes",
            priority="Critical",
        )
        sock.send_text("sync")
        msg = sock.receive_json()
        assert msg["version"] == 1 and msg["events"][0]["uid"] == "1-0"
        assert "private" not in str(msg)
    item = other.get("/api/track/" + result["id"]).json()["cases"][0]
    assert item["geo"] == [72.58, 23.09] and "description" not in item
    send("assign", id="KR-101", v="V1", c="River")
    before = store.read()
    frames = client.get("/api/replay").json()
    assert [f["version"] for f in frames] == [1, 2]
    assert "code" not in str(frames) and "private notes" not in str(frames)
    assert store.read() == before
    assert (
        client.post(
            "/api/preview", json=dict(version=0, id="KR-101", v="V1", c="River")
        ).status_code
        == 409
    )


def test_route_providers(monkeypatch):
    a, b = geo.ANCHORS["V1"], geo.ANCHORS["Garden East"]
    good = dict(
        code="Ok",
        routes=[dict(distance=5000, duration=600, geometry=dict(coordinates=[a, b]))],
    )
    assert geo.parse_osrm(good)["km"] == 5
    for bad in [
        dict(code="NoRoute"),
        dict(code="Ok", routes=[dict(geometry=dict(coordinates=[[0, 0], a]))]),
    ]:
        with pytest.raises(ValueError):
            geo.parse_osrm(bad)
    s = example(0)
    monkeypatch.setenv("OSRM_URL", "http://127.0.0.1:5000")

    def down(*args):
        raise geo.httpx.ReadTimeout("down")

    monkeypatch.setattr(geo, "road", down)
    m, legs = geo.routing(s, "road", 24)
    assert all(x["method"] == "Estimate" for x in legs.values())
    assert m(s["volunteers"][0], s["cases"][0]) == round(geo.haversine(a, b) * 150)
    monkeypatch.setattr(geo, "road", lambda *args: geo.parse_osrm(good))
    m, legs = geo.routing(s, "road", 24)
    assert m(s["volunteers"][0], s["cases"][0]) == 600


def test_isolation_and_pack():
    before = store.read()
    data = json.loads(Path("public/scenarios.json").read_text())
    assert json.loads(json.dumps(dataset())) == data
    r = client.post("/api/scenario", json=inputs(0)).json()
    assert [sum(bool(o["pick"]) for o in r[k]) for k in ["nearest", "relay"]] == [1, 2]
    assert json.loads(json.dumps(r)) == data["records"][0]["result"]
    assert store.read() == before
    assert all("code" not in b for f in data["frames"] for b in f["cases"])


@pytest.mark.parametrize("mode", ["geographic", "time"])
@pytest.mark.parametrize("priority", [False, True])
def test_exhaustive_geographic_objective(mode, priority):
    s = geo.Scenario(**inputs(2)).board()
    metric, _ = geo.routing(s, mode, 24)
    rows = plan(s, 0, metric=metric, priority=priority)

    def objective(picks):
        chosen = [(s["cases"][i]["priority"], p) for i, p in enumerate(picks) if p]
        return (
            len(chosen),
            sum(k == "Critical" for k, p in chosen) if priority else 0,
            sum(k == "High" for k, p in chosen) if priority else 0,
            -sum(p["cost"] for k, p in chosen),
        )

    def feasible(ps):
        vs = [p["v"] for p in ps if p]
        return len(set(vs)) == len(vs) and all(
            sum(1 for p in ps if p and p["c"] == c["id"]) <= c["max"]
            for c in s["centres"]
        )

    options = product(*[[None, *r["options"]] for r in rows])
    assert objective([r["pick"] for r in rows]) == max(
        objective(ps) for ps in options if feasible(ps)
    )
