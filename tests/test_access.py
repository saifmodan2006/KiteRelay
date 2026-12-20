import time
from uuid import uuid4

from fastapi.testclient import TestClient

from api import accounts, store
from api.main import app
from tests.test_api import client, fresh, isolated, send  # noqa:F401


def sign(name=None):
    c = TestClient(app, base_url="http://localhost", client=("127.0.0.1", 50000))
    if name:
        r = c.post("/api/login", json={"name": name, "password": "temporary-test"})
        assert r.status_code == 200 and "httponly" in r.headers["set-cookie"].lower()
    return c


def test_roles_and_task_ownership():
    guest = sign()
    assert guest.get("/api/state").status_code == 403
    assert (
        guest.post("/api/login", json=dict(name="admin", password="bad")).status_code
        == 401
    )
    dispatcher = sign("dispatcher")
    assert dispatcher.get("/api/state").status_code == 200
    assert (
        dispatcher.post(
            "/api/command", json=dict(action="discharge", key=str(uuid4()), id="Garden")
        ).status_code
        == 403
    )
    body = dict(
        action="assign", key=str(uuid4()), version=0, id="KR-101", v="V1", c="River"
    )
    a, d = sign("asha"), sign("dev")
    assert (
        a.get("/api/state").status_code == 403
        and a.get("/api/replay").status_code == 403
    )
    assert a.post("/api/command", json=body).status_code == 403
    assert dispatcher.post("/api/command", json=body).status_code == 200
    task = a.get("/api/field").json()["task"]
    assert (
        task["id"] == "KR-101"
        and "code" not in task
        and d.get("/api/field").json()["task"] is None
    )
    accept = dict(key=str(uuid4()), action="accept", version=1, id=task["id"])
    assert d.post("/api/command", json=accept).status_code == 403
    assert a.post("/api/command", json=accept).status_code == 200
    a.post("/api/logout")
    assert a.get("/api/field").status_code == 403


def test_private_consent_and_retention():
    a = sign("asha")
    assert client.post("/api/consent").status_code == 403
    assert (
        a.post("/api/consent", headers={"origin": "http://localhost:4500"}).status_code
        == 403
    )
    before = store.read()
    payload = dict(
        consent="", geo=[72.557837, 23.038232], accuracy=20, timestamp=time.time()
    )
    assert a.post("/api/position", json=payload).status_code == 403
    payload["consent"] = a.post("/api/consent").json()["consent"]
    assert a.post("/api/position", json={**payload, "accuracy": 400}).status_code == 422
    assert a.post("/api/position", json={**payload, "geo": [23, 72]}).status_code == 422
    assert a.post("/api/position", json=payload).status_code == 200
    assert a.post("/api/position", json=payload).status_code == 429
    assert client.get("/api/state").json()["volunteers"][0]["geo"] == [72.558, 23.038]
    assert store.read() == before
    assert "72.558" not in sign().get("/api/track/KR-101").text
    send("assign", id="KR-101", v="V1", c="River")
    assert "72.558" not in client.get("/api/replay").text
    a.post("/api/stop", json={"consent": payload["consent"]})
    assert not accounts.locations()[1]
    assert a.post("/api/position", json=payload).status_code == 403
    for method in ["expiry", "logout"]:
        payload["consent"] = a.post("/api/consent").json()["consent"]
        assert a.post("/api/position", json=payload).status_code == 200
        if method == "expiry":
            accounts.sessions[a.cookies[accounts.cookie]]["fix"]["expires"] = (
                time.time() - 1
            )
        else:
            a.post("/api/logout")
        assert accounts.locations()[1] == {}


def test_road_service_with_local_fixture(monkeypatch):
    import os

    from api.geo import ANCHORS, uncached_road

    if os.getenv("OSRM_URL"):
        data = uncached_road(
            os.environ["OSRM_URL"], tuple(ANCHORS["V1"]), tuple(ANCHORS["Garden East"])
        )
        assert (
            data["method"] == "OSRM" and len(data["shape"]) > 2 and data["seconds"] > 0
        )
    else:
        from api.geo import routing

        _, legs = routing(store.read(), "road", 24)
        assert legs and all(x["method"] == "Estimate" for x in legs.values())
