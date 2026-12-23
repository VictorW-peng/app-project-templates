"""app.t_runtime_state 表的生产级 CRUD 示例仓储。

返回普通 dict，保持 ORM 细节不泄漏到上层。
"""

from typing import Literal

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from app.core.errors import ResourceAlreadyExistsError, ResourceVersionConflictError
from app.db.dialect import is_unique_violation
from app.db.models.runtime_state import RuntimeState


class RuntimeStateRepository:
    def __init__(self, session_factory) -> None:
        self._session_factory = session_factory

    def list_page(
        self,
        *,
        limit: int,
        cursor: int | None,
        component: str | None,
        status: str | None,
        sort_order: Literal["asc", "desc"],
    ) -> dict:
        with self._session_factory() as session:
            statement = select(RuntimeState).where(RuntimeState.is_deleted == 0)
            if component is not None:
                statement = statement.where(RuntimeState.component == component)
            if status is not None:
                statement = statement.where(RuntimeState.status == status)
            if cursor is not None:
                cursor_filter = (
                    RuntimeState.id > cursor
                    if sort_order == "asc"
                    else RuntimeState.id < cursor
                )
                statement = statement.where(cursor_filter)
            ordering = (
                RuntimeState.id.asc() if sort_order == "asc" else RuntimeState.id.desc()
            )
            rows = session.scalars(statement.order_by(ordering).limit(limit + 1)).all()
            has_more = len(rows) > limit
            visible_rows = rows[:limit]
            return {
                "items": [self._to_dict(row) for row in visible_rows],
                "limit": limit,
                "next_cursor": visible_rows[-1].id if has_more else None,
                "has_more": has_more,
            }

    def get(self, state_id: int) -> dict | None:
        with self._session_factory() as session:
            row = session.scalar(
                select(RuntimeState).where(
                    RuntimeState.id == state_id,
                    RuntimeState.is_deleted == 0,
                )
            )
            return self._to_dict(row) if row else None

    def create(self, *, component: str, status: str, actor_id: str) -> dict:
        with self._session_factory() as session:
            instance = RuntimeState(
                component=component,
                status=status,
                created_by=actor_id,
                updated_by=actor_id,
            )
            session.add(instance)
            try:
                session.flush()
                session.refresh(instance)
                session.commit()
            except IntegrityError as exc:
                session.rollback()
                if self._is_unique_violation(exc):
                    raise ResourceAlreadyExistsError(
                        "component already exists"
                    ) from exc
                raise
            except Exception:
                session.rollback()
                raise
            return self._to_dict(instance)

    def update(
        self,
        state_id: int,
        *,
        component: str | None,
        status: str | None,
        expected_version: int,
        actor_id: str,
    ) -> dict | None:
        with self._session_factory() as session:
            values = {
                "updated_at": func.current_timestamp(),
                "updated_by": actor_id,
                "version": RuntimeState.version + 1,
            }
            if component is not None:
                values["component"] = component
            if status is not None:
                values["status"] = status
            statement = (
                update(RuntimeState)
                .where(
                    RuntimeState.id == state_id,
                    RuntimeState.is_deleted == 0,
                    RuntimeState.version == expected_version,
                )
                .values(**values)
                .returning(RuntimeState.id)
            )
            try:
                updated_id = session.scalar(statement)
                if updated_id is None:
                    self._rollback_and_raise_if_version_conflict(session, state_id)
                    return None
                instance = session.scalar(
                    select(RuntimeState).where(RuntimeState.id == updated_id)
                )
                session.commit()
            except IntegrityError as exc:
                session.rollback()
                if self._is_unique_violation(exc):
                    raise ResourceAlreadyExistsError(
                        "component already exists"
                    ) from exc
                raise
            except ResourceVersionConflictError:
                raise
            except Exception:
                session.rollback()
                raise
            return self._to_dict(instance)

    def delete(self, state_id: int, *, expected_version: int, actor_id: str) -> bool:
        with self._session_factory() as session:
            statement = (
                update(RuntimeState)
                .where(
                    RuntimeState.id == state_id,
                    RuntimeState.is_deleted == 0,
                    RuntimeState.version == expected_version,
                )
                .values(
                    is_deleted=1,
                    updated_at=func.current_timestamp(),
                    updated_by=actor_id,
                    version=RuntimeState.version + 1,
                )
                .returning(RuntimeState.id)
            )
            try:
                deleted_id = session.scalar(statement)
                if deleted_id is None:
                    self._rollback_and_raise_if_version_conflict(session, state_id)
                    return False
                session.commit()
            except ResourceVersionConflictError:
                raise
            except Exception:
                session.rollback()
                raise
            return True

    @staticmethod
    def _rollback_and_raise_if_version_conflict(session, state_id: int) -> None:
        existing_id = session.scalar(
            select(RuntimeState.id).where(
                RuntimeState.id == state_id,
                RuntimeState.is_deleted == 0,
            )
        )
        session.rollback()
        if existing_id is not None:
            raise ResourceVersionConflictError("runtime state was modified")

    @staticmethod
    def _is_unique_violation(exc: IntegrityError) -> bool:
        return is_unique_violation(exc.orig)

    @staticmethod
    def _to_dict(row: RuntimeState) -> dict:
        return {
            "id": row.id,
            "component": row.component,
            "status": row.status,
            "version": row.version,
            "created_at": row.created_at,
            "updated_at": row.updated_at,
            "created_by": row.created_by,
            "updated_by": row.updated_by,
        }
