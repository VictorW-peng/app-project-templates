import pytest
from pydantic import ValidationError

from app.observability.config import ObservabilitySettings
from app.observability.logging import build_logging_config


def test_observability_defaults_enable_metrics_and_json_logs() -> None:
    settings = ObservabilitySettings()
    assert settings.metrics_enabled is True
    assert settings.metrics_path == "/metrics"
    assert settings.log_format == "json"


def test_logging_config_can_switch_to_console() -> None:
    settings = ObservabilitySettings(log_format="console", log_level="DEBUG", service_name="python-react-template-backend")
    config = build_logging_config(settings)
    assert config["formatters"]["default"]["format"] == "console"


def test_observability_settings_reject_invalid_paths_and_levels() -> None:
    with pytest.raises(ValidationError):
        ObservabilitySettings(metrics_path="metrics")
    with pytest.raises(ValidationError):
        ObservabilitySettings(log_level="TRACE")
