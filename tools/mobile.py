"""Opt-in volunteer-only HTTPS listener. The main API stays on loopback."""

import argparse
import ipaddress
import json
import os
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import uvicorn
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID
from fastapi import FastAPI, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

dist = Path(__file__).resolve().parents[1] / "dist"
cookie = "__Host-kr_field"
reads = {"session", "field"}
writes = {"login", "logout", "consent", "position", "pause", "stop", "command"}


def certificates(directory, address):
    """Keep only the leaf key. The disposable CA can sign no further certificates."""
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    ca, cert, key = [
        directory / name
        for name in ("KiteRelay-Android.crt", "server.pem", "server.key")
    ]
    now = datetime.now(UTC)
    if all(p.exists() for p in (ca, cert, key)) and x509.load_pem_x509_certificate(
        cert.read_bytes()
    ).not_valid_after_utc > now + timedelta(hours=1):
        return ca, cert, key
    root = ec.generate_private_key(ec.SECP256R1())
    leaf = ec.generate_private_key(ec.SECP256R1())
    issuer = x509.Name(
        [x509.NameAttribute(NameOID.COMMON_NAME, f"KiteRelay local test {address}")]
    )

    def build(subject, public, is_root):
        return (
            x509.CertificateBuilder()
            .issuer_name(issuer)
            .subject_name(subject)
            .public_key(public)
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - timedelta(minutes=10))
            .not_valid_after(now + timedelta(days=30))
            .add_extension(
                x509.BasicConstraints(ca=is_root, path_length=0 if is_root else None),
                True,
            )
            .add_extension(
                x509.KeyUsage(
                    not is_root,
                    False,
                    False,
                    False,
                    False,
                    is_root,
                    is_root,
                    False,
                    False,
                ),
                True,
            )
            .add_extension(x509.SubjectKeyIdentifier.from_public_key(public), False)
        )

    pem = serialization.Encoding.PEM
    authority = build(issuer, root.public_key(), True).sign(root, hashes.SHA256())
    subject = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, str(address))])
    server = (
        build(subject, leaf.public_key(), False)
        .add_extension(x509.SubjectAlternativeName([x509.IPAddress(address)]), False)
        .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), False)
        .add_extension(
            x509.AuthorityKeyIdentifier.from_issuer_public_key(root.public_key()), False
        )
        .sign(root, hashes.SHA256())
    )
    key.write_bytes(
        leaf.private_bytes(
            pem, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
        )
    )
    key.chmod(0o600)
    cert.write_bytes(server.public_bytes(pem))
    ca.write_bytes(authority.public_bytes(pem))
    return ca, cert, key


def gateway(interface, port=8443, backend=8043, *, relay_host=None):
    app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
    if relay_host and (
        not interface.ip.is_loopback or interface.network.prefixlen != 32
    ):
        raise ValueError("Relay requires a dedicated loopback listener")
    host = relay_host or f"{interface.ip}:{port}"

    @app.middleware("http")
    async def guard(req: Request, call_next):
        if (
            not req.client
            or ipaddress.ip_address(req.client.host) not in interface.network
            or req.headers.get("host") != host
            or (req.headers.get("x-forwarded-proto") if relay_host else req.url.scheme)
            != "https"
            or req.headers.get(
                "origin", "" if req.method == "POST" else "https://" + host
            )
            != "https://" + host
        ):
            return Response(status_code=403)
        response = await call_next(req)
        response.headers.update(
            {
                "Cache-Control": "no-store",
                "Permissions-Policy": "geolocation=(self), screen-wake-lock=(self)",
                "X-Content-Type-Options": "nosniff",
                "Referrer-Policy": "no-referrer",
                "Content-Security-Policy": "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
            }
        )
        return response

    @app.get("/")
    async def home():
        html = (dist / "index.html").read_text("utf8")
        return Response(
            html.replace(
                '<html lang="en">',
                '<html lang="en" data-field data-relay>'
                if relay_host
                else '<html lang="en" data-field>',
            ).replace('<link rel="manifest" href="/manifest.webmanifest" />', ""),
            media_type="text/html",
        )

    @app.api_route("/api/{action}", methods=["GET", "POST"])
    async def forward(action: str, request: Request):
        post = request.method == "POST"
        if action not in (writes if post else reads):
            return Response(status_code=403)
        data = None
        if post:
            if (
                request.headers.get("content-type", "").split(";")[0]
                != "application/json"
            ):
                return Response(status_code=415)
            raw = bytearray()
            async for part in request.stream():
                if len(raw) + len(part) > 4096:
                    return Response(status_code=413)
                raw.extend(part)
            try:
                data = json.loads(raw, parse_constant=lambda _: None)
            except (ValueError, RecursionError):
                return Response(status_code=400)
            if not isinstance(data, dict):
                return Response(status_code=400)
            if action == "login" and data.get("name") not in ("asha", "dev"):
                return Response(status_code=403)
            if action == "command" and data.get("action") not in (
                "accept",
                "reject",
                "transit",
            ):
                return Response(status_code=403)
        sid = request.cookies.get(cookie, "")
        if sid and (
            len(sid) != 43
            or not all(c.isascii() and (c.isalnum() or c in "-_") for c in sid)
        ):
            return Response(status_code=403)
        try:
            async with httpx.AsyncClient(
                trust_env=False, cookies={"kr_session": sid}
            ) as client:
                upstream = await client.request(
                    request.method,
                    f"http://127.0.0.1:{backend}/api/{action}",
                    json=data,
                )
        except httpx.HTTPError:
            return Response(status_code=503)
        if (
            action in ("login", "session")
            and upstream.is_success
            and upstream.json().get("role") not in ("guest", "volunteer")
        ):
            return Response(status_code=403)
        response = Response(
            upstream.content,
            status_code=upstream.status_code,
            media_type="application/json",
        )
        if action == "login" and upstream.is_success:
            response.set_cookie(
                cookie,
                upstream.cookies["kr_session"],
                max_age=28800,
                secure=True,
                httponly=True,
                samesite="strict",
            )
        elif action == "logout":
            response.delete_cookie(
                cookie, secure=True, httponly=True, samesite="strict"
            )
        return response

    @app.get("/{file}")
    async def asset(file: str):
        if file in ("kite.svg", "ahmedabad.geojson"):
            return FileResponse(dist / file)
        return Response(status_code=404)

    app.mount("/assets", StaticFiles(directory=dist / "assets"))
    return app


def serve(cidr, test=False):
    interface = ipaddress.IPv4Interface(cidr)
    if not any(
        interface.network.subnet_of(ipaddress.ip_network(net))
        for net in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8")
    ):
        raise ValueError("Use a private Wi-Fi IPv4 address and prefix")
    directory = (
        Path(os.getenv("LOCALAPPDATA", Path.home() / ".local" / "share"))
        / "KiteRelay"
        / "mobile"
        / str(interface.ip)
    )
    ca, cert, key = certificates(directory, interface.ip)
    port = 8444 if test else 8443
    print(
        f"Volunteer URL https://{interface.ip}:{port}/\nPublic test certificate {ca}",
        flush=True,
    )
    uvicorn.run(
        gateway(interface, port, 8045 if test else 8043),
        host=str(interface.ip),
        port=port,
        proxy_headers=False,
        ssl_keyfile=str(key),
        ssl_certfile=str(cert),
        timeout_keep_alive=20,
        access_log=False,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cidr", help="Wi-Fi IPv4/prefix, e.g. 192.168.1.6/24")
    serve(parser.parse_args().cidr)
