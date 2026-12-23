"""外部 SQL 语句目录与参数化执行器。

该模块提供类似 MyBatis 的“语句名 -> SQL 文件”映射，但保留 SQLAlchemy 的
连接、事务和参数绑定能力。Mapper 不负责提交或回滚，事务边界仍由
Repository/Service 控制。
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import re
from typing import Any

from sqlalchemy import TextClause, text
from sqlalchemy.engine import CursorResult, Result
from sqlalchemy.orm import Session


class SqlMapperError(ValueError):
    """SQL 映射文件不符合约定时抛出的配置错误。"""


_STATEMENT_NAME = re.compile(r"^[a-z][a-z0-9_.-]*$")
_DIALECT_NAME = re.compile(r"^[a-z][a-z0-9_-]*$")
_IDENTIFIER = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_$#]*$")
_TRUSTED_IDENTIFIER = re.compile(r"\$\{([a-z][a-z0-9_]*)\}")


@dataclass(frozen=True, slots=True)
class SqlStatement:
    """一个 SQL 文件对应的一条可执行语句。"""

    name: str
    sql: str
    source: Path
    dialect: str | None = None


class SqlCatalog:
    """从目录读取 SQL 文件，并按名称和数据库方言索引。"""

    def __init__(self, statements: list[SqlStatement]) -> None:
        self._statements: dict[tuple[str, str | None], SqlStatement] = {}
        for statement in statements:
            key = (statement.name, statement.dialect)
            if key in self._statements:
                first = self._statements[key]
                raise SqlMapperError(
                    f"duplicate SQL statement {statement.name!r} "
                    f"for dialect {statement.dialect or 'default'}: "
                    f"{first.source} and {statement.source}"
                )
            self._statements[key] = statement

    @classmethod
    def from_directory(cls, directory: Path) -> "SqlCatalog":
        if not directory.exists():
            raise SqlMapperError(f"SQL directory does not exist: {directory}")
        if not directory.is_dir():
            raise SqlMapperError(f"SQL path is not a directory: {directory}")

        statements = [
            _parse_sql_file(path)
            for path in sorted(directory.rglob("*.sql"))
            if path.is_file()
        ]
        return cls(statements)

    def get(self, name: str, *, dialect: str | None = None) -> SqlStatement:
        if not _STATEMENT_NAME.fullmatch(name):
            raise SqlMapperError(f"invalid SQL statement name: {name!r}")
        statement = self._statements.get((name, dialect))
        if statement is None and dialect is not None:
            statement = self._statements.get((name, None))
        if statement is None:
            supported = sorted(
                dialect_name or "default"
                for statement_name, dialect_name in self._statements
                if statement_name == name
            )
            available = ", ".join(supported) if supported else "none"
            raise SqlMapperError(
                f"SQL statement {name!r} is not registered; available variants: {available}"
            )
        return statement

    def names(self) -> tuple[str, ...]:
        return tuple(sorted({name for name, _dialect in self._statements}))


class SqlMapper:
    """执行已登记的参数化 SQL，不管理事务。"""

    def __init__(
        self,
        catalog: SqlCatalog,
        *,
        dialect: str | None = None,
        trusted_identifiers: dict[str, str] | None = None,
    ) -> None:
        if dialect is not None and not _DIALECT_NAME.fullmatch(dialect):
            raise SqlMapperError(f"invalid database dialect: {dialect!r}")
        self._catalog = catalog
        self._dialect = dialect
        self._trusted_identifiers = {
            key: _validate_identifier(key, value)
            for key, value in (trusted_identifiers or {}).items()
        }

    def statement(self, name: str) -> TextClause:
        source = self._catalog.get(name, dialect=self._dialect)
        sql = _replace_trusted_identifiers(source.sql, self._trusted_identifiers)
        return text(sql)

    def execute(
        self,
        session: Session,
        name: str,
        params: dict[str, Any] | None = None,
    ) -> CursorResult[Any]:
        """执行 SQL；调用方负责 commit/rollback。"""
        return session.execute(self.statement(name), params or {})

    def fetch_all(
        self,
        session: Session,
        name: str,
        params: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        result: Result[Any] = self.execute(session, name, params)
        return [dict(row) for row in result.mappings().all()]

    def fetch_one(
        self,
        session: Session,
        name: str,
        params: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        result: Result[Any] = self.execute(session, name, params)
        row = result.mappings().first()
        return dict(row) if row is not None else None

    def fetch_scalar(
        self,
        session: Session,
        name: str,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return self.execute(session, name, params).scalar()


def _parse_sql_file(path: Path) -> SqlStatement:
    content = path.read_text(encoding="utf-8-sig")
    lines = content.splitlines()
    metadata: dict[str, str] = {}
    body_start = 0

    while body_start < len(lines):
        line = lines[body_start].strip()
        if not line:
            body_start += 1
            continue
        match = re.fullmatch(r"--\s*([a-z]+):\s*(\S+)\s*", line)
        if match is None:
            break
        key, value = match.groups()
        if key not in {"name", "dialect"}:
            raise SqlMapperError(f"unsupported SQL metadata {key!r} in {path}")
        if key in metadata:
            raise SqlMapperError(f"duplicate SQL metadata {key!r} in {path}")
        metadata[key] = value
        body_start += 1

    name = metadata.get("name")
    if name is None or not _STATEMENT_NAME.fullmatch(name):
        raise SqlMapperError(
            f"{path} must begin with '-- name: <lowercase.statement.name>'"
        )
    dialect = metadata.get("dialect")
    if dialect is not None and not _DIALECT_NAME.fullmatch(dialect):
        raise SqlMapperError(f"invalid SQL dialect {dialect!r} in {path}")

    sql = "\n".join(lines[body_start:]).strip()
    if not sql:
        raise SqlMapperError(f"SQL statement {name!r} in {path} is empty")
    return SqlStatement(name=name, sql=sql, source=path, dialect=dialect)


def _validate_identifier(key: str, value: str) -> str:
    if not _STATEMENT_NAME.fullmatch(key):
        raise SqlMapperError(f"invalid trusted identifier name: {key!r}")
    parts = value.split(".")
    if not parts or any(not _IDENTIFIER.fullmatch(part) for part in parts):
        raise SqlMapperError(f"invalid trusted SQL identifier {value!r} for {key!r}")
    return value


def _replace_trusted_identifiers(sql: str, identifiers: dict[str, str]) -> str:
    def replace(match: re.Match[str]) -> str:
        key = match.group(1)
        if key not in identifiers:
            raise SqlMapperError(f"unregistered trusted SQL identifier: {key!r}")
        return identifiers[key]

    return _TRUSTED_IDENTIFIER.sub(replace, sql)
