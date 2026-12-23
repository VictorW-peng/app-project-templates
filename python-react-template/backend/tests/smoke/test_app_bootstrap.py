from fastapi.testclient import TestClient

from app.bootstrap.init_app import create_app
from app.bootstrap.static_files import SpaStaticFiles
from tests.conftest import build_test_settings, make_client


def test_liveness_endpoint_returns_ok() -> None:
    client = make_client()
    response = client.get("/health/liveness")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_app_title_is_stable() -> None:
    client = make_client()
    assert client.app.title == "python-react-template-backend"


def test_business_routes_use_configured_api_prefix() -> None:
    client = make_client()
    paths = set(client.app.openapi()["paths"])

    assert "/api/demo/states" in paths
    assert "/demo/states" not in paths


def test_metrics_endpoint_respects_observability_configuration() -> None:
    settings = build_test_settings()
    custom = settings.model_copy(
        update={
            "observability": settings.observability.model_copy(
                update={"metrics_path": "/internal/metrics"}
            )
        }
    )
    custom_client = TestClient(create_app(settings=custom))

    assert custom_client.get("/internal/metrics").status_code == 200
    assert custom_client.get("/metrics").status_code == 404


def test_optional_static_frontend_supports_spa_routes(tmp_path) -> None:
    static_dir = tmp_path / "frontend"
    static_dir.mkdir()
    (static_dir / "index.html").write_text("<h1>Application</h1>", encoding="utf-8")
    (static_dir / "asset.txt").write_text("asset", encoding="utf-8")
    settings = build_test_settings()
    settings = settings.model_copy(
        update={
            "app": settings.app.model_copy(update={"static_dir": static_dir}),
        }
    )
    client = TestClient(create_app(settings=settings))

    assert client.get("/app").text == "<h1>Application</h1>"
    assert client.get("/asset.txt").text == "asset"
    assert client.get("/health/liveness").json() == {"status": "ok"}
    assert client.get("/api/not-found").status_code == 404


def test_static_frontend_protects_api_paths_with_windows_separators(tmp_path) -> None:
    static_dir = tmp_path / "frontend"
    static_dir.mkdir()
    static_files = SpaStaticFiles(directory=static_dir, protected_prefixes=("/api",))

    assert static_files._is_protected(r"api\not-found") is True
