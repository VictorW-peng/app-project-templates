"""授权仓储。每个事务只持有一个 Session，由调用服务决定事务边界。"""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    Integer,
    MetaData,
    String,
    Table,
    bindparam,
    delete,
    func,
    insert,
    select,
    update,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.errors import ResourceAlreadyExistsError
from app.db.dialect import is_unique_violation
from app.db.sql_mapper import SqlMapper


# 映射业务读写所需列。DDL 与自增起点由 DBA 输入维护。
_metadata = MetaData(schema="app")


def _entity(name: str, *columns: Column) -> Table:
    return Table(
        name,
        _metadata,
        Column("id", BigInteger, primary_key=True),
        Column("status", Integer),
        Column("is_deleted", Integer),
        Column("created_by", String),
        Column("updated_by", String),
        Column("updated_at", DateTime(timezone=True)),
        *columns,
    )


users = _entity(
    "sys_user",
    Column("username", String),
    Column("display_name", String),
    Column("password_hash", String),
    Column("session_version", BigInteger),
    Column("failed_attempts", Integer),
    Column("last_failure_at", DateTime(timezone=True)),
)
roles = _entity("sys_role", Column("role_key", String), Column("role_name", String))
menus = _entity("sys_menu", Column("permission", String))
memberships = Table(
    "sys_user_role",
    _metadata,
    Column("user_id", BigInteger),
    Column("role_id", BigInteger),
    Column("created_by", String),
    Column("updated_by", String),
)
grants = Table(
    "sys_role_menu",
    _metadata,
    Column("role_id", BigInteger),
    Column("menu_id", BigInteger),
    Column("created_by", String),
    Column("updated_by", String),
)

identities = Table(
    "sys_xinjing_identity",
    _metadata,
    Column("id", BigInteger, primary_key=True),
    Column("application", String),
    Column("environment", String),
    Column("issuer", String),
    Column("subject", String),
    Column("member_id", BigInteger),
    Column("first_seen_at", DateTime(timezone=True)),
)

Row = dict[str, Any]


class SystemRepository:
    def __init__(self, session_factory: sessionmaker[Session], sql_mapper: SqlMapper) -> None:
        self._sessions = session_factory
        self._sql = sql_mapper

    @contextmanager
    def transaction(self) -> Iterator["SystemTransaction"]:
        with self._sessions.begin() as session:
            yield SystemTransaction(session, self._sql)


