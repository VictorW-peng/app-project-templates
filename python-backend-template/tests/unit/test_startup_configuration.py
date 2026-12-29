import json
from pathlib import Path
import tomllib

import pytest
from sqlalchemy.engine import make_url

from app.core import config


ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(autouse=True)
def selected(tmp_path, monkeypatch):
    from app.core import environment
    monkeypatch.setattr(environment, "ROOT", tmp_path)
    (tmp_path / "startup.json").write_bytes((ROOT / "startup.json").read_bytes())
    monkeypatch.setenv("APP_ENV", "local")
    monkeypatch.setenv("DATABASE_USERNAME", "fixture")
    monkeypatch.setenv("DATABASE_PASSWORD", "fixture")


def test_independent_command_sources(tmp_path, monkeypatch):
    monkeypatch.delenv("DATABASE_PASSWORD")
    (tmp_path / ".env.local").write_text("DATABASE_NAME=private\nDATABASE_PASSWORD='a@b#$%=\\x'\n")
    (tmp_path / ".env.private").write_text("DATABASE_NAME=wrong\n")
    (tmp_path / ".env.local.local").write_text("DATABASE_NAME=wrong\n")
    load = config.get_settings.__wrapped__
    url = make_url(load().database.url)
    assert url.database == "private" and url.password == "a@b#$%=\\x"
    monkeypatch.setenv("DATABASE_NAME", "process")
    assert make_url(load().database.url).database == "process"
    monkeypatch.setenv("DATABASE_NAME", "other?user=someone")
    with pytest.raises(ValueError):
        load()
    monkeypatch.setenv("DATABASE_NAME", "")
    with pytest.raises(ValueError):
        load()


def test_container_route_and_tls(tmp_path, monkeypatch):
    load = config.get_settings.__wrapped__
    (tmp_path / ".env.local").write_text("DATABASE_HOST=127.0.0.1\n")
    monkeypatch.setenv("APP_CONTAINER", "1")
    assert make_url(load().database.url).host == "host.docker.internal"
    monkeypatch.setenv("DATABASE_HOST", "127.0.0.1")
    assert make_url(load().database.url).host == "127.0.0.1"
    for mode in ("unknown", "verify-full", "verify-ca"):
        monkeypatch.setenv("DATABASE_SSL_MODE", mode)
        with pytest.raises(ValueError):
            load()


@pytest.mark.parametrize("env", ["test", "production"])
def test_nonlocal_container_route(tmp_path, monkeypatch, env):
    from app.core.environment import load_environment
    selected = tmp_path / "external.env"
    selected.write_text("DATABASE_HOST=127.0.0.1\nAUTH_WEB_ORIGINS=https://example.invalid\n")
    monkeypatch.setenv("APP_ENV", env)
    monkeypatch.setenv("APP_ENV_FILE", str(selected))
    monkeypatch.setenv("APP_CONTAINER", "1")
    monkeypatch.delenv("DATABASE_HOST", raising=False)
    assert load_environment()["DATABASE_HOST"] == "127.0.0.1"


def test_first_visit_override_requires_approved_role(tmp_path, monkeypatch):
    for key in ("AUTH_LOGIN_MODE", "XJ_ENTRY_ENABLED", "XJ_FIRST_VISIT", "XJ_BASE_ROLE_KEY"):
        monkeypatch.delenv(key, raising=False)
    (tmp_path / ".env.local").write_text(
        "PROJECT_ID=fixture\nDATABASE_TARGET_FILE=local.json\nAUTH_LOGIN_MODE=xinjing\n"
        "XJ_ENTRY_ENABLED=true\nXJ_KID=key\nXJ_AUDIENCE=sample\nXJ_PUBLIC_KEY_FILE=key.pem\n"
        "XJ_RESOURCE_CODE=sample\nXJ_FIRST_VISIT=base_role\n"
    )
    (tmp_path / ".env.private").write_text("XJ_FIRST_VISIT=base_role\n")
    load = config.get_settings.__wrapped__
    with pytest.raises(ValueError):
        load()
    monkeypatch.setenv("XJ_BASE_ROLE_KEY", "reader")
    assert load().xj_first_visit == "base_role"
    monkeypatch.delenv("XJ_BASE_ROLE_KEY")
    monkeypatch.setenv("XJ_FIRST_VISIT", "prelinked")
    assert load().xj_first_visit == "prelinked"


def test_literal_standalone_settings(tmp_path, monkeypatch):
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("DATABASE_HOST", "db.example.invalid")
    monkeypatch.setenv("AUTH_WEB_ORIGINS", "https://test.invalid")
    override = tmp_path / "custom.env"
    monkeypatch.setenv("APP_ENV_FILE", str(override))
    load = config.get_settings.__wrapped__
    with pytest.raises(ValueError):
        load()
    override.write_text("PROJECT_ID=example\nDATABASE_TARGET_FILE=test.json\n")
    settings = load()
    assert settings.database_migration_mode == "validate"
    assert settings.database_target_file == "test.json" and settings.project_id == "example"
    for value in ("PROJECT_ID=", "PROJECT_ID=bad name", "DATABASE_TARGET_FILE= ",
                  "APP_ENV=local", "APP_ENV_FILE=wrong", "PROJECT_ID=x\nPROJECT_ID=y",
                  "FIRST_ADMIN_FILE=x", "DATABASE_MIGRATION_MODE=", "A='bad"):
        override.write_text(value + "\n")
        with pytest.raises(ValueError):
            load()


def test_python_and_database_contract():
    assert tomllib.loads((ROOT / "pyproject.toml").read_text())["project"]["requires-python"] == ">=3.13,<3.14"
    data = json.loads((ROOT / "startup.json").read_text(encoding="utf-8"))
    assert data["template"] == "python-backend"
    inputs = {item["key"]: item for item in data["inputs"]}
    assert inputs["XJ_FIRST_VISIT"]["choices"] == ["pending", "prelinked", "base_role"]
    assert inputs["XJ_BASE_ROLE_KEY"]["when"]["first_visit"] == ["base_role"]
    field = next(x for x in data["inputs"] if x["key"] == "DATABASE_PASSWORD")
    assert field["sensitive"] and "public" not in field["sources"]["native"]
    assert "prepare" in data["actions"]
