"""结构化日志配置。

默认输出 JSON 格式到 stdout，适合日志采集平台。
本地开发可通过 OBSERVABILITY__LOG_FORMAT=console 切换到可读文本格式。
"""
import json
import logging
from urllib.parse import unquote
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


def _public_access(record: logging.LogRecord) -> bool:
    # Uvicorn 的访问记录包含原始查询串。内部操作仅使用白名单审计。
    args = record.args
    if isinstance(args, tuple) and len(args) >= 3 and isinstance(args[2], str):
        path = unquote(args[2].partition("?")[0])
        return "/internal/agent/" not in path and "/xinjing/entry" not in path
    return True


def _exclude_navigation(record: logging.LogRecord) -> bool:
    return "/xinjing/entry" not in unquote(record.getMessage())


def configure_logging(settings: ObservabilitySettings, *, environment: str = "unknown") -> None:
    logging.getLogger("uvicorn.access").addFilter(_public_access)
    logging.getLogger("httpx").addFilter(_exclude_navigation)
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
