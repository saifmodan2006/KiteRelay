import ipaddress

from fastapi.testclient import TestClient

from tools import mobile


def test_gateway_boundary(tmp_path, monkeypatch):
    # This test should also work before the production build.
    monkeypatch.setattr(mobile, "dist", tmp_path)
    (tmp_path / "assets").mkdir()
    interface = ipaddress.ip_interface("192.168.1.6/24")
    app = mobile.gateway(interface)
    origin = "https://192.168.1.6:8443"

    def client(address="192.168.1.22", url=origin):
        return TestClient(app, base_url=url, client=(address, 41000))

    def login(c, source=origin, name="asha"):
        return c.post("/api/login", headers={"Origin": source}, json={"name": name})

    # None of these requests may reach the local API.
    assert login(client("192.168.2.22")).status_code == 403
    assert login(client(url="http://192.168.1.6:8443")).status_code == 403
    assert login(client(url="https://example.org")).status_code == 403
    assert login(client(), source="https://example.org").status_code == 403
    assert login(client(), name="admin").status_code == 403
    assert client().post("/api/consent", json={}).status_code == 403
    assert (
        client()
        .post("/api/position", headers={"Origin": origin}, json={"x": "x" * 4096})
        .status_code
        == 413
    )
    for name in ("state", "replay", "health", "live", "preview", "command"):
        assert client().get("/api/" + name).status_code == 403
    assert client().get("/server.key").status_code == 404
    assert client().get("/sw.js").status_code == 404


def test_local_certificate(tmp_path):
    from cryptography import x509

    address = ipaddress.ip_address("192.168.1.6")
    ca, cert, key = mobile.certificates(tmp_path, address)
    assert set(tmp_path.iterdir()) == {ca, cert, key}
    leaf = x509.load_pem_x509_certificate(cert.read_bytes())
    leaf.verify_directly_issued_by(x509.load_pem_x509_certificate(ca.read_bytes()))
    assert leaf.extensions.get_extension_for_class(
        x509.SubjectAlternativeName
    ).value.get_values_for_type(x509.IPAddress) == [address]
    previous = cert.read_bytes()
    mobile.certificates(tmp_path, address)
    assert cert.read_bytes() == previous
