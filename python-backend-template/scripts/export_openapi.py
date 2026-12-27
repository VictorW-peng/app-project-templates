"""将 FastAPI OpenAPI 契约稳定导出为 JSON 文件。"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any


BACKEND_ROOT = Path(__file__).resolve().parents[1]
SOURCE_ROOT = BACKEND_ROOT / "src"
if str(SOURCE_ROOT) not in sys.path:
    sys.path.insert(0, str(SOURCE_ROOT))

from app.bootstrap.init_app import create_app  # noqa: E402
from app.api.openapi import application_schema  # noqa: E402
from app.core.config import Settings  # noqa: E402


class ExportSettings(Settings):
    @classmethod
    def settings_customise_sources(cls, settings_cls, init_settings, env_settings, dotenv_settings, file_secret_settings):
        return (init_settings,)


def build_export_settings(scope: str = "full") -> Settings:
    """使用无外部连接的固定配置构造 schema，避免依赖开发机环境变量。"""
    return ExportSettings(
        auth_login_mode="xinjing" if scope == "xinjing" else "local",
        app={"env": "local"},
        database={
            "url": "postgresql+psycopg://openapi:openapi@localhost:5432/openapi"
        },
        scheduler={"enabled": False, "interval_seconds": 300},
        observability={
            "metrics_enabled": False,
            "metrics_path": "/metrics",
            "metrics_namespace": "python_react_template",
            "log_level": "WARNING",
            "log_format": "json",
            "service_name": "python-backend-template",
            "service_version": "0.1.0",
        },
    )


def build_openapi_schema(scope: str = "full") -> dict[str, Any]:
    """返回由真实 Composition Root 和路由生成的 OpenAPI schema。"""
    settings = build_export_settings(scope)
    schema = create_app(settings=settings).openapi()
    return schema if scope == "full" else application_schema(schema, settings.app.api_prefix, scope)


def render_openapi_schema(schema: dict[str, Any]) -> str:
    return f"{json.dumps(schema, ensure_ascii=False, indent=2, sort_keys=True)}\n"


def export_openapi(output: Path, scope: str = "full") -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        render_openapi_schema(build_openapi_schema(scope)),
        encoding="utf-8",
        newline="\n",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--scope", choices=["full", "application", "xinjing"], default="full")
    arguments = parser.parse_args()
    export_openapi(arguments.output.resolve(), arguments.scope)


if __name__ == "__main__":
    main()
