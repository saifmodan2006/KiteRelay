"""A bounded demo board + immutable command receipts, committed together."""

import hashlib
import json
import os
import time

import boto3
from botocore.config import Config

from .domain import change, require
from .planner import example

table = os.getenv("TABLE", "KiteRelay")
provider = os.getenv("STORAGE_PROVIDER") or (
    "dynamodb" if os.getenv("AWS_LAMBDA_FUNCTION_NAME") else "dynamodb_local"
)
if provider not in {"dynamodb_local", "dynamodb"}:
    raise ValueError("Unsupported storage provider for the rescue API")
local = provider == "dynamodb_local"
db = boto3.client(
    "dynamodb",
    region_name=os.getenv("AWS_REGION", "ap-south-1"),
    **(
        dict(
            endpoint_url=os.getenv("DYNAMO_URL") or "http://127.0.0.1:8042",
            aws_access_key_id="demo",
            aws_secret_access_key="demo",
            config=Config(
                connect_timeout=2,
                read_timeout=3,
                retries={"total_max_attempts": 2, "mode": "standard"},
                proxies={},
            ),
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


def read():
    x = item("board")
    if x:
        return json.loads(x["payload"]["S"])
    s = example(int(time.time()))
    try:
        db.put_item(
            TableName=table,
            Item=board(s),
            ConditionExpression="attribute_not_exists(pk)",
        )
    except db.exceptions.ConditionalCheckFailedException:
        return read()
    return s


def execute(m):
    key = str(m.key)
    omit = {
        k
        for k in ("geo", "priority")
        if getattr(m, k) == type(m).model_fields[k].default
    }
    digest = hashlib.sha256(m.model_dump_json(exclude=omit).encode()).hexdigest()
    for _ in range(6):
        receipt = item(key)
        if receipt:
            require(receipt["digest"]["S"] == digest, "Request ID already used")
            return json.loads(receipt["result"]["S"])
        s = read()
        rev = s["version"]
        if m.action != "report" and m.version != rev:
            if item(key):
                continue
            raise ValueError("Board changed. Review the refreshed plan.")
        try:
            first = len(s["events"])
            if m.action == "assign":
                from .accounts import check_assignment

                check_assignment(m.v)
            result = change(s, m, int(time.time()))
            s["schema"] = 2
            for index, event in enumerate(s["events"][first:]):
                event.update(uid=f"{rev + 1}-{index}", revision=rev + 1)
            s["events"] = s["events"][-500:]
            frame = json.dumps(
                dict(
                    version=rev + 1,
                    events=[
                        e for e in s["events"][-2:] if e.get("revision") == rev + 1
                    ],
                    cases=[
                        {
                            k: v
                            for k, v in b.items()
                            if k not in ("code", "description", "related", "image")
                        }
                        for b in s["cases"]
                    ],
                    volunteers=s["volunteers"],
                    centres=s["centres"],
                ),
                ensure_ascii=False,
                separators=(",", ":"),
            )
        except ValueError:
            # A parallel retry may have committed between our two reads.
            if item(key):
                continue
            raise
        try:
            db.transact_write_items(
                TransactItems=[
                    {
                        "Put": dict(
                            TableName=table,
                            Item={
                                "pk": {"S": f"replay-{(rev + 1) % 64}"},
                                "payload": {"S": frame},
                            },
                        )
                    },
                    {
                        "Put": dict(
                            TableName=table,
                            Item=board(s),
                            ConditionExpression="rev = :old",
                            ExpressionAttributeValues={":old": {"N": str(rev)}},
                        )
                    },
                    {
                        "Put": dict(
                            TableName=table,
                            Item=dict(
                                pk={"S": key},
                                digest={"S": digest},
                                result={"S": json.dumps(result)},
                            ),
                            ConditionExpression="attribute_not_exists(pk)",
                        )
                    },
                ]
            )
            return result
        except db.exceptions.TransactionCanceledException:
            time.sleep(0.025)
    raise ValueError("Board busy. Retry.")


if __name__ == "__main__":
    init()
