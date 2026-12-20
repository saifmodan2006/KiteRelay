import itertools
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from random import Random

import pytest
from fastapi.testclient import TestClient

from api import accounts, store
from api.main import app, handler
from api.planner import example, free, plan
from benchmark import generate

client = TestClient(app, base_url="http://localhost", client=("127.0.0.1", 50000))


@pytest.fixture(scope="module", autouse=True)
def isolated(tmp_path_factory):
    original = accounts.accounts
    accounts.accounts = tmp_path_factory.mktemp("auth") / "accounts.json"
    accounts.provision(
        accounts.accounts, {name: "temporary-test" for name in accounts.roles}
    )
    assert (
        client.post(
            "/api/login", json={"name": "admin", "password": "temporary-test"}
        ).status_code
        == 200
    )
    store.table = "KRTest" + uuid.uuid4().hex
    store.init()
    yield
    store.db.delete_table(TableName=store.table)
    accounts.accounts = original
    accounts.sessions.clear()
    accounts.revision = 0


@pytest.fixture(autouse=True)
def fresh():
    store.db.put_item(
        TableName=store.table, Item=store.board(example(int(time.time())))
    )


def send(action, status=200, **kw):
    body = {
        "key": str(uuid.uuid4()),
        "action": action,
        "version": store.read()["version"],
        **kw,
    }
    res = client.post("/api/command", json=body)
    assert res.status_code == status, res.text
    return res.json()


def test_reconfirm_preserves_unavailable_and_reserved():
    send("assign", id="KR-101", v="V1", c="River")
    send("resource", id="V2", available=False, supports=["Raptor"])
    board = store.read()
    for r in board["volunteers"] + board["centres"]:
        r["updated"] -= 3601
    store.db.put_item(TableName=store.table, Item=store.board(board))
    send("reconfirm")
    after = store.read()
    assert after["volunteers"][1] == board["volunteers"][1]
    assert after["volunteers"][0]["task"] == "KR-101"
    assert after["centres"][0]["reserved"] == 1
    assert after["centres"][1]["updated"] > board["centres"][1]["updated"]
    send("reconfirm", 409)


def test_counterfactual():
    before = store.read()
    args = dict(version=0, id="KR-101", v="V1", c="Garden")
    assert client.post("/api/preview", json=args).json() == {
        "remaining": 0,
        "waiting": ["KR-102"],
    }
    args["c"] = "River"
    assert client.post("/api/preview", json=args).json() == {
        "remaining": 1,
        "waiting": [],
    }
    assert store.read() == before
    send("assign", **args)
    assert client.post("/api/preview", json=args).status_code == 409


def test_optimal():
    s = example(0)
    assert [r["pick"]["c"] for r in plan(s, 0)] == ["River", "Garden"]
    assert not plan(s, 0, True)[1]["pick"]
    assert "stale" in plan(s, 3600)[0]["why"]
    rng = Random(72)
    for _ in range(100):
        s = generate(rng, 3)
        rows = plan(s, 0)

        def score(options):
            chosen = [o for o in options if o]
            return (-len(chosen), sum(o["cost"] for o in chosen))

        def valid(os):
            vs = [o["v"] for o in os if o]
            return len(vs) == len(set(vs)) and all(
                sum(1 for o in os if o and o["c"] == c["id"]) <= free(c)
                for c in s["centres"]
            )

        assert score([r["pick"] for r in rows]) == min(
            score(os)
            for os in itertools.product(*[[None] + r["options"] for r in rows])
            if valid(os)
        )


def test_lost_and_review():
    key = str(uuid.uuid4())
    m = dict(key=key, description="Caught in string", version=-1)
    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(lambda _: send("report", **m), range(2)))
    assert responses[0] == responses[1]
    send("report", 409, **{**m, "description": "other"})
    assert len(store.read()["cases"]) == 3
    i = responses[0]["id"]
    assert store.read()["cases"][-1]["related"][0]["score"] == 100
    send("merge", id=i, target="KR-101")
    assert store.read()["cases"][-1]["status"] == "Duplicate"
    send("report", 422, zone="invalid")


@pytest.mark.parametrize(
    "other", [("KR-101", "V1", "Garden"), ("KR-102", "V2", "Garden")]
)
def test_race(other):
    def post(t):
        i, v, c = t
        return client.post(
            "/api/command",
            json=dict(
                action="assign", key=str(uuid.uuid4()), version=0, id=i, v=v, c=c
            ),
        ).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(post, [("KR-101", "V1", "Garden"), other])) == [200, 409]
    assert store.read()["centres"][1]["reserved"] == 1
    send("assign", 409, id="KR-101", v="V1", c="Garden")


def test_handover():
    i = "KR-102"
    send("assign", id=i, v="V2", c="Garden")
    send("resource", 409, id="V2", available=False, supports=["Raptor"])
    send("assign", 409, id="KR-101", v="V2", c="River")
    send("accept", id=i)
    send("transit", id=i)
    before = store.read()
    send("handover", 409, id=i, code="bad")
    assert before == store.read()
    code = before["cases"][1]["code"]
    m = dict(id=i, key=str(uuid.uuid4()), code=code, version=before["version"])
    assert send("handover", **m) == send("handover", **m)
    send("handover", 409, id=i, code=code)
    s = store.read()
    assert (
        not s["volunteers"][1]["task"]
        and s["centres"][1]["occupied"] == 1
        and not s["centres"][1]["reserved"]
    )


def test_stale():
    send("resource", id="V1", available=False, supports=["Small bird"])
    for rev in [0, 1]:
        send("assign", 409, id="KR-101", v="V1", c="River", version=rev)


def test_lambda():
    assert (
        handler(
            {
                "version": "2.0",
                "rawPath": "/api/health",
                "rawQueryString": "",
                "headers": {},
                "requestContext": {
                    "http": {
                        "method": "GET",
                        "path": "/api/health",
                        "sourceIp": "127.0.0.1",
                    }
                },
            },
            None,
        )["statusCode"]
        == 200
    )
