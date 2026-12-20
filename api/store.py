"""Transactional dispatch records and immutable command receipts."""

import argparse
import hashlib
import json
import os
import time

import boto3

from . import records
from .domain import change, require
from .planner import example

table = os.getenv("TABLE", "KiteRelay")
local = not os.getenv("AWS_LAMBDA_FUNCTION_NAME")
db = boto3.client(
    "dynamodb",
    region_name=os.getenv("AWS_REGION", "ap-south-1"),
    **(
        dict(
            endpoint_url=os.getenv("DYNAMO_URL", "http://127.0.0.1:8042"),
            aws_access_key_id="demo",
            aws_secret_access_key="demo",
        )
        if local
        else {}
    ),
)


def init():
    try:
        db.create_table(
            TableName=table,
            BillingMode="PAY_PER_REQUEST",
            KeySchema=[dict(AttributeName="pk", KeyType="HASH")],
            AttributeDefinitions=[dict(AttributeName="pk", AttributeType="S")],
        )
    except db.exceptions.ResourceInUseException:
        pass
    db.get_waiter("table_exists").wait(TableName=table, WaiterConfig={"Delay": 1})
    read()


def item(key):
    return db.get_item(
        TableName=table, Key={"pk": {"S": key}}, ConsistentRead=True
    ).get("Item")


def board(s):
    payload = json.dumps(s, ensure_ascii=False, separators=(",", ":"))
    require(
        len(payload.encode()) < 390000,
        "Demo storage full. Archive board before retrying.",
    )
    return dict(pk={"S": "board"}, rev={"N": str(s["version"])}, payload={"S": payload})


def snapshot():
    for _ in range(6):
        header = item("board")
        if header is None:
            try:
                records.publish(db, table, example(int(time.time())))
            except db.exceptions.TransactionCanceledException:
                if not item("board"):
                    raise
            continue
        if "payload" in header:
            return json.loads(header["payload"]["S"]), header, None
        state, rows = records.unpack(db, table, header)
        # BatchGetItem can span transactions. Retry if any writer committed
        # between the first read of the index and the last batch.
        if item("board") == header:
            return state, header, rows
    raise records.StorageError("Board changed during read")


def read():
    return snapshot()[0]


def migrate():
    state, header, rows = snapshot()
    if rows is not None:
        return False
    records.publish(db, table, state, legacy=header)
    return True


def changes(state, header, previous):
    if previous is None:
        # Existing installations keep the original layout until --migrate.
        return [
            records.put(
                table,
                board(state),
                ConditionExpression="rev = :old",
                ExpressionAttributeValues={":old": header["rev"]},
            )
        ]
    updated, rows = records.split(state, header["namespace"]["S"])
    writes = records.changed(table, rows, previous)
    writes.append(
        records.put(
            table,
            updated,
            ConditionExpression="#version = :old AND #ns = :ns",
            ExpressionAttributeNames={"#version": "revision", "#ns": "namespace"},
            ExpressionAttributeValues={
                ":old": header["revision"],
                ":ns": header["namespace"],
            },
        )
    )
    return writes


def execute(m):
    key = str(m.key)
    digest = hashlib.sha256(m.model_dump_json().encode()).hexdigest()
    for _ in range(6):
        receipt = item(key)
        if receipt:
            require(receipt["digest"]["S"] == digest, "Request ID already used")
            return json.loads(receipt["result"]["S"])
        s, header, previous = snapshot()
        rev = s["version"]
        if m.action != "report" and m.version != rev:
            if item(key):
                continue
            raise ValueError("Board changed. Review the refreshed plan.")
        try:
            result = change(s, m, int(time.time()))
        except ValueError:
            # A parallel retry may have committed between our two reads.
            if item(key):
                continue
            raise
        writes = changes(s, header, previous)
        receipt_row = {
            "pk": {"S": key},
            "digest": {"S": digest},
            "result": {"S": json.dumps(result)},
        }
        writes.append(
            records.put(
                table, receipt_row, ConditionExpression="attribute_not_exists(pk)"
            )
        )
        require(len(writes) <= 100, "Too many changes for one transaction")
        try:
            db.transact_write_items(TransactItems=writes)
            return result
        except db.exceptions.TransactionCanceledException:
            time.sleep(0.025)
    raise ValueError("Board busy. Retry.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--migrate",
        action="store_true",
        help="Upgrade a backed-up legacy board to separate records",
    )
    mode.add_argument(
        "--status",
        action="store_true",
        help="Read storage metadata without creating a table",
    )
    args = parser.parse_args()
    if args.migrate:
        if not item("board"):
            raise SystemExit("No board to migrate")
        migrate()
    elif not args.status:
        init()
    header = item("board")
    if not header:
        raise SystemExit("No board found")
    print(
        table,
        header.get("layout", {"S": "legacy"})["S"],
        "revision",
        header.get("revision", header.get("rev"))["N"],
    )
