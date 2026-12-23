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
    monkeypatch.setenv("SERVICE_ENV", "production")
    monkeypatch.setenv("SERVICE_PORT", "19083")
    assert Settings().port == 19083
    result = subprocess.run(
        [sys.executable, "-m", "service_app", "check-config"],
        capture_output=True, text=True, check=True, env={**os.environ, "PYTHONPATH": "src"},
    )
    assert result.stdout.strip() == "Configuration valid (production)"


def test_invalid_cli_configuration_is_redacted():
    result = subprocess.run(
        [sys.executable, "-m", "service_app", "check-config"],
        env={**os.environ, "PYTHONPATH": "src", "SERVICE_PORT": "private-value"},
        capture_output=True, text=True,
    )
    assert result.returncode != 0
    assert "private-value" not in result.stderr
