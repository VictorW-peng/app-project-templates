import pytest
from pydantic import ValidationError

from app.core.config import Settings, get_settings
from app.observability.config import ObservabilitySettings


def build_settings(**overrides) -> Settings:
    values = {
        "app": {"env": "local"},
        "database": {
            "url": "postgresql+psycopg://postgres:postgres@localhost:5432/python_backend_template"
        },
    }
    values.update(overrides)
    return Settings(**values)


def test_settings_expose_only_generic_groups() -> None:
    settings = build_settings()

    assert set(type(settings).model_fields) == {
        "app",
        "server",
        "database",
        "scheduler",
        "observability",
    }
    assert settings.app.api_prefix == "/api"
    assert settings.database.pool_pre_ping is True
    assert settings.database.connect_timeout_seconds == 3
    assert settings.scheduler.enabled is True


def test_settings_fail_without_database_url_when_env_file_is_disabled() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, app={"env": "local"})


def test_get_settings_ignores_unrelated_postgres_env_vars(monkeypatch) -> None:
    monkeypatch.setenv("APP__ENV", "local")
    monkeypatch.setenv("APP__SERVICE_NAME", "python-backend-template")
    monkeypatch.setenv("APP__SERVICE_VERSION", "0.1.0")
    monkeypatch.setenv("APP__API_PREFIX", "/api")
    monkeypatch.setenv(
        "DATABASE__URL",
        "postgresql+psycopg://postgres:postgres@localhost:5432/python_backend_template",
    )
    monkeypatch.setenv("POSTGRES_DB", "ignored")
    monkeypatch.setenv("POSTGRES_USER", "ignored")
    monkeypatch.setenv("POSTGRES_PASSWORD", "ignored")

    get_settings.cache_clear()
    settings = get_settings()

    assert settings.database.url.endswith("/python_backend_template")
    assert settings.app.service_name == "python-backend-template"


def test_default_runtime_names_use_template_identity() -> None:
    settings = build_settings()

    assert settings.app.service_name == "python-backend-template"
    assert settings.observability.metrics_namespace == "python_react_template"
    assert settings.observability.service_name == "python-backend-template"


def test_observability_defaults_use_template_identity() -> None:
    settings = ObservabilitySettings()

    assert settings.metrics_namespace == "python_react_template"
    assert settings.service_name == "python-backend-template"


def test_working_directory_env_is_ignored(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env").write_text("SERVER__PORT=1\n")
    monkeypatch.delenv("SERVER__PORT", raising=False)
    assert build_settings().server.port == 15012


def test_production_rejects_template_password():
    with pytest.raises(ValidationError):
        build_settings(
            app={"env": "production"},
            database={"url": "postgresql+psycopg://appuser:replace-me@localhost/db"},
        )
