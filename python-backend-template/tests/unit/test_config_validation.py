import pytest
from pydantic import ValidationError

from app.core.config import Settings


def build_kwargs() -> dict:
    return {
        "app": {"env": "local", "api_prefix": "/api"},
        "database": {
            "url": "postgresql+psycopg://postgres:postgres@localhost:5432/python_backend_template"
        },
    }


def test_accepts_all_supported_environments() -> None:
    for environment in ("local", "test", "production"):
        values = build_kwargs()
        values["app"] = {"env": environment}
        values["auth"] = {"web_origins": "https://app.example.org"}
        assert Settings(**values).app.env == environment


def test_rejects_invalid_environment() -> None:
    values = build_kwargs()
    values["app"] = {"env": "invalid"}
    with pytest.raises(ValidationError):
        Settings(**values)


def test_rejects_non_postgresql_database_url() -> None:
    values = build_kwargs()
    values["database"] = {"url": "mysql://user:pass@localhost/db"}
    with pytest.raises(ValidationError):
        Settings(**values)


def test_accepts_oracle_thin_database_url() -> None:
    values = build_kwargs()
    values["database"] = {
        "url": (
            "oracle+oracledb://appuser:replace-me@localhost:1521/"
            "?service_name=FREEPDB1"
        ),
        "schema": "appuser",
    }

    settings = Settings(**values)

    assert settings.database.dialect == "oracle"
    assert settings.database.schema == "appuser"


@pytest.mark.parametrize(
    "url",
    [
        "postgresql://user:pass@localhost/db",
        "oracle://user:pass@localhost:1521/?service_name=FREEPDB1",
        "mysql+pymysql://user:pass@localhost/db",
    ],
)
def test_rejects_database_urls_without_a_supported_driver(url: str) -> None:
    values = build_kwargs()
    values["database"] = {"url": url}

    with pytest.raises(ValidationError):
        Settings(**values)


@pytest.mark.parametrize("schema", ["APP-USER", "1app", "app.user", "a" * 64])
def test_rejects_unsafe_database_schema_names(schema: str) -> None:
    values = build_kwargs()
    values["database"] = {"url": values["database"]["url"], "schema": schema}

    with pytest.raises(ValidationError):
        Settings(**values)


def test_postgresql_requires_the_published_app_schema() -> None:
    values = build_kwargs()
    values["database"] = {
        "url": values["database"]["url"],
        "schema": "another_schema",
    }

    with pytest.raises(ValidationError):
        Settings(**values)


@pytest.mark.parametrize("prefix", ["api", "/", "/api/", "/api?q=1"])
def test_rejects_invalid_api_prefix(prefix: str) -> None:
    values = build_kwargs()
    values["app"] = {"env": "local", "api_prefix": prefix}
    with pytest.raises(ValidationError):
        Settings(**values)


def test_rejects_invalid_database_pool_values() -> None:
    values = build_kwargs()
    values["database"] = {"url": values["database"]["url"], "pool_size": 0}
    with pytest.raises(ValidationError):
        Settings(**values)
