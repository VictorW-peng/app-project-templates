from collections.abc import Callable

import pytest
from sqlalchemy.exc import IntegrityError

from app.core.errors import ResourceAlreadyExistsError, ResourceVersionConflictError
from app.repositories.runtime_state_repository import RuntimeStateRepository


class UniqueViolation(Exception):
    sqlstate = "23505"


class OracleErrorDetails:
    code = 1


class OracleUniqueViolation(Exception):
    def __init__(self) -> None:
        super().__init__(OracleErrorDetails())


class FakeSession:
    def __init__(
        self,
        *,
        scalar_results: list | None = None,
        commit_error: Exception | None = None,
    ):
        self.scalar_results = list(scalar_results or [])
        self.commit_error = commit_error
        self.rollback_calls = 0

    def __enter__(self):
        return self

    def __exit__(self, *_args) -> None:
        return None

    def add(self, _instance) -> None:
        return None

    def scalar(self, _statement):
        return self.scalar_results.pop(0)

    def commit(self) -> None:
        if self.commit_error:
            raise self.commit_error

    def flush(self) -> None:
        return None

    def rollback(self) -> None:
        self.rollback_calls += 1

    def refresh(self, _instance) -> None:
        return None


def factory_for(session: FakeSession) -> Callable[[], FakeSession]:
    return lambda: session


def test_create_rolls_back_and_maps_postgresql_unique_violation() -> None:
    integrity_error = IntegrityError("INSERT", {}, UniqueViolation())
    session = FakeSession(commit_error=integrity_error)
    repository = RuntimeStateRepository(factory_for(session))

    with pytest.raises(ResourceAlreadyExistsError):
        repository.create(component="report-worker", status="ready", actor_id="SYSTEM")

    assert session.rollback_calls == 1


def test_create_rolls_back_and_maps_oracle_unique_violation() -> None:
    integrity_error = IntegrityError("INSERT", {}, OracleUniqueViolation())
    session = FakeSession(commit_error=integrity_error)
    repository = RuntimeStateRepository(factory_for(session))

    with pytest.raises(ResourceAlreadyExistsError):
        repository.create(component="report-worker", status="ready", actor_id="SYSTEM")

    assert session.rollback_calls == 1


def test_update_rolls_back_before_reporting_optimistic_lock_conflict() -> None:
    session = FakeSession(scalar_results=[None, 7])
    repository = RuntimeStateRepository(factory_for(session))

    with pytest.raises(ResourceVersionConflictError):
        repository.update(
            7,
            component=None,
            status="running",
            expected_version=0,
            actor_id="SYSTEM",
        )

    assert session.rollback_calls == 1
