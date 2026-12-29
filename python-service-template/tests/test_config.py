import os
import subprocess
import sys

import pytest
from pydantic import ValidationError

from service_app.config import Settings


@pytest.mark.parametrize("values", [{"env": "staging"}, {"port": 0}, {"port": 65536}])
def test_reject_invalid_configuration(values):
    with pytest.raises(ValidationError):
        Settings(**values)


def test_accepts_test_environment():
    assert Settings(env="test").env == "test"


def test_process_environment_and_cli(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("SERVER_PORT", "19083")
    assert Settings().port == 19083
    result = subprocess.run(
        [sys.executable, "-m", "service_app", "check-config"],
        capture_output=True, text=True, check=True, env={**os.environ, "PYTHONPATH": "src"},
    )
    assert result.stdout.strip() == "Configuration valid (production)"


def test_invalid_cli_configuration_is_redacted():
    result = subprocess.run(
        [sys.executable, "-m", "service_app", "check-config"],
        env={**os.environ, "PYTHONPATH": "src", "SERVER_PORT": "private-value"},
        capture_output=True, text=True,
    )
    assert result.returncode != 0
    assert "private-value" not in result.stderr


def test_selected_file_and_probe(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient

    from service_app.application import create_app

    config = tmp_path / "settings"
    config.write_text("PROJECT_ID=probe-test\nSERVER_PORT=16000\n", encoding="utf8")
    monkeypatch.setenv("APP_ENV_FILE", str(config))
    monkeypatch.setenv("APP_ENV", "test")
    settings = Settings()
    assert settings.port == 16000
    response = TestClient(create_app(settings)).get("/health")
    assert response.json() == {"status": "UP"}
    assert response.headers["X-App-Project"] == "probe-test"
    assert response.headers["X-App-Env"] == "test"
    assert response.headers["X-App-Service"] == "python-service"
    monkeypatch.setenv("APP_ENV", "production")
    assert "X-App-Project" not in TestClient(create_app()).get("/health").headers
    config.write_text("SERVER_PORT=\n", encoding="utf8")
    with pytest.raises(ValueError):
        Settings()
