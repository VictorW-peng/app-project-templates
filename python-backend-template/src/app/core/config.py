"""通用应用配置。

配置按 app / auth / server / database / scheduler / observability 分组，环境变量使用双下划线
映射到嵌套字段，例如 ``APP__API_PREFIX``、``SERVER__PORT`` 和 ``DATABASE__URL``。
业务系统自己的配置应在对应业务模块中扩展，不放入通用框架基线。
"""

import os
import re
from urllib.parse import urlsplit
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, EnvSettingsSource, SettingsConfigDict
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


class AuthSettings(BaseModel):
    expire_minutes: int = Field(default=4320, gt=0, le=2147483647)
    cookie_path: str = Field(default="/api", pattern=r"^(/[A-Za-z0-9_-]+)*/api$")
    cookie_persistent: bool = True
    web_origins: str = "http://127.0.0.1:15010,http://localhost:15010"

    @property
    def origins(self) -> tuple[str, ...]:
        return tuple(item.strip() for item in self.web_origins.split(","))

    @field_validator("web_origins")
    @classmethod
    def validate_origins(cls, value: str) -> str:
        for origin in value.split(","):
            origin = origin.strip()
            if not re.fullmatch(r"https?://(?:[a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\])(?::[0-9]+)?", origin):
                raise ValueError("Expected exact HTTP(S) origins")
            parsed = urlsplit(origin)
            if not parsed.hostname or parsed.port == 0:
                raise ValueError("Invalid web origin")
        return value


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
    project_id: str = ""
    database_target_file: str = ""
    database_migration_mode: Literal["auto", "validate", "disabled"] | None = None
    auth: AuthSettings = Field(default_factory=AuthSettings)
    auth_login_mode: Literal["local", "xinjing"] = "local"
    xj_entry_enabled: bool = False
    xj_public_key_file: str = ""
    xj_kid: str = ""
    xj_audience: str = ""
    xj_resource_code: str = ""
    xj_first_visit: Literal["pending", "prelinked", "base_role"] = "pending"
    xj_base_role_key: str = ""
    xj_local_member_ids: str = ""
    agent_bridge_enabled: bool = False
    agent_bridge_app_id: str = ""
    agent_bridge_token: str = Field(default="", repr=False, exclude=True)
    server: ServerSettings = Field(default_factory=ServerSettings)
    database: DatabaseSettings
    scheduler: SchedulerSettings = Field(default_factory=SchedulerSettings)
    observability: ObservabilitySettings = Field(default_factory=ObservabilitySettings)

    @property
    def local_member_ids(self) -> set[int]:
        return {int(item) for item in self.xj_local_member_ids.split(",") if item}

    @model_validator(mode="after")
    def validate_xinjing(self) -> "Settings":
        if self.xj_local_member_ids and (
            not re.fullmatch(r"[1-9][0-9]{0,18}(,[1-9][0-9]{0,18})*", self.xj_local_member_ids)
            or max(self.local_member_ids) > 9223372036854775807
        ):
            raise ValueError("Expected positive member IDs")
        if self.xj_entry_enabled:
            required = [self.xj_public_key_file, self.xj_kid, self.xj_audience, self.xj_resource_code]
            if self.xj_first_visit == "base_role":
                required.append(self.xj_base_role_key)
            if self.auth_login_mode != "xinjing" or any(not v or v != v.strip() for v in required):
                raise ValueError("Provide explicit Xinjing entry settings")
        return self

    @model_validator(mode="after")
    def validate_production(self) -> "Settings":
        if self.agent_bridge_enabled:
            binding = self.agent_bridge_app_id
            secret = self.agent_bridge_token
            if (
                not binding or binding != binding.strip() or binding.startswith("REPLACE_WITH_")
                or not re.fullmatch(r"[!-~]+", secret) or "," in secret or secret.startswith("REPLACE_WITH_")
            ):
                raise ValueError("Provide a fixed Agent binding and dedicated service token")
        if not re.fullmatch(r"[A-Za-z0-9_.-]{1,128}", self.app.service_name):
            raise ValueError("Invalid service name for session isolation")
        if self.app.env == "production":
            if not all(origin.startswith("https://") for origin in self.auth.origins):
                raise ValueError("Provide HTTPS web origins at runtime")
            password = make_url(self.database.url).password
            if password in (None, "", "replace-me"):
                raise ValueError("Provide the production database connection at runtime")
        return self

    @property
    def cookie_name(self) -> str:
        return f"app_session_{self.app.service_name}_{self.app.env}"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    environment = os.getenv("APP__ENV")
    if environment not in {"local", "test", "production"}:
        raise ValueError("APP__ENV must be local, test or production")
    defaults = Path(__file__).resolve().parents[3] / f".env.{environment}"
    files = (defaults, defaults.parent / ".env.private", defaults.parent / f".env.{environment}.local")
    values = {}
    for path in files:
        if path.is_symlink():
            raise ValueError("Linked configuration is not supported")
        if not path.exists():
            continue
        seen = set()
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            match = re.fullmatch(r"(?:export\s+)?([A-Z][A-Z0-9_]*)=(.*)", line)
            if not match:
                raise ValueError("Invalid configuration assignment")
            key, value = match.groups()
            if key in seen or key in {"FIRST_ADMIN_FILE", "DATABASE_MIGRATION_CREDENTIAL_FILE"}:
                raise ValueError("Duplicate or reserved configuration key")
            seen.add(key)
            if len(value) >= 2 and value[0] in ("'", '"') and value[-1] == value[0]:
                value = value[1:-1]
            values[key.lower()] = value
    source = EnvSettingsSource(Settings)
    source.env_vars = values | dict(source.env_vars)
    settings = Settings(**source())
    if not re.fullmatch("[a-z][a-z0-9]*(-[a-z0-9]+)*", settings.project_id):
        raise ValueError("Invalid PROJECT_ID")
    if settings.database.dialect == "postgresql":
        name = settings.database_target_file
        if (not name or name.strip() != name or "REPLACE_WITH_" in name or "\x00" in name
                or not Path(name).name or Path(name).is_dir() or Path(name).is_symlink()):
            raise ValueError("Invalid DATABASE_TARGET_FILE")
    elif settings.database_migration_mode == "auto":
        raise ValueError("Oracle requires the DBA workflow")
    return settings
