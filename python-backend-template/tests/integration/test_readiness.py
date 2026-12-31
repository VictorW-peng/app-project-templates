from unittest.mock import MagicMock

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


def test_readiness_after_startup_only_pings_the_shared_engine(monkeypatch) -> None:
    app = create_app(settings=build_test_settings())
    app.state.verify_enrollment = True
    connect = MagicMock()
    monkeypatch.setattr(app.state.app_state.database_engine, "connect", connect)
    client = TestClient(app)
    assert client.get("/health/readiness").status_code == 200
    connect.assert_called_once_with()
    connection = connect.return_value.__enter__.return_value
    connection.execute.assert_called_once()
    assert str(connection.execute.call_args.args[0]) == "SELECT 1"
    connection.exec_driver_sql.assert_not_called()
