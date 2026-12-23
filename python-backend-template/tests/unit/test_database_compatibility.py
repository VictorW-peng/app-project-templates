from unittest.mock import patch

from sqlalchemy import select
from sqlalchemy.dialects import oracle

from app.core.config import DatabaseSettings
from app.db.dialect import database_dialect, is_unique_violation
from app.db.session import build_engine


class OracleErrorDetails:
    code = 1


class OracleDatabaseError(Exception):
    def __init__(self) -> None:
        super().__init__(OracleErrorDetails())


def test_database_dialect_accepts_only_supported_sqlalchemy_drivers() -> None:
    assert database_dialect("postgresql+psycopg://user:pass@db/app") == "postgresql"
    assert (
        database_dialect(
            "oracle+oracledb://user:pass@db:1521/?service_name=FREEPDB1"
        )
        == "oracle"
    )


def test_oracle_unique_constraint_error_is_recognized_by_numeric_code() -> None:
    assert is_unique_violation(OracleDatabaseError()) is True


def test_health_probe_compiles_for_oracle_without_database_specific_text() -> None:
    compiled = str(select(1).compile(dialect=oracle.dialect()))

    assert "SELECT 1" in compiled
    assert "FROM DUAL" in compiled


def test_engine_translates_the_logical_app_schema() -> None:
    settings = DatabaseSettings(
        url="oracle+oracledb://user:pass@db:1521/?service_name=FREEPDB1",
        schema="business_app",
    )

    with patch("app.db.session.create_engine") as create_engine:
        build_engine(settings)

    assert create_engine.call_args.kwargs["execution_options"] == {
        "schema_translate_map": {"app": "business_app"}
    }


def test_engine_bounds_the_connect_time_with_the_driver_specific_argument() -> None:
    postgres = DatabaseSettings(url="postgresql+psycopg://user:pass@db/app")
    oracle_settings = DatabaseSettings(
        url="oracle+oracledb://user:pass@db:1521/?service_name=FREEPDB1",
        schema="business_app",
    )

    with patch("app.db.session.create_engine") as create_engine:
        build_engine(postgres)
        build_engine(oracle_settings)

    assert create_engine.call_args_list[0].kwargs["connect_args"] == {"connect_timeout": 3}
    assert create_engine.call_args_list[1].kwargs["connect_args"] == {"tcp_connect_timeout": 3}
