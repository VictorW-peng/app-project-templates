"""结构化日志配置。

默认输出 JSON 格式到 stdout，适合日志采集平台。
本地开发可通过 OBSERVABILITY__LOG_FORMAT=console 切换到可读文本格式。
"""
import json
import logging
from datetime import datetime, timezone

from app.observability.config import ObservabilitySettings


class JsonFormatter(logging.Formatter):
    def __init__(self, service_name: str, environment: str, service_version: str) -> None:
        super().__init__()
        self._service_name = service_name
        self._environment = environment
        self._service_version = service_version

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "service": self._service_name,
            "environment": self._environment,
            "service_version": self._service_version,
        }
        return json.dumps(payload, ensure_ascii=False)


def build_logging_config(settings: ObservabilitySettings) -> dict[str, dict[str, object]]:
    return {
        "formatters": {
            "default": {"format": settings.log_format},
        }
    }


def configure_logging(settings: ObservabilitySettings, *, environment: str = "unknown") -> None:
    handler = logging.StreamHandler()
    if settings.log_format == "json":
        handler.setFormatter(
            JsonFormatter(
                service_name=settings.service_name,
                environment=environment,
                service_version=settings.service_version,
            )
        )
    else:
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))

    root_logger = logging.getLogger()
    root_logger.handlers = [handler]
    root_logger.setLevel(settings.log_level.upper())
