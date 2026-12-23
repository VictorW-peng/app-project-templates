"""通用应用配置。

配置按 app / server / database / scheduler / observability 分组，环境变量使用双下划线
映射到嵌套字段，例如 ``APP__API_PREFIX``、``SERVER__PORT`` 和 ``DATABASE__URL``。
业务系统自己的配置应在对应业务模块中扩展，不放入通用框架基线。
"""

import os
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

from app.db.dialect import DatabaseDialect, database_dialect
from app.observability.config import ObservabilitySettings


class AppSettings(BaseModel):
    env: Literal["local", "test", "production"]
    service_name: str = Field(default="python-backend-template", min_length=1)
    service_version: str = Field(default="0.1.0", min_length=1)
    api_prefix: str = Field(
        default="/api",
        pattern=r"^/[A-Za-z0-9](?:[A-Za-z0-9/_-]*[A-Za-z0-9_-])?$",
    )
    static_dir: Path | None = None


class ServerSettings(BaseModel):
    host: str = "127.0.0.1"
    port: int = Field(default=15012, ge=1, le=65535)

    @field_validator("host")
    @classmethod
    def validate_host(cls, value: str) -> str:
        normalized = value.strip()
        if (
            not normalized
            or any(character.isspace() for character in normalized)
            or "/" in normalized
            or "\\" in normalized
        ):
            raise ValueError("SERVER host must be a hostname or IP address")
        return normalized


class DatabaseSettings(BaseModel):
    url: str
    schema_name: str = Field(
        default="app",
        alias="schema",
        pattern=r"^[a-z][a-z0-9_]{0,62}$",
    )
    pool_size: int = Field(default=5, ge=1)
    max_overflow: int = Field(default=10, ge=0)
    pool_timeout_seconds: int = Field(default=30, ge=1)
    pool_recycle_seconds: int = Field(default=1800, ge=0)
    pool_pre_ping: bool = Field(default=True)
    connect_timeout_seconds: int = Field(default=3, ge=1, le=120)

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        database_dialect(value)
        return value

    @property
    def dialect(self) -> DatabaseDialect:
        return database_dialect(self.url)

    @property
    def schema(self) -> str:
        return self.schema_name

    @model_validator(mode="after")
    def validate_dialect_schema(self) -> "DatabaseSettings":
        if self.dialect == "postgresql" and self.schema != "app":
            raise ValueError("PostgreSQL DATABASE__SCHEMA must be app")
        return self


class SchedulerSettings(BaseModel):
    enabled: bool = Field(default=True)
    interval_seconds: int = Field(default=300, ge=1)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        hide_input_in_errors=True,
        env_file_encoding="utf-8",
        case_sensitive=False,
        env_nested_delimiter="__",
        extra="ignore",
    )

    app: AppSettings
    server: ServerSettings = Field(default_factory=ServerSettings)
    database: DatabaseSettings
    scheduler: SchedulerSettings = Field(default_factory=SchedulerSettings)
    observability: ObservabilitySettings = Field(default_factory=ObservabilitySettings)

    @model_validator(mode="after")
    def validate_production(self) -> "Settings":
        if self.app.env == "production":
            password = make_url(self.database.url).password
            if password in (None, "", "replace-me"):
                raise ValueError("Provide the production database connection at runtime")
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    environment = os.getenv("APP__ENV")
    if environment not in {"local", "test", "production"}:
        raise ValueError("APP__ENV must be local, test or production")
    defaults = Path(__file__).resolve().parents[3] / f".env.{environment}"
    return Settings(_env_file=defaults)
