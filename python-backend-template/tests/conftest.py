from typing import Any

from fastapi.testclient import TestClient

from app.bootstrap.init_app import create_app
from app.core.config import Settings


def build_test_settings(*, bridge_app_id: str = "", bridge_token: str = "") -> Settings:
    return Settings(
        auth_login_mode="local",
        xj_entry_enabled=False,
        agent_bridge_enabled=bool(bridge_app_id),
        agent_bridge_app_id=bridge_app_id,
        agent_bridge_token=bridge_token,
        app={
            "env": "local",
            "service_name": "python-backend-template",
            "service_version": "0.1.0",
            "api_prefix": "/api",
        },
        database={
            "url": "postgresql+psycopg://postgres:postgres@localhost:5432/python_backend_template"
        },
        scheduler={"enabled": False, "interval_seconds": 300},
        observability={
            "metrics_enabled": True,
            "metrics_path": "/metrics",
            "metrics_namespace": "python_react_template",
            "log_level": "INFO",
            "log_format": "json",
            "service_name": "python-backend-template",
            "service_version": "0.1.0",
        },
    )


def make_client(*, runtime_state_repository: Any | None = None) -> TestClient:
    return TestClient(
        create_app(
            settings=build_test_settings(),
            runtime_state_repository=runtime_state_repository,
        )
    )
