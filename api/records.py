"""DynamoDB record layout. The board key is an ordered index, not a data dump."""

import json
import time
from uuid import uuid4

GROUPS = ("cases", "volunteers", "centres")
LAYOUT = "records-v1"


class StorageError(RuntimeError):
    """The database could not supply one complete, consistent snapshot."""


def encode(value):
    payload = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    if len(payload.encode()) >= 390_000:
        raise ValueError("A record is full. Archive the demo before retrying.")
    return {"S": payload}


def split(state, namespace):
    # Keep extension fields (e.g. application settings) round-trippable.
    meta = {k: v for k, v in state.items() if k not in (*GROUPS, "events", "version")}
    rows = {}
    ids = {}
    for group in GROUPS:
        ids[group] = [entity["id"] for entity in state[group]]
        if len(set(ids[group])) != len(ids[group]):
            raise StorageError("Duplicate record ID")
        for entity in state[group]:
            rows[f"{namespace}/{group}/{entity['id']}"] = encode(entity)
    for number, event in enumerate(state["events"]):
        rows[f"{namespace}/events/{number}"] = encode(event)
    header = {
        "pk": {"S": "board"},
        "layout": {"S": LAYOUT},
        "revision": {"N": str(state["version"])},
        "namespace": {"S": namespace},
        "indexData": encode(dict(ids=ids, events=len(state["events"]), meta=meta)),
    }
    return header, rows


def fetch(db, table, keys):
    rows = {}
    for start in range(0, len(keys), 100):
        chunk = keys[start : start + 100]
        pending = {
            table: {
                "Keys": [{"pk": {"S": key}} for key in chunk],
                "ConsistentRead": True,
            }
        }
        for attempt in range(6):
            response = db.batch_get_item(RequestItems=pending)
            for row in response.get("Responses", {}).get(table, []):
                rows[row["pk"]["S"]] = row["payload"]
            pending = response.get("UnprocessedKeys")
            if not pending:
                break
            time.sleep(0.01 * 2**attempt)
        if any(key not in rows for key in chunk):
            raise StorageError("Incomplete database snapshot")
    return rows


def unpack(db, table, header):
    if header.get("layout") != {"S": LAYOUT}:
        raise StorageError("Unknown board layout")
    namespace = header["namespace"]["S"]
    index = json.loads(header["indexData"]["S"])
    keys = {
        group: [f"{namespace}/{group}/{key}" for key in index["ids"][group]]
        for group in GROUPS
    }
    keys["events"] = [f"{namespace}/events/{n}" for n in range(index["events"])]
    rows = fetch(db, table, [key for group in keys.values() for key in group])
    state = index["meta"]
    state["version"] = int(header["revision"]["N"])
    for group, ids in keys.items():
        state[group] = [json.loads(rows[key]["S"]) for key in ids]
    return state, rows


def put(table, item, **conditions):
    return {"Put": {"TableName": table, "Item": item, **conditions}}


def changed(table, rows, previous):
    return [
        put(table, {"pk": {"S": key}, "payload": value})
        for key, value in rows.items()
        if previous.get(key) != value
    ]


def publish(db, table, state, legacy=None):
    """Publish either a new seed or an explicit conversion of a legacy board."""
    header, rows = split(state, uuid4().hex)
    writes = changed(table, rows, {})
    condition = {"ConditionExpression": "attribute_not_exists(pk)"}
    if legacy is not None:
        condition = {
            "ConditionExpression": "rev = :old AND payload = :original",
            "ExpressionAttributeValues": {
                ":old": legacy["rev"],
                ":original": legacy["payload"],
            },
        }
    # Large migrations stage rows under a fresh, invisible namespace. The old
    # board remains authoritative until the final conditional transaction.
    while len(writes) > 99:
        db.transact_write_items(TransactItems=writes[:100])
        writes = writes[100:]
    db.transact_write_items(TransactItems=[*writes, put(table, header, **condition)])
