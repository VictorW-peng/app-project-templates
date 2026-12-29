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
        "project_id", "database_target_file", "database_migration_mode",
        "server",
        "database",
        "scheduler",
        "auth",
        "auth_login_mode", "xj_entry_enabled", "xj_public_key_file", "xj_kid", "xj_audience",
        "xj_resource_code", "xj_first_visit", "xj_base_role_key", "xj_local_member_ids",
        "agent_bridge_enabled",
        "agent_bridge_app_id",
        "agent_bridge_token",
        "observability",
    }
    assert settings.app.api_prefix == "/api"
    assert settings.database.pool_pre_ping is True
    assert settings.database.connect_timeout_seconds == 3
    assert settings.scheduler.enabled is True
    assert settings.auth.expire_minutes == 4320
    assert settings.auth.cookie_path == "/api"
    assert settings.auth.cookie_persistent


def test_xinjing_settings_are_explicit(monkeypatch):
    monkeypatch.setenv("AUTH_LOGIN_MODE", "xinjing")
    monkeypatch.setenv("XJ_ENTRY_ENABLED", "true")
    monkeypatch.setenv("XJ_PUBLIC_KEY_FILE", "")
    with pytest.raises(ValidationError):
        build_settings()
    monkeypatch.setenv("XJ_ENTRY_ENABLED", "false")
    monkeypatch.setenv("XJ_LOCAL_MEMBER_IDS", "1,22")
    settings = build_settings()
    assert settings.auth_login_mode == "xinjing" and settings.local_member_ids == {1, 22}
    monkeypatch.setenv("XJ_LOCAL_MEMBER_IDS", "*")
    with pytest.raises(ValidationError):
        build_settings()


def test_agent_bridge_requires_runtime_binding_and_secret(monkeypatch):
    monkeypatch.delenv("AGENT_BRIDGE_ENABLED", raising=False)
    assert not build_settings().agent_bridge_enabled
    monkeypatch.setenv("AGENT_BRIDGE_ENABLED", "true")
    monkeypatch.setenv("AGENT_BRIDGE_TOKEN", "test-service-value")
    monkeypatch.setenv("AGENT_BRIDGE_APP_ID", "")
    with pytest.raises(ValidationError):
        build_settings()
    monkeypatch.setenv("AGENT_BRIDGE_APP_ID", "tools-agent")
    settings = build_settings()
    assert settings.agent_bridge_app_id == "tools-agent"
    assert "test-service-value" not in repr(settings) + settings.model_dump_json()
    for token in ("", "REPLACE_WITH_SECRET", "a,b", "bad token"):
        monkeypatch.setenv("AGENT_BRIDGE_TOKEN", token)
        with pytest.raises(ValidationError):
            build_settings()


@pytest.mark.parametrize("origin", ["", "*", "null", "http://app.local", "https://app.local/x"])
def test_production_requires_exact_https_origins(origin):
    with pytest.raises(ValidationError):
        build_settings(app={"env": "production"}, auth={"web_origins": origin})


def test_settings_fail_without_database_url_when_env_file_is_disabled(monkeypatch) -> None:
    monkeypatch.delenv("DATABASE__URL", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None, app={"env": "local"})


def test_get_settings_ignores_unrelated_postgres_env_vars(monkeypatch) -> None:
    monkeypatch.setenv("APP_ENV", "local")
    # 派生项目可能在环境模板中启用助手。此用例仅测试数据库环境隔离。
    monkeypatch.setenv("AGENT_BRIDGE_ENABLED", "false")
    monkeypatch.setenv("AUTH_LOGIN_MODE", "local")
    monkeypatch.setenv("XJ_ENTRY_ENABLED", "false")
    monkeypatch.setenv("APP_NAME", "python-backend-template")
    monkeypatch.setenv("APP_SERVICE_VERSION", "0.1.0")
    monkeypatch.setenv("APP_API_PREFIX", "/api")
    monkeypatch.setenv("DATABASE_USERNAME", "example")
    monkeypatch.setenv("DATABASE_PASSWORD", "fixture")
    monkeypatch.setenv("DATABASE_NAME", "python_backend_template")
    monkeypatch.setenv("POSTGRES_DB", "ignored")
    monkeypatch.setenv("POSTGRES_USER", "ignored")
    monkeypatch.setenv("POSTGRES_PASSWORD", "ignored")

    get_settings.cache_clear()
    settings = get_settings()

    assert "/python_backend_template?" in settings.database.url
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
            auth={"web_origins": "https://app.example.org"},
            database={"url": "postgresql+psycopg://appuser:replace-me@localhost/db"},
        )
