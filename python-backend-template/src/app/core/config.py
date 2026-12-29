"""按组件声明读取配置，在框架绑定前构造驱动连接。"""

import re
from urllib.parse import urlsplit
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL, make_url

from app.core.environment import load_environment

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
    url: str = Field(repr=False, exclude=True)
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
            raise ValueError("PostgreSQL DATABASE_SCHEMA must be app")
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


def connection_url(values: dict[str, str]) -> str:
    kind = values["DATABASE_TYPE"]
    host = values.get("DATABASE_HOST", "")
    port = values.get("DATABASE_PORT", "")
    username = values.get("DATABASE_USERNAME", "")
    password = values.get("DATABASE_PASSWORD", "")
    if (not re.fullmatch(r"[a-zA-Z0-9_.:-]+", host) or not port.isascii() or not port.isdigit()
            or not 0 < int(port) <= 65535 or not username.strip() or not password.strip()
            or any(v.startswith("REPLACE_WITH_") for v in (host, username, password))
            or password in {"replace-me", "placeholder"}):
        raise ValueError("Check DATABASE_HOST, DATABASE_PORT, DATABASE_USERNAME and DATABASE_PASSWORD")
    if kind == "postgresql":
        driver = "postgresql+psycopg"
        name = values.get("DATABASE_NAME")
        mode = values.get("DATABASE_SSL_MODE")
        if not name or not re.fullmatch(r"[a-zA-Z0-9_-]+", name) or mode not in {"disable", "prefer", "require", "verify-ca", "verify-full"}:
            raise ValueError("Check DATABASE_NAME and DATABASE_SSL_MODE")
        query = {"sslmode": mode}
        if mode in ("verify-ca", "verify-full"):
            cert = Path(values.get("DATABASE_SSL_ROOT_CERT", ""))
            if not cert.is_file():
                raise ValueError("DATABASE_SSL_ROOT_CERT")
            import ssl
            ssl.create_default_context(cafile=str(cert))
            query["sslrootcert"] = str(cert)
    elif kind == "oracle":
        driver, name = "oracle+oracledb", None
        service = values.get("DATABASE_SERVICE_NAME")
        if not service or not values.get("DATABASE_SCHEMA"):
            raise ValueError("Oracle requires DATABASE_SERVICE_NAME and DATABASE_SCHEMA")
        query = {"service_name": service}
    else:
        raise ValueError("DATABASE_TYPE")
    return URL.create(driver, username, password, host, int(port), name, query).render_as_string(
        hide_password=False
    )


class ResolvedSettings(Settings):
    """All process overrides have already been merged by load_environment."""

    @classmethod
    def settings_customise_sources(cls, settings_cls, init_settings, **kwargs):
        return (init_settings,)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    values = load_environment()
    payload = {field: values[field.upper()] for field in Settings.model_fields
               if field.upper() in values}
    for group, model in (("app", AppSettings), ("server", ServerSettings),
                         ("auth", AuthSettings), ("database", DatabaseSettings),
                         ("scheduler", SchedulerSettings), ("observability", ObservabilitySettings)):
        payload[group] = {}
        for key, field in model.model_fields.items():
            field_name = field.alias or key
            name = f"{group}_{field_name}".upper()
            if name in values:
                payload[group][field_name] = values[name]
    payload["app"]["service_name"] = payload["observability"]["service_name"] = values["APP_NAME"]
    payload["database"]["url"] = connection_url(values)
    if not values.get("AUTH_WEB_ORIGINS"):
        raise ValueError("AUTH_WEB_ORIGINS")
    if values["DATABASE_TYPE"] == "oracle":
        payload["database_migration_mode"] = values.get("DATABASE_MIGRATION_MODE")
        if payload["database_migration_mode"] == "auto":
            raise ValueError("Oracle requires the DBA workflow")
    settings = ResolvedSettings(**payload)
    if settings.database.dialect == "postgresql":
        name = settings.database_target_file
        if (not name or name.strip() != name or "REPLACE_WITH_" in name or "\x00" in name
                or not Path(name).name or Path(name).is_dir() or Path(name).is_symlink()):
            raise ValueError("Invalid DATABASE_TARGET_FILE")
    return settings
