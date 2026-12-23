"""将 FastAPI OpenAPI 契约稳定导出给前端类型生成器。"""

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
from app.core.config import Settings  # noqa: E402


def build_export_settings() -> Settings:
    """使用无外部连接的固定配置构造 schema，避免依赖开发机环境变量。"""
    return Settings(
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
            "service_name": "python-react-template-backend",
            "service_version": "0.1.0",
        },
    )


def build_openapi_schema() -> dict[str, Any]:
    """返回由真实 Composition Root 和路由生成的 OpenAPI schema。"""
    return create_app(settings=build_export_settings()).openapi()


def render_openapi_schema(schema: dict[str, Any]) -> str:
    return f"{json.dumps(schema, ensure_ascii=False, indent=2, sort_keys=True)}\n"


def export_openapi(output: Path) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        render_openapi_schema(build_openapi_schema()),
        encoding="utf-8",
        newline="\n",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    arguments = parser.parse_args()
    export_openapi(arguments.output.resolve())


if __name__ == "__main__":
    main()
