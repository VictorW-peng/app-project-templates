from fastapi.testclient import TestClient

from app.bootstrap.init_app import create_app
from tests.conftest import build_test_settings


def test_readiness_reports_db_ok_and_updates_metrics(monkeypatch) -> None:
    monkeypatch.setattr("app.api.health.check_database", lambda _url: True)
    client = TestClient(create_app(settings=build_test_settings()))

    readiness = client.get("/health/readiness")
    metrics = client.get("/metrics")

    assert readiness.status_code == 200
    assert readiness.json()["database"] == "ok"
    assert metrics.status_code == 200
    assert "python_react_template_database_readiness_state" in metrics.text


def test_readiness_reports_db_failure(monkeypatch) -> None:
    monkeypatch.setattr("app.api.health.check_database", lambda _url: False)
    client = TestClient(create_app(settings=build_test_settings()))
    response = client.get("/health/readiness")
    assert response.status_code == 503
    assert response.json()["database"] == "error"
