"""Start only on explicit invocation. Publish only the field gateway."""

import argparse
import hashlib
import ipaddress
import os
import queue
import re
import socket
import subprocess
import threading
import time
from pathlib import Path

import httpx
import uvicorn

from tools.mobile import dist, gateway

version = "2026.12.2"
digest = "6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264"
binary = (
    Path(os.getenv("LOCALAPPDATA", Path.home() / ".local" / "share"))
    / "KiteRelay"
    / f"cloudflared-{version}.exe"
)
link = re.compile(r"https://([a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com)(?=\s|/|$)")


def verify():
    if (
        not binary.is_file()
        or hashlib.sha256(binary.read_bytes()).hexdigest() != digest
    ):
        raise SystemExit("Missing or unverified connector. Follow docs/remote.md.")
    if not (dist / "index.html").exists():
        raise SystemExit("Run npm run build first.")
    with httpx.Client(trust_env=False) as client:
        status = client.get("http://127.0.0.1:8043/api/session")
        if status.raise_for_status().json() != {"role": "guest"}:
            raise SystemExit("Unexpected local API.")
    if any(
        (Path.home() / ".cloudflared" / f"config.{ext}").exists()
        for ext in ("yml", "yaml")
    ):
        raise SystemExit(
            "Use a separate Windows profile without a cloudflared configuration."
        )


def launch():
    verify()
    # Own the origin socket before the connector starts. It can never route to Vite.
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        args = [
            str(binary),
            "tunnel",
            "--no-autoupdate",
            "--url",
            f"http://127.0.0.1:{port}",
        ]
        env = {
            k: v
            for k, v in os.environ.items()
            if not k.upper().startswith(("TUNNEL_", "CLOUDFLARED_"))
        }
        proc = subprocess.Popen(
            args,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            errors="replace",
            env=env,
        )
        found = queue.Queue(maxsize=1)
        ended = threading.Event()

        def read():
            announced = False
            for line in proc.stdout:
                match = link.search(line)
                if match and not announced:
                    announced = True
                    found.put(match[1])
            ended.set()

        threading.Thread(target=read, daemon=True).start()
        try:
            until = time.monotonic() + 45
            while found.empty():
                if ended.wait(0.2) or time.monotonic() > until:
                    raise SystemExit(
                        "Temporary HTTPS connection unavailable. Check internet access and try again."
                    )
            host = found.get_nowait()
            app = gateway(ipaddress.ip_interface("127.0.0.1/32"), port, relay_host=host)
            server = uvicorn.Server(
                uvicorn.Config(
                    app,
                    proxy_headers=False,
                    access_log=False,
                    timeout_keep_alive=20,
                    limit_concurrency=48,
                )
            )

            def monitor():
                ended.wait()
                server.should_exit = True

            threading.Thread(target=monitor, daemon=True).start()
            print(
                f"Volunteer sign-in https://{host}/\nKeep this window open. Press Ctrl+C to close public access.",
                flush=True,
            )
            server.run(sockets=[sock])
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument(
        "--check",
        action="store_true",
        help="Check local files and API without creating a tunnel",
    )
    mode.add_argument(
        "--publish",
        action="store_true",
        help="Open temporary public HTTPS access for volunteers",
    )
    if parser.parse_args().check:
        verify()
        print("Verified connector, built portal and local API. Public access is off.")
    else:
        launch()
