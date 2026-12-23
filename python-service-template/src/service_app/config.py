"""Environment validation shared by HTTP and command-line entrypoints."""

from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SERVICE_", extra="ignore")

    env: Literal["local", "test", "production"] = "local"
    host: str = Field(default="127.0.0.1", min_length=1)
    port: int = Field(default=15014, ge=1, le=65535)
    log_level: Literal["debug", "info", "warning", "error"] = "info"
