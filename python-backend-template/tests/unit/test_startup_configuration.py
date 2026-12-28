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
    (tmp_path / ".env.local").write_text("DATABASE__URL=postgresql+psycopg://localhost/public\n")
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


def test_python_and_database_contract():
    assert tomllib.loads((ROOT / "pyproject.toml").read_text())["project"]["requires-python"] == ">=3.13,<3.14"
    data = json.loads((ROOT / "startup.json").read_text(encoding="utf-8"))
    assert data["template"] == "python-backend"
    field = next(x for x in data["inputs"] if x["key"] == "DATABASE__URL")
    assert field["sensitive"] and "public" not in field["sources"]["native"]
    assert "prepare" in data["actions"]
