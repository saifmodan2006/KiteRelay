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
    assert a.post("/api/position", json={**payload, "geo": [23, 91]}).status_code == 422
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


def test_worldwide_tracking_is_separate_from_rescue_routing(monkeypatch):
    from api import geo

    a = sign("asha")
    before = store.read()
    token = a.post("/api/consent").json()["consent"]
    fix = dict(
        consent=token, geo=[-73.98567, 40.74844], accuracy=14, timestamp=time.time()
    )
    for bad in ([-181, 42], [23, -91], [181, 42]):
        assert a.post("/api/position", json={**fix, "geo": bad}).status_code == 422
    assert a.post("/api/position", json=fix).status_code == 200

    def check(url, a, b):
        assert geo.valid(a) and geo.valid(b)
        raise ValueError("estimates")

    monkeypatch.setattr(geo, "road", check)
    monkeypatch.setattr(geo, "uncached_road", check)
    monkeypatch.setenv("OSRM_URL", "http://127.0.0.1:5000")
    data = client.get("/api/state?mode=road").json()
    v = data["volunteers"][0]
    assert v["outsideArea"] and v["geo"] == [-73.986, 40.748]
    assert all(not k.startswith("V1/") for k in data["legs"])
    assert all(row["blocked"]["V1"] == "outside service area" for row in data["plan"])
    cmd = dict(id="KR-101", v="V1", c="River", version=before["version"])
    assert client.post("/api/preview", json=cmd).status_code == 409
    assert (
        client.post(
            "/api/command", json=dict(**cmd, key=str(uuid4()), action="assign")
        ).status_code
        == 409
    )
    assert store.read() == before
    assert "-73.986" not in client.get("/api/replay").text
    a.post("/api/stop", json={"consent": token})
    assert "outsideArea" not in client.get("/api/state").json()["volunteers"][0]


def test_relay_end_to_end_without_external_access(monkeypatch, tmp_path):
    import ipaddress

    import httpx

    from tools import mobile, remote

    origin = "https://demo-kite-relay-test.trycloudflare.com"
    host = remote.link.search("INF | " + origin + " |")[1]
    monkeypatch.setattr(mobile, "dist", tmp_path)
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<html lang="en">')
    relay = mobile.gateway(ipaddress.ip_interface("127.0.0.1/32"), relay_host=host)
    phone = TestClient(relay, base_url=origin, client=("127.0.0.1", 1234))
    actual = httpx.AsyncClient

    def local_client(**kwargs):
        return actual(
            transport=httpx.ASGITransport(app=app, client=("127.0.0.1", 12345)),
            **kwargs,
        )

    monkeypatch.setattr(mobile.httpx, "AsyncClient", local_client)
    assert phone.get("/").status_code == 403
    phone.headers.update({"X-Forwarded-Proto": "https", "Origin": origin})
    assert "data-relay" in phone.get("/").text
    assert phone.get("/", headers={"Host": "other.test"}).status_code == 403
    assert phone.post("/api/login", json={"name": "admin"}).status_code == 403
    assert (
        phone.post(
            "/api/login", json={"name": "asha", "password": "temporary-test"}
        ).status_code
        == 200
    )
    assert phone.get("/api/state").status_code == 403
    assert phone.get("/api/field").status_code == 200
    token = phone.post("/api/consent", json={}).json()["consent"]
    assert (
        phone.post(
            "/api/position",
            json=dict(
                consent=token,
                geo=[151.2093, -33.8688],
                accuracy=19,
                timestamp=time.time(),
            ),
        ).status_code
        == 200
    )
    assert client.get("/api/state").json()["volunteers"][0]["geo"] == [151.209, -33.869]
    assert phone.post("/api/logout", json={}).status_code == 200
    assert not accounts.locations()[1]


def test_native_shift_is_bounded_and_revocable():
    phone = sign("asha")
    assert phone.post("/api/consent", json={"background": "false"}).status_code == 422
    grant = phone.post("/api/consent", json={"background": True}).json()
    assert grant["background"] is True
    session = accounts.sessions[phone.cookies[accounts.cookie]]
    assert session["shareUntil"] - session["last"] == 3600
    session["shareUntil"] = time.time() + 5
    fix = dict(
        consent=grant["consent"],
        geo=[72.555, 23.04],
        accuracy=15,
        timestamp=time.time(),
    )
    assert (
        phone.post("/api/position", json=fix).json()["expires"] == session["shareUntil"]
    )
    session["shareUntil"] = time.time() - 1
    assert phone.post("/api/position", json=fix).status_code == 403
    assert "fix" not in session and "consent" not in session
    grant = phone.post("/api/consent", json={"background": True}).json()
    phone.post("/api/stop", json={"consent": grant["consent"]})
    assert (
        phone.post(
            "/api/position", json={**fix, "consent": grant["consent"]}
        ).status_code
        == 403
    )
    assert not phone.post("/api/consent", json={}).json()["background"]
    assert "shareUntil" not in session
    phone.post("/api/logout")


def test_web_interruption_and_last_known_privacy():
    phone = sign("asha")
    grant = phone.post("/api/consent", json={"web": True}).json()
    entry = accounts.sessions[phone.cookies[accounts.cookie]]
    assert grant["until"] - entry["last"] == 3600
    body = dict(
        consent=grant["consent"],
        seq=1,
        geo=[72.5715, 23.0555],
        accuracy=12,
        timestamp=time.time(),
    )
    assert phone.post("/api/position", json=body).status_code == 200
    assert (
        phone.post("/api/pause", json=dict(consent=grant["consent"], seq=2)).status_code
        == 200
    )
    state = client.get("/api/state?mode=road").json()
    volunteer = state["volunteers"][0]
    assert volunteer["gpsPaused"] and volunteer["locationUpdatedAt"] == int(
        body["timestamp"]
    )
    assert all(not key.startswith("V1/") for key in state["legs"])
    assert (
        client.post(
            "/api/preview",
            json=dict(id="KR-101", v="V1", c="River", version=state["version"]),
        ).status_code
        == 409
    )
    entry["last"] -= 6
    assert phone.post("/api/position", json=body).status_code == 409
    assert phone.post("/api/position", json={**body, "seq": 3}).status_code == 200
    assert not phone.post(
        "/api/pause", json=dict(consent=grant["consent"], seq=2)
    ).json()["paused"]
    entry["last"] -= grant["pauseAfter"] + 1
    assert accounts.locations()[1]["V1"]["gpsPaused"]
    entry["fix"]["expires"] = time.time() - 1
    assert accounts.locations()[1]["V1"] == {"gpsPaused": True}
    assert "locationUpdatedAt" not in client.get("/api/state").json()["volunteers"][0]
    assert (
        phone.post(
            "/api/position",
            json={**body, "seq": 4, "timestamp": time.time() - grant["pauseAfter"] - 1},
        ).status_code
        == 409
    )
    assert (
        phone.post(
            "/api/position", json={**body, "seq": 4, "timestamp": time.time()}
        ).status_code
        == 200
    )
    entry["shareUntil"] = time.time() - 1
    assert accounts.locations()[1] == {}
    assert phone.post("/api/position", json={**body, "seq": 5}).status_code == 403