class SystemTransaction:
    def __init__(self, session: Session, sql: SqlMapper) -> None:
        self.db = session
        self.sql = sql

    def login_user(self, username: str) -> Row | None:
        row = self.sql.fetch_one(self.db, "system.auth.find_user", {"username": username})
        self._utc(row, "last_failure_at")
        return row

    def _utc(self, row: Row | None, key: str) -> None:
        # Oracle 查询显式转换为 UTC，Thin 驱动可能返回无时区的 datetime。
        if (
            row
            and row[key] is not None
            and row[key].tzinfo is None
            and self.db.get_bind().dialect.name == "oracle"
        ):
            row[key] = row[key].replace(tzinfo=UTC)

    def attempts(self, user_id: int, count: int, now: datetime | None) -> None:
        self.sql.execute(
            self.db, "system.auth.attempts", {"user_id": user_id, "attempts": count, "last_failure": now}
        )

    def password(self, user_id: int) -> str:
        return self.sql.fetch_scalar(self.db, "system.user.find_password", {"user_id": user_id})

    def change_password(self, user_id: int, version: int, old: str, new: str) -> bool:
        return (
            self.sql.execute(
                self.db,
                "system.user.password.update",
                {
                    "user_id": user_id,
                    "session_version": version,
                    "actor_id": str(user_id),
                    "old_hash": old,
                    "password_hash": new,
                },
            ).rowcount
            == 1
        )

    def session_permissions(self, key: Row) -> tuple[list[str], list[str]] | None:
        rows = self.sql.fetch_all(self.db, "system.auth.find_permissions", key)
        # 无行表示原登录失效。有效成员即使没有角色，左连接也保留一行。
        if not rows:
            return None
        return (
            sorted({row["role_key"] for row in rows if row["role_key"]}),
            sorted({row["permission"] for row in rows if row["permission"]}),
        )

    def create_session(self, values: Row) -> None:
        self.sql.execute(self.db, "system.auth.create_session", values)

    def purge_expired_sessions(self, scope: Row, now: datetime) -> None:
        self.sql.execute(self.db, "system.auth.purge_expired_sessions", {**scope, "now_utc": now})

    def session(self, key: Row) -> Row | None:
        row = self.sql.fetch_one(self.db, "system.auth.find_session", key)
        self._utc(row, "expires_at")
        return row

    def reference(self, key: Row) -> Row | None:
        row = self.sql.fetch_one(self.db, "system.auth.find_reference", key)
        self._utc(row, "expires_at")
        return row

    def revoke(self, key: Row, now: datetime) -> bool:
        return self.sql.execute(self.db, "system.auth.revoke_session", {**key, "now_utc": now}).rowcount == 1

    def audit(self, event: Row) -> None:
        self.sql.execute(self.db, "system.audit.write", event)

    def member(self, member_id: int) -> Row | None:
        stmt = (
            select(users.c.id, users.c.username, users.c.display_name, users.c.status,
                   users.c.password_hash, users.c.session_version)
            .where(users.c.id == member_id, users.c.is_deleted == 0)
            .with_for_update()
        )
        row = self.db.execute(stmt).mappings().first()
        return dict(row) if row else None

    def consume_ticket(self, scope: Row, jti: str, expires_at: datetime, now: datetime) -> bool:
        params = {**scope, "now_utc": now}
        self.sql.execute(self.db, "system.xinjing.purge_expired_tickets", params)
        try:
            result = self.sql.execute(
                self.db, "system.xinjing.consume_ticket", {**params, "jti": jti, "expires_at": expires_at}
            )
            return result.rowcount == 1
        except IntegrityError as exc:
            # Oracle 唯一冲突回滚单条 INSERT，PostgreSQL 使用 ON CONFLICT。
            if is_unique_violation(exc.orig):
                return False
            raise

    def identity(self, scope: Row, *, subject: str | None = None, pending_id: int | None = None) -> Row | None:
        cols = identities.c
        match = cols.id == pending_id if pending_id is not None else cols.subject == subject
        stmt = select(identities).filter_by(**scope).where(match).with_for_update()
        row = self.db.execute(stmt).mappings().first()
        if row and (subject is None or row["subject"] == subject):
            return dict(row)
        return None

    def register_identity(self, scope: Row, subject: str) -> bool:
        # 并发首访只允许一行。保存点使唯一冲突后仍可在本事务锁定已提交的记录。
        try:
            with self.db.begin_nested():
                self.db.execute(insert(identities).values(**scope, subject=subject))
            return True
        except IntegrityError as exc:
            if is_unique_violation(exc.orig):
                return False
            raise

    def bind_identity(self, key: int, target: int) -> None:
        stmt = update(identities).where(
            identities.c.id == key, identities.c.member_id.is_(None)
        ).values(member_id=target)
        try:
            if self.db.execute(stmt).rowcount != 1:
                raise ResourceAlreadyExistsError("identity already assigned")
        except IntegrityError as exc:
            if is_unique_violation(exc.orig):
                raise ResourceAlreadyExistsError("member already linked") from exc
            raise

    def pending(self, scope: Row, offset: int, size: int) -> tuple[list[Row], int]:
        cols = identities.c
        seen = cols.first_seen_at
        if self.db.get_bind().dialect.name == "oracle":
            seen = func.sys_extract_utc(seen).label("first_seen_at")
        stmt = select(cols.id, cols.subject, seen).filter_by(**scope).where(cols.member_id.is_(None))
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery()))
        rows = self.db.execute(stmt.order_by(cols.id).offset(offset).limit(size)).mappings()
        result = [dict(row) for row in rows]
        for row in result:
            self._utc(row, "first_seen_at")
        return result, total

    def sources(self, scope: Row, ids: list[int], marker: str) -> list[Row]:
        stmt = self.sql.statement("system.xinjing.sources").bindparams(bindparam("ids", expanding=True))
        return [dict(row) for row in self.db.execute(stmt, {**scope, "ids": ids, "marker": marker}).mappings()]

    def base_role(self, key: str) -> int | None:
        return self.db.scalar(select(roles.c.id).where(
            roles.c.role_key == key, roles.c.status == 1, roles.c.is_deleted == 0
        ).with_for_update())

    def role(self, role_id: int) -> Row | None:
        stmt = (
            select(roles.c.id, roles.c.role_key, roles.c.role_name)
            .where(roles.c.id == role_id, roles.c.is_deleted == 0, roles.c.status == 1)
            .with_for_update()
        )
        row = self.db.execute(stmt).mappings().first()
        return dict(row) if row else None

    def page(self, kind: str, offset: int, size: int, admin: bool) -> tuple[list[Row], int]:
        if kind == "members":
            stmt = select(users.c.id, users.c.username, users.c.display_name, users.c.status).where(
                users.c.is_deleted == 0
            )
            order = users.c.id
        else:
            stmt = select(roles.c.id, roles.c.role_key, roles.c.role_name).where(
                roles.c.is_deleted == 0, roles.c.status == 1
            )
            order = roles.c.id
            if kind == "options":
                excluded = ["admin"] if admin else ["admin", "member-manager", "role-manager"]
                stmt = stmt.where(roles.c.id != 1, roles.c.role_key.not_in(excluded))
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery()))
        rows = self.db.execute(stmt.order_by(order).offset(offset).limit(size)).mappings()
        return [dict(row) for row in rows], total

    def associations(self, kind: str, ids: list[int]) -> list[Row]:
        if not ids:
            return []
        name = "system.member.roles" if kind == "members" else "system.role.permissions"
        stmt = self.sql.statement(name).bindparams(bindparam("ids", expanding=True))
        return [dict(row) for row in self.db.execute(stmt, {"ids": ids}).mappings()]

    def selected(self, ids: list[int]) -> list[Row]:
        stmt = (
            select(roles.c.id, roles.c.role_key, roles.c.role_name)
            .where(roles.c.id.in_(ids), roles.c.is_deleted == 0, roles.c.status == 1)
            .order_by(roles.c.id)
        )
        return [dict(row) for row in self.db.execute(stmt).mappings()]

    def permission_id(self, code: str) -> int | None:
        return self.db.execute(
            select(menus.c.id).where(menus.c.permission == code, menus.c.status == 1, menus.c.is_deleted == 0)
        ).scalar_one_or_none()

    def create(self, kind: str, values: Row, actor: int) -> int:
        table = users if kind == "members" else roles
        stmt = (
            insert(table).values(**values, created_by=str(actor), updated_by=str(actor)).returning(table.c.id)
        )
        try:
            return self.db.execute(stmt).scalar_one()
        except IntegrityError as exc:
            if is_unique_violation(exc.orig):
                raise ResourceAlreadyExistsError("duplicate") from exc
            raise

    def replace(self, kind: str, target: int, ids: list[int], actor: int) -> None:
        table, owner, item = (
            (memberships, "user_id", "role_id") if kind == "members" else (grants, "role_id", "menu_id")
        )
        self.db.execute(delete(table).where(table.c[owner] == target))
        if ids:
            self.db.execute(
                insert(table),
                [
                    {owner: target, item: value, "created_by": str(actor), "updated_by": str(actor)}
                    for value in ids
                ],
            )

    def status(self, target: int, enabled: bool, actor: int) -> None:
        stmt = (
            update(users)
            .where(users.c.id == target)
            .values(
                status=int(enabled),
                session_version=users.c.session_version + int(not enabled),
                updated_at=func.current_timestamp(),
                updated_by=str(actor),
            )
        )
        if self.db.execute(stmt).rowcount != 1:
            raise RuntimeError("member status update failed")
