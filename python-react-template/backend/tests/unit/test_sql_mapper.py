from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.db.sql_mapper import SqlCatalog, SqlMapper, SqlMapperError


def write_sql(root: Path, relative_path: str, content: str) -> None:
    path = root / relative_path
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def test_catalog_loads_named_statements_and_prefers_dialect_variant(tmp_path: Path) -> None:
    write_sql(
        tmp_path,
        "system/user_list.sql",
        "-- name: system.user.list\nSELECT id, username FROM ${schema}.t_user WHERE id = :id",
    )
    write_sql(
        tmp_path,
        "system/user_list.oracle.sql",
        "-- name: system.user.list\n-- dialect: oracle\nSELECT id, username FROM ${schema}.t_user WHERE id = :id",
    )

    catalog = SqlCatalog.from_directory(tmp_path)
    mapper = SqlMapper(
        catalog,
        dialect="oracle",
        trusted_identifiers={"schema": "app"},
    )

    assert catalog.names() == ("system.user.list",)
    assert "FROM app.t_user" in str(mapper.statement("system.user.list"))


def test_mapper_returns_mapping_rows_and_scalar_values(tmp_path: Path) -> None:
    write_sql(
        tmp_path,
        "queries.sql",
        "-- name: user.list\nSELECT id, username FROM users WHERE id >= :minimum_id ORDER BY id",
    )
    write_sql(
        tmp_path,
        "count.sql",
        "-- name: user.count\nSELECT COUNT(*) FROM users",
    )
    catalog = SqlCatalog.from_directory(tmp_path)
    mapper = SqlMapper(catalog)
    engine = create_engine("sqlite:///:memory:")

    with Session(engine) as session:
        session.execute(text("CREATE TABLE users (id INTEGER, username VARCHAR(64))"))
        session.execute(
            text("INSERT INTO users (id, username) VALUES (1, 'alice'), (2, 'bob')")
        )
        session.commit()

        assert mapper.fetch_all(session, "user.list", {"minimum_id": 2}) == [
            {"id": 2, "username": "bob"}
        ]
        assert mapper.fetch_one(session, "user.list", {"minimum_id": 9}) is None
        assert mapper.fetch_scalar(session, "user.count") == 2


def test_catalog_rejects_missing_name_and_duplicate_variants(tmp_path: Path) -> None:
    missing_name_dir = tmp_path / "missing-name"
    write_sql(missing_name_dir, "missing.sql", "SELECT 1")
    with pytest.raises(SqlMapperError, match="must begin"):
        SqlCatalog.from_directory(missing_name_dir)

    duplicate_dir = tmp_path / "duplicates"
    write_sql(duplicate_dir, "first.sql", "-- name: user.get\nSELECT 1")
    write_sql(duplicate_dir, "second.sql", "-- name: user.get\nSELECT 2")
    with pytest.raises(SqlMapperError, match="duplicate SQL statement"):
        SqlCatalog.from_directory(duplicate_dir)


def test_mapper_rejects_untrusted_identifier_interpolation(tmp_path: Path) -> None:
    write_sql(tmp_path, "queries.sql", "-- name: user.get\nSELECT * FROM ${table}")
    mapper = SqlMapper(SqlCatalog.from_directory(tmp_path))

    with pytest.raises(SqlMapperError, match="unregistered trusted SQL identifier"):
        mapper.statement("user.get")

    with pytest.raises(SqlMapperError, match="invalid trusted SQL identifier"):
        SqlMapper(SqlCatalog.from_directory(tmp_path), trusted_identifiers={"table": "users; DROP TABLE users"})
