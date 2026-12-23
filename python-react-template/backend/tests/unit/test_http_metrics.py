from fastapi.testclient import TestClient

from app.bootstrap.init_app import create_app
from tests.conftest import build_test_settings


def test_metrics_endpoint_exposes_http_request_counter(monkeypatch) -> None:
    monkeypatch.setattr("app.api.health.check_database", lambda _url: True)
    app = create_app(settings=build_test_settings())

    with TestClient(app) as client:
        client.get("/health/liveness")
        metrics = client.get("/metrics")

    assert metrics.status_code == 200
    assert "python_react_template_http_requests_total" in metrics.text
