"""Verify a report and capacity reservation through DynamoDB Local and SAM Local."""

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from secrets import token_urlsafe
from tempfile import TemporaryDirectory
from time import sleep
from urllib.request import urlopen
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]


def run(*args, **kwargs):
    return subprocess.run(args, check=True, text=True, **kwargs)


def request(client, path, body=None):
    result = client.get(path) if body is None else client.post(path, json=body)
    result.raise_for_status()
    return result.json()


def reserve(working):
    from fastapi.testclient import TestClient

    from api import accounts, store
    from api.main import app

    accounts.accounts = working / "accounts.json"
    password = token_urlsafe(24)
    accounts.provision(accounts.accounts, {"admin": password})
    store.init()
    with TestClient(
        app, base_url="http://localhost", client=("127.0.0.1", 50000)
    ) as admin:
        request(admin, "/api/login", {"name": "admin", "password": password})
        for case in store.read()["cases"]:
            request(
                admin,
                "/api/command",
                {
                    "action": "cancel",
                    "key": str(uuid4()),
                    "id": case["id"],
                    "version": store.read()["version"],
                },
            )
        with TestClient(app) as citizen:
            report = {
                "action": "report",
                "key": str(uuid4()),
                "bird": "Raptor",
                "description": "Synthetic SAM demonstration",
            }
            created = request(citizen, "/api/command", report)
            assert request(citizen, "/api/command", report) == created
        case_id = created["id"]
        state = request(admin, "/api/state")
        pick = next(row["pick"] for row in state["plan"] if row["id"] == case_id)
        assignment = {
            "action": "assign",
            "key": str(uuid4()),
            "version": state["version"],
            "id": case_id,
            "v": pick["v"],
            "c": pick["c"],
        }
        receipt = request(admin, "/api/command", assignment)
        assert request(admin, "/api/command", assignment) == receipt
    saved = store.read()
    assert sum(case["id"] == case_id for case in saved["cases"]) == 1
    assert sum(c["reserved"] for c in saved["centres"]) == 1
    assert any(v.get("task") == case_id for v in saved["volunteers"])
    print(
        f"Boto3 stored {case_id} and reserved {pick['v']} / {pick['c']} once at revision {saved['version']}.",
        flush=True,
    )
    return saved


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sam", default="sam", help="Path to the installed SAM CLI")
    args = parser.parse_args()
    network = f"kiterelay-sam-{uuid4().hex[:10]}"
    container = f"{network}-db"
    table = "KiteRelaySamDemo"
    with TemporaryDirectory(prefix="kiterelay-sam-") as tmp:
        working = Path(tmp)
        shutil.copyfile(ROOT / "template.yaml", working / "template.yaml")
        run(sys.executable, ROOT / "stage.py", working / "staging")
        env_file = working / "env.json"
        env_file.write_text(
            json.dumps(
                {
                    "Relay": {
                        "TABLE": table,
                        "STORAGE_PROVIDER": "dynamodb_local",
                        "DYNAMO_URL": "http://dynamodb:8000",
                    }
                }
            ),
            encoding="utf-8",
        )
        for name in (
            "AWS_PROFILE",
            "AWS_DEFAULT_PROFILE",
            "AWS_SESSION_TOKEN",
            "AWS_SECURITY_TOKEN",
        ):
            os.environ.pop(name, None)
        os.environ.update(
            AWS_ACCESS_KEY_ID="demo",
            AWS_SECRET_ACCESS_KEY="demo",
            AWS_REGION="ap-south-1",
            AWS_DEFAULT_REGION="ap-south-1",
            AWS_EC2_METADATA_DISABLED="true",
            AWS_CONFIG_FILE=str(working / "empty-config"),
            AWS_SHARED_CREDENTIALS_FILE=str(working / "empty-credentials"),
            SAM_CLI_TELEMETRY="0",
            STORAGE_PROVIDER="dynamodb_local",
            TABLE=table,
            OSRM_URL="",
        )
        run(args.sam, "--version")
        run(args.sam, "validate", "--lint", cwd=working)
        run(args.sam, "build", "--use-container", cwd=working)
        image = run(
            "docker",
            "compose",
            "config",
            "--images",
            "dynamodb",
            cwd=ROOT,
            capture_output=True,
        ).stdout.strip()
        run("docker", "network", "create", network, capture_output=True)
        created = False
        try:
            run(
                "docker",
                "run",
                "-d",
                "--name",
                container,
                "--network",
                network,
                "--network-alias",
                "dynamodb",
                "--publish",
                "127.0.0.1::8000",
                image,
                "-jar",
                "DynamoDBLocal.jar",
                "-sharedDb",
                "-dbPath",
                "/tmp",
                capture_output=True,
            )
            created = True
            port = (
                run("docker", "port", container, "8000/tcp", capture_output=True)
                .stdout.strip()
                .rsplit(":", 1)[1]
            )
            os.environ["DYNAMO_URL"] = f"http://127.0.0.1:{port}"
            for attempt in range(30):
                try:
                    with urlopen(os.environ["DYNAMO_URL"], timeout=1):
                        break
                except OSError as exc:
                    if getattr(exc, "code", None) == 400:
                        break
                    if attempt == 29:
                        raise
                    sleep(1)
            saved = reserve(working)
            invoked = run(
                args.sam,
                "local",
                "invoke",
                "Relay",
                "--docker-network",
                network,
                "--env-vars",
                env_file,
                "--event",
                ROOT / "tools/sam-health-event.json",
                "--parameter-overrides",
                "RelayTimeout=90",
                cwd=working,
                stdout=subprocess.PIPE,
            )
            if not invoked.stdout.strip():
                raise RuntimeError("SAM Local completed without a Lambda response")
            result = json.loads(invoked.stdout)
            health = json.loads(result["body"])
            assert result["statusCode"] == 200, result
            assert health == dict(
                table=table,
                reports=len(saved["cases"]),
                holds=1,
                occupied=0,
                revision=saved["version"],
                storage="DynamoDB Local",
            ), health
            print(
                "SAM Local verified the persisted revision and one treatment slot reservation.",
                flush=True,
            )
        finally:
            if created:
                subprocess.run(
                    ["docker", "rm", "-f", container],
                    check=False,
                    stdout=subprocess.DEVNULL,
                )
            subprocess.run(
                ["docker", "network", "rm", network],
                check=False,
                stdout=subprocess.DEVNULL,
            )


if __name__ == "__main__":
    main()
