import pytest
from pydantic import ValidationError

from app.core.config import Settings, get_settings
from app.observability.config import ObservabilitySettings


def build_settings(**overrides) -> Settings:
    values = {
        "app": {"env": "local"},
        "database": {
            "url": "postgresql+psycopg://postgres:postgres@localhost:5432/app_service_platform"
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
    assert settings.scheduler.enabled is True


def test_settings_fail_without_database_url_when_env_file_is_disabled() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, app={"env": "local"})


def test_get_settings_ignores_unrelated_postgres_env_vars(monkeypatch) -> None:
    monkeypatch.setenv("APP__ENV", "local")
    monkeypatch.setenv("APP__SERVICE_NAME", "python-react-template-backend")
    monkeypatch.setenv("APP__SERVICE_VERSION", "0.1.0")
    monkeypatch.setenv("APP__API_PREFIX", "/api")
    monkeypatch.setenv(
        "DATABASE__URL",
        "postgresql+psycopg://postgres:postgres@localhost:5432/app_service_platform",
    )
    monkeypatch.setenv("POSTGRES_DB", "ignored")
    monkeypatch.setenv("POSTGRES_USER", "ignored")
    monkeypatch.setenv("POSTGRES_PASSWORD", "ignored")

    get_settings.cache_clear()
    settings = get_settings()

    assert settings.database.url.endswith("/app_service_platform")
    assert settings.app.service_name == "python-react-template-backend"


def test_default_runtime_names_are_python_react_template() -> None:
    settings = build_settings()

    assert settings.app.service_name == "python-react-template-backend"
    assert settings.observability.metrics_namespace == "python_react_template"
    assert settings.observability.service_name == "python-react-template-backend"


def test_observability_defaults_use_python_react_template_identity() -> None:
    settings = ObservabilitySettings()

    assert settings.metrics_namespace == "python_react_template"
    assert settings.service_name == "python-react-template-backend"
