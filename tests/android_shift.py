"""End-to-end test on a disposable KiteRelay_API35 emulator only, never on a phone."""

import ipaddress
import os
import re
import secrets
import subprocess
import tempfile
import threading
import time
import uuid
import xml.etree.ElementTree as ET
from pathlib import Path

import httpx
import uvicorn

from api import accounts, store
from tools import mobile

app_id = "org.kiterelay.field.test"


def adb(*args):
    return subprocess.check_output(
        ["adb", "-s", "emulator-5562", *args], text=True, timeout=45
    ).strip()


def shell(cmd):
    return adb("shell", cmd)


def wait(test, seconds=30):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if test():
            return
        time.sleep(1)
    raise AssertionError("Timed out waiting for " + str(test))


def nodes():
    shell("uiautomator dump /sdcard/kr.xml")
    return ET.fromstring(shell("cat /sdcard/kr.xml")).findall(".//node")


def tap(n):
    a, b, c, d = map(int, re.findall(r"\d+", n.attrib["bounds"]))
    return f"input tap {(a + c) // 2} {(b + d) // 2}"


def run(password):
    assert "KiteRelay_API35" in adb("emu", "avd", "name")
    adb("reverse", "tcp:8444", "tcp:8444")
    shell(
        "locksettings set-disabled false; settings put secure lock_screen_lock_after_timeout 0"
    )
    shell(f"pm clear {app_id}")
    shell(
        ";".join(
            f"pm grant {app_id} android.permission.{p}"
            for p in (
                "ACCESS_COARSE_LOCATION",
                "ACCESS_FINE_LOCATION",
                "POST_NOTIFICATIONS",
            )
        )
    )
    shell(
        "input keyevent 224; input keyevent 82; am start -W -n "
        + app_id
        + "/org.kiterelay.field.MainActivity"
    )
    base = "http://127.0.0.1:8045/api/"
    desk = httpx.Client(base_url=base, trust_env=False, timeout=15)
    desk.post(
        "login", json=dict(name="dispatcher", password=password)
    ).raise_for_status()

    def volunteer():
        return desk.get("state").raise_for_status().json()["volunteers"][0]

    def fix(lon, lat):
        adb("emu", "geo", "fix", str(lon), str(lat), "0", "10", "1")

    controls = nodes()
    fields = [n for n in controls if n.get("class") == "android.widget.EditText"]
    button = next(n for n in controls if n.get("text") == "Start sharing")
    consent = next(n for n in controls if n.get("class") == "android.widget.CheckBox")
    assert button.get("enabled") == "false" and consent.get("checked") == "false"
    assert not accounts.locations()[1]
    print("PASS default off, Start disabled", flush=True)
    assert len(fields) == 3
    shell(
        "; ".join(
            [
                tap(fields[0]),
                "input text https://127.0.0.1:8444",
                "input keyevent 61",
                "input text asha",
                "input keyevent 61",
                "input text " + password,
                "input keyevent 4",
            ]
        )
    )
    time.sleep(1)
    shell(tap(consent) + "; " + tap(button))
    try:
        wait(lambda: any(x.get("consent") for x in accounts.sessions.values()), 25)
        print("PASS native HTTPS volunteer session and grant", flush=True)
        shell("input keyevent 3")

        def received(lon, lat):
            fix(lon, lat)
            time.sleep(1)
            return volunteer()["geo"] == [round(lon, 3), round(lat, 3)]

        wait(lambda: received(72.53812, 23.05412), 40)
        print("PASS switched to launcher, dispatcher received rounded fix", flush=True)
        shell("input keyevent 223")
        time.sleep(12)
        assert "mWakefulness=Asleep" in shell("dumpsys power") or "state=OFF" in shell(
            "dumpsys display"
        )
        assert "showing=true" in shell("dumpsys window policy")
        wait(lambda: received(72.54912, 23.06512), 45)
        print("PASS screen locked and off, dispatcher received second fix", flush=True)
        shell(
            "input keyevent 224; input keyevent 82; cmd statusbar expand-notifications"
        )
        time.sleep(2)
        shell("cmd statusbar expand-notifications")
        time.sleep(1)
        controls = nodes()
        stop = next(
            (n for n in controls if n.get("text", "").lower() == "stop sharing"), None
        )
        if stop is None:
            expand = next(
                n for n in controls if "expand_button" in n.get("resource-id", "")
            )
            shell(tap(expand))
            controls = nodes()
            stop = next(
                n for n in controls if n.get("text", "").lower() == "stop sharing"
            )
        shell(tap(stop))
        wait(lambda: not accounts.locations()[1])
        assert "expires" not in volunteer()
        fix(72.555, 23.077)
        time.sleep(3)
        assert not accounts.locations()[1]
        assert "ShiftService" not in shell("dumpsys activity services " + app_id)
        print("PASS notification Stop removed fix and stopped service", flush=True)
    except Exception:
        print(
            [
                (n.get("text", "")[:48], n.get("resource-id"))
                for n in nodes()
                if n.get("text")
                and n.get("class") != "android.widget.EditText"
                and password not in n.get("text")
            ][:18],
            flush=True,
        )
        raise
    finally:
        shell(
            "cmd statusbar collapse; input keyevent 224; am force-stop " + app_id + ""
        )
        adb("reverse", "--remove", "tcp:8444")


def main():
    assert store.local and not os.getenv("DYNAMO_URL")
    assert "KiteRelay_API35" in adb("emu", "avd", "name")
    with tempfile.TemporaryDirectory() as tmp:
        accounts.accounts = Path(tmp) / "accounts.json"
        pw = secrets.token_hex(10)
        accounts.provision(accounts.accounts, {name: pw for name in accounts.roles})
        store.table = "KRAndroidTest" + uuid.uuid4().hex
        store.init()
        servers = []
        try:
            directory = accounts.directory / "mobile" / "127.0.0.1"
            _ca, cert, key = mobile.certificates(
                directory, ipaddress.ip_address("127.0.0.1")
            )
            interface = ipaddress.ip_interface("127.0.0.1/32")
            for app, port, opts in [
                ("api.main:app", 8045, {}),
                (
                    mobile.gateway(interface, 8444, 8045),
                    8444,
                    dict(ssl_keyfile=str(key), ssl_certfile=str(cert)),
                ),
            ]:
                server = uvicorn.Server(
                    uvicorn.Config(
                        app,
                        host="127.0.0.1",
                        port=port,
                        proxy_headers=False,
                        log_level="warning",
                        **opts,
                    )
                )
                threading.Thread(target=server.run, daemon=True).start()
                servers.append(server)
                wait(lambda: server.started, 10)
            run(pw)
        finally:
            for server in servers:
                server.should_exit = True
            store.db.delete_table(TableName=store.table)


if __name__ == "__main__":
    main()
