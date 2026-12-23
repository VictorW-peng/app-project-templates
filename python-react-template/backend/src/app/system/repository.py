"""系统管理 Repository，SQL 通过 SqlMapper 从文件加载。"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from app.db.sql_mapper import SqlMapper
from app.core.errors import ResourceAlreadyExistsError, ResourceNotFoundError
from app.db.dialect import is_unique_violation
from sqlalchemy.exc import IntegrityError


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

    def create_user(self, *, data: dict[str, Any], actor_id: str) -> dict[str, Any]:
        with self._session_factory() as session:
            try:
                self._sql.execute(session, "system.user.create", {**data, "actor_id": actor_id})
                user_id = self._sql.fetch_scalar(
                    session,
                    "system.user.find_id_by_username",
                    {"username": data["username"]},
                )
                if user_id is None:
                    raise ResourceNotFoundError("created user could not be loaded")
                self._replace_user_roles(session, int(user_id), data.get("role_ids", []))
                item = self._fetch_user(session, int(user_id))
                session.commit()
            except IntegrityError as exc:
                session.rollback()
                if is_unique_violation(exc.orig):
                    raise ResourceAlreadyExistsError("username already exists") from exc
                raise
            except Exception:
                session.rollback()
                raise
        if item is None:
            raise ResourceNotFoundError("created user could not be loaded")
        return item

    def update_user(self, user_id: int, *, data: dict[str, Any], actor_id: str) -> dict[str, Any] | None:
        data = {key: data.get(key) for key in ("display_name", "email", "phone", "status", "dept_id", "role_ids")}
        with self._session_factory() as session:
            try:
                self._sql.execute(session, "system.user.update", {**data, "user_id": user_id, "actor_id": actor_id})
                if data.get("role_ids") is not None:
                    self._replace_user_roles(session, user_id, data["role_ids"])
                item = self._fetch_user(session, user_id)
                session.commit()
            except Exception:
                session.rollback()
                raise
        return item

    def delete_user(self, user_id: int, *, actor_id: str) -> bool:
        with self._session_factory() as session:
            try:
                result = self._sql.execute(
                    session,
                    "system.user.delete",
                    {"user_id": user_id, "actor_id": actor_id},
                )
                deleted = result.rowcount == 1
                session.commit()
            except Exception:
                session.rollback()
                raise
        return deleted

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

    def create_role(self, *, data: dict[str, Any], actor_id: str) -> dict[str, Any]:
        with self._session_factory() as session:
            try:
                self._sql.execute(session, "system.role.create", {**data, "actor_id": actor_id})
                role_id = self._sql.fetch_scalar(
                    session,
                    "system.role.find_id_by_key",
                    {"role_key": data["role_key"]},
                )
                if role_id is not None:
                    self._replace_role_menus(session, int(role_id), data.get("menu_ids", []), actor_id)
                item = self._fetch_role(session, int(role_id)) if role_id is not None else None
                session.commit()
            except IntegrityError as exc:
                session.rollback()
                if is_unique_violation(exc.orig):
                    raise ResourceAlreadyExistsError("role key already exists") from exc
                raise
            except Exception:
                session.rollback()
                raise
        if item is None:
            raise ResourceNotFoundError("created role could not be loaded")
        return item

    def update_role(self, role_id: int, *, data: dict[str, Any], actor_id: str) -> dict[str, Any] | None:
        data = {key: data.get(key) for key in ("role_name", "status", "data_scope", "remark", "menu_ids")}
        with self._session_factory() as session:
            try:
                self._sql.execute(session, "system.role.update", {**data, "role_id": role_id, "actor_id": actor_id})
                if data.get("menu_ids") is not None:
                    self._replace_role_menus(session, role_id, data["menu_ids"], actor_id)
                item = self._fetch_role(session, role_id)
                session.commit()
            except Exception:
                session.rollback()
                raise
        return item

    def delete_role(self, role_id: int, *, actor_id: str) -> bool:
        with self._session_factory() as session:
            try:
                result = self._sql.execute(
                    session,
                    "system.role.delete",
                    {"role_id": role_id, "actor_id": actor_id},
                )
                deleted = result.rowcount == 1
                session.commit()
            except Exception:
                session.rollback()
                raise
        return deleted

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

    def list_users(self, *, page: int, page_size: int, username: str | None, status: int | None, dept_id: int | None) -> tuple[list[dict[str, Any]], int]:
        params = {
            "offset": (page - 1) * page_size,
            "limit": page_size,
            "username": username,
            "status": status,
            "dept_id": dept_id,
        }
        with self._session_factory() as session:
            items = self._sql.fetch_all(session, "system.user.list", params)
            total = int(self._sql.fetch_scalar(session, "system.user.count", params) or 0)
        for item in items:
            self._normalize_user_roles(item)
        return items, total

    def list_roles(self, *, page: int, page_size: int, role_name: str | None, status: int | None) -> tuple[list[dict[str, Any]], int]:
        params = {
            "offset": (page - 1) * page_size,
            "limit": page_size,
            "role_name": role_name,
            "status": status,
        }
        with self._session_factory() as session:
            items = self._sql.fetch_all(session, "system.role.list", params)
            total = int(self._sql.fetch_scalar(session, "system.role.count", params) or 0)
        for item in items:
            self._normalize_role(item)
        return items, total

    def list_departments(self) -> list[dict[str, Any]]:
        with self._session_factory() as session:
            return self._sql.fetch_all(session, "system.dept.list", {})

    def create_department(self, *, data: dict[str, Any], actor_id: str) -> dict[str, Any]:
        with self._session_factory() as session:
            try:
                self._sql.execute(session, "system.dept.create", {**data, "actor_id": actor_id})
                item = self._sql.fetch_one(session, "system.dept.find_latest", {**data, "actor_id": actor_id})
                session.commit()
            except Exception:
                session.rollback()
                raise
        if item is None:
            raise ResourceNotFoundError("created department could not be loaded")
        return item

    def update_department(self, dept_id: int, *, data: dict[str, Any], actor_id: str) -> dict[str, Any] | None:
        data = {key: data.get(key) for key in ("parent_id", "dept_name", "order_num", "status")}
        with self._session_factory() as session:
            try:
                self._sql.execute(session, "system.dept.update", {**data, "dept_id": dept_id, "actor_id": actor_id})
                item = self._sql.fetch_one(session, "system.dept.find", {"dept_id": dept_id})
                session.commit()
            except Exception:
                session.rollback()
                raise
        return item

    def delete_department(self, dept_id: int, *, actor_id: str) -> bool:
        with self._session_factory() as session:
            try:
                result = self._sql.execute(session, "system.dept.delete", {"dept_id": dept_id, "actor_id": actor_id})
                deleted = result.rowcount == 1
                session.commit()
            except Exception:
                session.rollback()
                raise
        return deleted

    def list_menus(self) -> list[dict[str, Any]]:
        with self._session_factory() as session:
            return self._sql.fetch_all(session, "system.menu.list", {})

    def create_menu(self, *, data: dict[str, Any], actor_id: str) -> dict[str, Any]:
        with self._session_factory() as session:
            try:
                self._sql.execute(session, "system.menu.create", {**data, "actor_id": actor_id})
                item = self._sql.fetch_one(session, "system.menu.find_latest", {**data, "actor_id": actor_id})
                session.commit()
            except Exception:
                session.rollback()
                raise
        if item is None:
            raise ResourceNotFoundError("created menu could not be loaded")
        return item

    def update_menu(self, menu_id: int, *, data: dict[str, Any], actor_id: str) -> dict[str, Any] | None:
        data = {key: data.get(key) for key in ("parent_id", "menu_name", "menu_type", "path", "component", "permission", "icon", "order_num", "visible")}
        with self._session_factory() as session:
            try:
                self._sql.execute(session, "system.menu.update", {**data, "menu_id": menu_id, "actor_id": actor_id})
                item = self._sql.fetch_one(session, "system.menu.find", {"menu_id": menu_id})
                session.commit()
            except Exception:
                session.rollback()
                raise
        return item

    def delete_menu(self, menu_id: int, *, actor_id: str) -> bool:
        with self._session_factory() as session:
            try:
                result = self._sql.execute(session, "system.menu.delete", {"menu_id": menu_id, "actor_id": actor_id})
                deleted = result.rowcount == 1
                session.commit()
            except Exception:
                session.rollback()
                raise
        return deleted

    def _replace_user_roles(self, session, user_id: int, role_ids: list[int]) -> None:
        self._sql.execute(session, "system.user.roles.clear", {"user_id": user_id})
        for role_id in role_ids:
            self._sql.execute(
                session,
                "system.user.role.add",
                {"user_id": user_id, "role_id": role_id},
            )

    def _fetch_user(self, session, user_id: int) -> dict[str, Any] | None:
        item = self._sql.fetch_one(session, "system.user.find", {"user_id": user_id})
        if item is not None:
            self._normalize_user_roles(item)
        return item

    @staticmethod
    def _normalize_user_roles(item: dict[str, Any]) -> None:
        item["roles"] = [
            role.strip()
            for role in str(item.get("roles") or "").split(",")
            if role.strip()
        ]
        item["role_ids"] = [
            int(role_id.strip())
            for role_id in str(item.get("role_ids") or "").split(",")
            if role_id.strip()
        ]

    def _fetch_role(self, session, role_id: int) -> dict[str, Any] | None:
        item = self._sql.fetch_one(session, "system.role.find", {"role_id": role_id})
        if item is not None:
            self._normalize_role(item)
        return item

    def _replace_role_menus(
        self, session, role_id: int, menu_ids: list[int], actor_id: str
    ) -> None:
        self._sql.execute(
            session,
            "system.role.menus.clear",
            {"role_id": role_id, "actor_id": actor_id},
        )
        for menu_id in menu_ids:
            self._sql.execute(
                session,
                "system.role.menu.add",
                {"role_id": role_id, "menu_id": menu_id, "actor_id": actor_id},
            )

    @staticmethod
    def _normalize_role(item: dict[str, Any]) -> None:
        item["menu_ids"] = [
            int(menu_id.strip())
            for menu_id in str(item.get("menu_ids") or "").split(",")
            if menu_id.strip()
        ]
