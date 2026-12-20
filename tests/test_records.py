"""Exercise the real local DynamoDB API using disposable tables only."""

import time
from uuid import uuid4

import pytest

from api import records, store
from api.domain import Command
from api.planner import example


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    monkeypatch.setattr(store, "table", "KRRecords" + uuid4().hex)
    store.init()
    try:
        yield
    finally:
        store.db.delete_table(TableName=store.table)


def report():
    return Command(key=uuid4(), action="report", description="પક્ષી", zone="River West")


def test_separate_items_and_resume():
    cmd = report()
    result = store.execute(cmd)
    before, header, rows = store.snapshot()
    ns = header["namespace"]["S"]
    assert "payload" not in header
    assert f"{ns}/cases/{result['id']}" in rows
    assert f"{ns}/volunteers/V1" in rows
    assert f"{ns}/centres/River" in rows
    assert f"{ns}/events/0" in rows
    assert store.item(str(cmd.key))
    store.init()
    assert store.execute(cmd) == result
    assert store.read() == before


def test_convert_large_legacy_board_with_receipt():
    original = example(int(time.time()))
    original["events"] = [
        {"id": "KR-101", "at": n, "action": "demo", "detail": ""} for n in range(204)
    ]
    original["custom"] = {"locale": "gu"}
    store.db.put_item(TableName=store.table, Item=store.board(original))
    cmd = report()
    result = store.execute(cmd)
    before = store.read()
    assert store.migrate()
    assert not store.migrate()
    assert store.execute(cmd) == result
    assert store.read() == before
    assert store.execute(report())["version"] == before["version"] + 1


def test_conflicting_migration_preserves_committed_report():
    store.db.put_item(
        TableName=store.table, Item=store.board(example(int(time.time())))
    )
    old, header, _ = store.snapshot()
    result = store.execute(report())
    with pytest.raises(store.db.exceptions.TransactionCanceledException):
        records.publish(store.db, store.table, old, legacy=header)
    assert store.read()["cases"][-1]["id"] == result["id"]


def test_missing_record_does_not_reseed():
    _, header, rows = store.snapshot()
    key = next(iter(rows))
    store.db.delete_item(TableName=store.table, Key={"pk": {"S": key}})
    with pytest.raises(records.StorageError):
        store.read()
    assert store.item("board") == header


def test_read_retries_after_concurrent_edit(monkeypatch):
    original = store.db.batch_get_item
    calls = []

    def racing_read(**kw):
        result = original(**kw)
        if not calls:
            calls.append(True)
            store.execute(report())
        return result

    monkeypatch.setattr(store.db, "batch_get_item", racing_read)
    state = store.read()
    assert state["version"] == 1
    assert len(state["cases"]) == 3
    assert state["events"][-1]["id"] == state["cases"][-1]["id"]


def test_partial_batch_retries_only_missing_keys(monkeypatch):
    original = store.db.batch_get_item
    counts = []

    def partial(RequestItems):
        keys = RequestItems[store.table]["Keys"]
        counts.append(len(keys))
        if len(counts) > 1:
            return original(RequestItems=RequestItems)
        result = original(
            RequestItems={store.table: {"Keys": keys[:-1], "ConsistentRead": True}}
        )
        result["UnprocessedKeys"] = {
            store.table: {"Keys": keys[-1:], "ConsistentRead": True}
        }
        return result

    monkeypatch.setattr(store.db, "batch_get_item", partial)
    assert len(store.read()["centres"]) == 2
    assert counts == [6, 1]


def test_board_can_grow_past_old_limit():
    state = example(int(time.time()))
    state["events"] = [
        {"id": "KR-101", "at": i, "action": "demo", "detail": "x" * 1800}
        for i in range(200)
    ]
    # Stay just below the old guard, then grow across it without
    # requiring a single oversized entity or a 200-item transaction.
    while len(records.encode(state)["S"].encode()) < 389_000:
        state["events"].append(
            {"id": "KR-101", "at": 0, "action": "demo", "detail": "x" * 200}
        )
    store.db.put_item(TableName=store.table, Item=store.board(state))
    store.migrate()
    for _ in range(5):
        store.execute(report())
    after = store.read()
    with pytest.raises(ValueError, match="Demo storage full"):
        store.board(after)
    assert after["version"] == 5
    assert after["events"][:-5] == state["events"]
