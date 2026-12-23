import sys
from pathlib import Path

import pytest

mode = Path(sys.prefix) / ".service-mode"
if mode.is_file() and mode.read_text().strip() == "cli":
    pytest.skip("HTTP extra is disabled in CLI mode", allow_module_level=True)

from fastapi.testclient import TestClient  # noqa: E402

from service_app.application import create_app  # noqa: E402
from service_app.config import Settings  # noqa: E402


def test_health_and_reference_contract():
    with TestClient(create_app(Settings(env="local"))) as client:
        assert client.get("/health").json() == {"status": "UP"}
        response = client.get("/api/example/greeting", params={"name": "Ada"})
        assert response.status_code == 200
        assert response.json() == {"message": "Hello, Ada"}
        assert "/api/example/greeting" in client.get("/openapi.json").json()["paths"]


@pytest.mark.parametrize("query", [{}, {"name": ""}, {"name": "x" * 81}])
def test_invalid_reference_input(query):
    with TestClient(create_app(Settings(env="local"))) as client:
        response = client.get("/api/example/greeting", params=query)
        assert response.status_code == 422
        assert response.json() == {"errorCode": "INVALID_REQUEST"}


def test_http_errors_preserve_status_and_allow_header():
    with TestClient(create_app(Settings(env="local"))) as client:
        response = client.post("/health")
        assert response.status_code == 405
        assert "GET" in response.headers["allow"]
        assert response.json() == {"errorCode": "HTTP_ERROR"}


@pytest.mark.parametrize("path", ["/api/example/greeting?name=Ada", "/docs", "/openapi.json"])
def test_production_only_exposes_health(path):
    with TestClient(create_app(Settings(env="production"))) as client:
        assert client.get("/health").status_code == 200
        response = client.get(path)
        assert response.status_code == 404
        assert response.json() == {"errorCode": "NOT_FOUND"}
    assert "/api/example/greeting" not in create_app(Settings(env="production")).openapi()["paths"]


def test_unexpected_errors_do_not_expose_details(caplog):
    app = create_app(Settings(env="local"))

    @app.get("/fail")
    def fail():
        raise RuntimeError("private-value")

    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.get("/fail")
        assert response.status_code == 500
        assert response.json() == {"errorCode": "INTERNAL_ERROR"}
    assert "private-value" not in caplog.text
