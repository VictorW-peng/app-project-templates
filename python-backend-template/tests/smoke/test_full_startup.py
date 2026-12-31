from pathlib import Path

from fastapi.testclient import TestClient

from app.bootstrap.init_app import create_app
from tests.conftest import build_test_settings


def test_full_startup_exposes_runtime_surfaces_and_dev_artifacts(monkeypatch) -> None:
    monkeypatch.setattr("app.api.health.check_database", lambda _url: True)
    app = create_app(settings=build_test_settings())
    project_root = Path(__file__).resolve().parents[2]

    with TestClient(app) as client:
        readiness = client.get("/health/readiness")
        metrics = client.get("/metrics")
        scheduler = client.get("/internal/scheduler/status")

    assert readiness.status_code == 200
    assert metrics.status_code == 200
    assert scheduler.status_code == 200
    assert scheduler.json()["jobs"] == []
    assert readiness.headers["X-App-Env"] == "local"
    assert readiness.headers["X-App-Service"] == "python-backend"
    assert readiness.headers["X-App-Project"] == app.state.app_state.settings.project_id
    assert (project_root / ".env.example").exists()
    assert "DATABASE_HOST" in (project_root / "startup.json").read_text(encoding="utf-8")
    assert "Prometheus" in (project_root / "README.md").read_text(encoding="utf-8")


def test_production_does_not_expose_scheduler_status() -> None:
    settings = build_test_settings()
    settings.app.env = "production"
    with TestClient(create_app(settings=settings)) as client:
        assert client.get("/internal/scheduler/status").status_code == 404
