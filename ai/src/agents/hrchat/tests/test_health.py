from fastapi.testclient import TestClient

from ai.src.agents.hrchat.api.main import app


def test_health_endpoints():
    client = TestClient(app)
    r = client.get("/healthz")
    assert r.status_code == 200
    assert r.json().get("status") == "ok"

    r2 = client.get("/version")
    assert r2.status_code == 200
    assert "version" in r2.json()

