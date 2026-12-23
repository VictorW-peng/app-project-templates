"""认证 Repository，SQL 通过 SqlMapper 从文件加载。"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from app.db.sql_mapper import SqlMapper


class SystemRepository:
    def __init__(self, session_factory, sql_mapper: SqlMapper) -> None:
        self._session_factory = session_factory
        self._sql = sql_mapper

    def find_login_user(self, username: str) -> dict[str, Any] | None:
        with self._session_factory() as session:
            return self._sql.fetch_one(session, "system.auth.find_user", {"username": username})

    def find_user_permissions(self, user_id: int) -> dict[str, list[str]]:
        with self._session_factory() as session:
            rows = self._sql.fetch_all(
                session,
                "system.auth.find_permissions",
                {"user_id": user_id},
            )
        return {
            "roles": sorted({str(row["role_key"]) for row in rows if row.get("role_key")}),
            "permissions": sorted(
                {str(row["permission"]) for row in rows if row.get("permission")}
            ),
        }

    def find_user_password(self, user_id: int) -> str | None:
        with self._session_factory() as session:
            row = self._sql.fetch_one(
                session, "system.user.find_password", {"user_id": user_id}
            )
        if row is None or row.get("password_hash") is None:
            return None
        return str(row["password_hash"])

    def reset_user_password(self, user_id: int, *, password_hash: str, actor_id: str) -> bool:
        with self._session_factory() as session:
            try:
                result = self._sql.execute(
                    session,
                    "system.user.password.update",
                    {"user_id": user_id, "password_hash": password_hash, "actor_id": actor_id},
                )
                updated = result.rowcount == 1
                session.commit()
            except Exception:
                session.rollback()
                raise
        return updated

    def create_session(
        self,
        *,
        user_id: int,
        token_hash: str,
        expires_at: datetime,
        client_ip: str | None,
    ) -> None:
        with self._session_factory() as session:
            try:
                self._sql.execute(
                    session,
                    "system.auth.create_session",
                    {
                        "user_id": user_id,
                        "token_hash": token_hash,
                        "expires_at": expires_at,
                        "client_ip": client_ip,
                    },
                )
                session.commit()
            except Exception:
                session.rollback()
                raise

    def find_session(self, token_hash: str) -> dict[str, Any] | None:
        with self._session_factory() as session:
            return self._sql.fetch_one(
                session,
                "system.auth.find_session",
                {"token_hash": token_hash},
            )

    def revoke_session(self, token_hash: str) -> None:
        with self._session_factory() as session:
            try:
                self._sql.execute(
                    session,
                    "system.auth.revoke_session",
                    {"token_hash": token_hash},
                )
                session.commit()
            except Exception:
                session.rollback()
                raise
