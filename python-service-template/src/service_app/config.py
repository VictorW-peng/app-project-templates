"""Environment validation shared by HTTP and command-line entrypoints."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from service_app.environment import load_environment


class Settings(BaseModel):
    model_config = ConfigDict(hide_input_in_errors=True)
    project_id: str
    app_name: str = Field(min_length=1)

    def __init__(self, **overrides):
        values = load_environment()
        super().__init__(**({
            "project_id": values["PROJECT_ID"], "app_name": values["APP_NAME"],
            "env": values["APP_ENV"], "host": values["SERVER_HOST"],
            "port": values["SERVER_PORT"], "log_level": values["SERVICE_LOG_LEVEL"],
        } | overrides))

    env: Literal["local", "test", "production"] = "local"
    host: str = Field(default="127.0.0.1", min_length=1)
    port: int = Field(default=15014, ge=1, le=65535)
    log_level: Literal["debug", "info", "warning", "error"] = "info"
