import json
from pathlib import Path
import tomllib

import pytest
from sqlalchemy.engine import make_url

from app.core import config


ROOT = Path(__file__).resolve().parents[2]


def test_independent_command_sources(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "__file__", str(tmp_path / "src/app/core/config.py"))
    monkeypatch.setenv("APP__ENV", "local")
    monkeypatch.delenv("DATABASE__URL", raising=False)
    (tmp_path / ".env.local").write_text("PROJECT_ID=fixture\nDATABASE_TARGET_FILE=local.json\nDATABASE__URL=postgresql+psycopg://localhost/public\n")
    (tmp_path / ".env.private").write_text("DATABASE__URL=postgresql+psycopg://localhost/shared\n")
    current = tmp_path / ".env.local.local"
    current.write_text("DATABASE__URL='postgresql+psycopg://qa:a%40b%23%24%25%3D@localhost/private'\n")
    load = config.get_settings.__wrapped__
    url = make_url(load().database.url)
    assert url.database == "private"
    assert url.password == "a@b#$%="
    current.unlink()
    assert make_url(load().database.url).database == "shared"
    monkeypatch.setenv("DATABASE__URL", "postgresql+psycopg://localhost/process")
    assert make_url(load().database.url).database == "process"
    monkeypatch.setenv("DATABASE__URL", "")
    with pytest.raises(ValueError):
        load()


def test_first_visit_override_requires_approved_role(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "__file__", str(tmp_path / "src/app/core/config.py"))
    monkeypatch.setenv("APP__ENV", "local")
    for key in ("AUTH_LOGIN_MODE", "XJ_ENTRY_ENABLED", "XJ_FIRST_VISIT", "XJ_BASE_ROLE_KEY"):
        monkeypatch.delenv(key, raising=False)
    (tmp_path / ".env.local").write_text(
        "PROJECT_ID=fixture\nDATABASE_TARGET_FILE=local.json\nDATABASE__URL=postgresql+psycopg://localhost/sample\nAUTH_LOGIN_MODE=xinjing\n"
        "XJ_ENTRY_ENABLED=true\nXJ_KID=key\nXJ_AUDIENCE=sample\nXJ_PUBLIC_KEY_FILE=key.pem\n"
        "XJ_RESOURCE_CODE=sample\nXJ_FIRST_VISIT=pending\n"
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
    monkeypatch.setattr(config, "__file__", str(tmp_path / "src/app/core/config.py"))
    monkeypatch.setenv("APP__ENV", "test")
    for key in ("PROJECT_ID", "DATABASE__URL", "DATABASE_TARGET_FILE", "DATABASE_MIGRATION_MODE"):
        monkeypatch.delenv(key, raising=False)
    (tmp_path / ".env.test").write_text(
        "PROJECT_ID=example\nDATABASE_TARGET_FILE=test.json\nDATABASE_MIGRATION_MODE=validate\n"
    )
    literal = "postgresql+psycopg://sample:${x} #value@localhost/test"
    (tmp_path / ".env.private").write_text(f"DATABASE__URL={literal}\n")
    override = tmp_path / ".env.test.local"
    override.write_text("DATABASE_MIGRATION_MODE=auto\n")
    load = config.get_settings.__wrapped__
    settings = load()
    assert settings.database.url == literal
    assert settings.database_migration_mode == "auto"
    assert settings.database_target_file == "test.json" and settings.project_id == "example"
    for value in ("PROJECT_ID=", "PROJECT_ID=bad name", "DATABASE_TARGET_FILE= ",
                  "PROJECT_ID=x\nPROJECT_ID=y", "FIRST_ADMIN_FILE=x", "DATABASE_MIGRATION_MODE="):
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
    field = next(x for x in data["inputs"] if x["key"] == "DATABASE__URL")
    assert field["sensitive"] and "public" not in field["sources"]["native"]
    assert "prepare" in data["actions"]
