"""通用日志和 Prometheus 配置。"""

from typing import Literal

from pydantic import BaseModel, Field


class ObservabilitySettings(BaseModel):
    metrics_enabled: bool = Field(default=True)
    metrics_path: str = Field(
        default="/metrics",
        pattern=r"^/[A-Za-z0-9](?:[A-Za-z0-9/_-]*[A-Za-z0-9_-])?$",
    )
    metrics_namespace: str = Field(
        default="python_react_template",
        pattern=r"^[a-zA-Z_:][a-zA-Z0-9_:]*$",
    )
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    log_format: Literal["json", "console"] = "json"
    service_name: str = Field(default="python-react-template-backend", min_length=1)
    service_version: str = Field(default="0.1.0", min_length=1)
